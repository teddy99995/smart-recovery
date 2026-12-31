import { showToast } from './utils/uiFeedback';
import { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import {
  Calendar, User, Clock, MessageCircle, Clipboard, LogOut, Key, Settings,
  BarChart, Download, UserPlus, ShieldAlert, Package, Radar, Award, QrCode, ShieldCheck, Search, UserCheck, Wallet,
  LayoutDashboard, MoreHorizontal, X, FlaskConical
} from 'lucide-react';

import {
  collection, doc, getDoc, getDocs, onSnapshot, query,
  updateDoc, where
} from 'firebase/firestore';
import { signInAnonymously } from 'firebase/auth';

import { db, auth } from './config/firebase';
import {
  SESSION_STORAGE_KEY, normalizeContact, getLocalDateStr, getLocalMonthStr, extractRecordDateStr,
  sortTeamMembers, sortTimeSlots, compareSlots
} from './utils/shared';
import { calculateTeamPayroll } from './utils/payroll';
import { consumeSsoToken, sanitizePublicTeamMember, syncPublicTeamDoc } from './utils/sso';
import {
  getOrCreateDeviceId,
  readStaffSession,
  writeStaffSession,
  registerStaffDevice,
  isSessionRevoked
} from './utils/deviceRegistry';
import { isTestClientRecord } from './utils/testClients';

import SuiteNav from './components/SuiteNav';
import PublicBookingView from './components/PublicBookingView';
import NotificationBell from './components/NotificationBell';
import UiFeedbackHost from './components/UiFeedbackHost';
import { UpdateBanner, VersionBadgeButton } from './components/UpdateBanner';
import PwaInstallPrompt from './components/PwaInstallPrompt';
import { useAutoUpdate } from './hooks/useAutoUpdate';
import { useAdminActions } from './hooks/useAdminActions';
import { usePosActions } from './hooks/usePosActions';
import { useBookingActions } from './hooks/useBookingActions';
import { useTeamScheduleActions } from './hooks/useTeamScheduleActions';

const ExecutiveCockpitView = lazy(() => import('./components/ExecutiveCockpitView'));
const CalendarView = lazy(() => import('./components/CalendarView'));
const ScheduleView = lazy(() => import('./components/ScheduleView'));
const AnalyticsView = lazy(() => import('./components/AnalyticsView'));
const MyPerformanceView = lazy(() => import('./components/MyPerformanceView'));
const RetentionRadarView = lazy(() => import('./components/RetentionRadarView'));
const PricesConfigView = lazy(() => import('./components/PricesConfigView'));
const SystemSettingsView = lazy(() => import('./components/SystemSettingsView'));
const TeamAndBlacklistView = lazy(() => import('./components/TeamAndBlacklistView'));
const AppointmentsWarRoomView = lazy(() => import('./components/AppointmentsWarRoomView'));
const FrontDeskCheckinView = lazy(() => import('./components/FrontDeskCheckinView'));
const AdminInlineModals = lazy(() => import('./components/AdminInlineModals'));
const PosModal = lazy(() => import('./components/PosModal'));
const HistoryMemoModal = lazy(() => import('./components/HistoryMemoModal'));
const RebookModal = lazy(() => import('./components/RebookModal'));
const CheckinQrModal = lazy(() => import('./components/CheckinQrModal'));
const DailyClosingModal = lazy(() => import('./components/DailyClosingModal'));
const QuickCommandModal = lazy(() => import('./components/QuickCommandModal'));
const ClientFeedbackPage = lazy(() => import('./components/ClientFeedbackPage'));
const FamilyPackageDeductModal = lazy(() => import('./components/FamilyPackageDeductModal'));

const LAZY_FALLBACK = (
  <div className="bg-[#faf8f5] border border-stone-200/80 rounded-3xl shadow-[0_12px_36px_-10px_rgba(25,32,57,0.12)] overflow-hidden">
    <div className="p-6 space-y-4 animate-pulse">
      <div className="flex items-center justify-between gap-4">
        <div className="h-6 w-44 rounded-lg bg-[#ebe6de]" />
        <div className="h-8 w-24 rounded-xl bg-[#efeae2]" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="h-20 rounded-2xl bg-[#f3efe8] border border-stone-200/60" />
        <div className="h-20 rounded-2xl bg-[#f3efe8] border border-stone-200/60" />
        <div className="h-20 rounded-2xl bg-[#f3efe8] border border-stone-200/60" />
      </div>
      <div className="space-y-2.5 pt-1">
        <div className="h-4 w-full rounded-md bg-[#ebe6de]/90" />
        <div className="h-4 w-5/6 rounded-md bg-[#ebe6de]/75" />
        <div className="h-4 w-2/3 rounded-md bg-[#ebe6de]/60" />
      </div>
    </div>
  </div>
);

const BrandFooter = ({ children }) => (
  <footer className="w-full text-center px-4 py-8 text-xs text-white/45 relative z-10 space-y-2.5">
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-white/65 font-semibold">
      <a href="tel:0976647376" className="hover:text-[#e3b5a1] transition-colors tabular-nums">
        📞 0976-647-376
      </a>
      <span className="text-white/20">·</span>
      <a
        href="https://instagram.com/_smart.recovery"
        target="_blank"
        rel="noopener noreferrer"
        className="hover:text-[#e3b5a1] transition-colors"
      >
        IG @_SMART.RECOVERY
      </a>
      <span className="text-white/20">·</span>
      <a
        href="https://line.me/R/ti/p/@391rliyb"
        target="_blank"
        rel="noopener noreferrer"
        className="hover:text-[#e3b5a1] transition-colors"
      >
        LINE 官方帳號
      </a>
    </div>
    <p className="text-white/40">smartrecovery.studio@gmail.com</p>
    <p className="text-white/30">© {new Date().getFullYear()} 智理運動恢復 Smart Recovery · Movement &amp; Recovery</p>
    {children}
  </footer>
);

const ALLOWED_TABS = new Set([
  'cockpit', 'appointments', 'frontdesk', 'calendar', 'schedule', 'crm', 'my-performance', 'analytics', 'team', 'prices', 'settings', 'blacklist'
]);
const ADMIN_ONLY_TABS = new Set(['cockpit', 'analytics', 'team', 'prices', 'settings', 'blacklist']);
const STAFF_HIDDEN_TABS = new Set(['cockpit', 'schedule', 'my-performance', 'analytics', 'team', 'prices', 'settings', 'blacklist']);

export default function App() {
  // Core Firestore state (raw — filtered below by enableTestClients)
  const [rawAppointments, setRawAppointments] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [rawCustomerMemos, setRawCustomerMemos] = useState({});
  const [teamMembers, setTeamMembers] = useState([]);
  const [teamLoaded, setTeamLoaded] = useState(false);
  const [rawCustomers, setRawCustomers] = useState([]);
  const [depositPlans, setDepositPlans] = useState([]);
  const [rawRevenueRecords, setRawRevenueRecords] = useState([]);
  const [priceList, setPriceList] = useState({ services: [], addons: [] });
  const [studioConfig, setStudioConfig] = useState({
    lineOaBasicId: '@391rliyb',
    lineOaInviteUrl: 'https://line.me/R/ti/p/@391rliyb',
    inStoreCheckinKey: 'SR-INSTORE-2026',
    studioMapsUrl: '',
    googleReviewUrl: '',
    selfRescheduleMinHours: 24,
    allowClientSelfReschedule: true,
    showAiHelper: true,
    showLineConciergeCard: true,
    showWaitlistOption: true,
    bookingNoticeBanner: '',
    allowAdvisorAllStoreCheckin: false,
    requirePassportNameVerify: true,
    staffIdleLogoutMinutes: 120,
    maskClientPhoneForStaff: false,
    publicBookingMaxDays: 30,
    enableBodyMapCompareExport: false,
    enablePassportStatementExport: false,
    enableTestClients: false,
    boundKioskDevices: [],
    kioskRevokedBefore: 0,
    revokedKioskDevices: {},
    telegramBotToken: '',
    telegramChatId: '',
    discordWebhookUrl: '',
    internalLinePushEnabled: true
  });
  const [studioConfigDraft, setStudioConfigDraft] = useState({
    lineOaBasicId: '@391rliyb',
    lineOaInviteUrl: 'https://line.me/R/ti/p/@391rliyb',
    studioMapsUrl: '',
    googleReviewUrl: '',
    selfRescheduleMinHours: 24,
    allowClientSelfReschedule: true,
    showAiHelper: true,
    showLineConciergeCard: true,
    showWaitlistOption: true,
    bookingNoticeBanner: '',
    allowAdvisorAllStoreCheckin: false,
    requirePassportNameVerify: true,
    staffIdleLogoutMinutes: 120,
    maskClientPhoneForStaff: false,
    publicBookingMaxDays: 30,
    enableBodyMapCompareExport: false,
    enablePassportStatementExport: false,
    enableTestClients: false,
    telegramBotToken: '',
    telegramChatId: '',
    discordWebhookUrl: '',
    internalLinePushEnabled: true
  });
  const [isSavingStudioConfig, setIsSavingStudioConfig] = useState(false);
  const [isManagingTestClients, setIsManagingTestClients] = useState(false);
  const [studioConfigSaved, setStudioConfigSaved] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showDailyClosingModal, setShowDailyClosingModal] = useState(false);
  const [familyDeductAppt, setFamilyDeductAppt] = useState(null);
  const [showQuickSearch, setShowQuickSearch] = useState(false);
  const [rawWaitlist, setRawWaitlist] = useState([]);
  const [rawClientFeedbacks, setRawClientFeedbacks] = useState([]);
  const [isRotatingStoreKey, setIsRotatingStoreKey] = useState(false);
  const [payrollSnapshots, setPayrollSnapshots] = useState({});
  const [activeAdvisors, setActiveAdvisors] = useState([]);
  const [isAdminHidden, setIsAdminHidden] = useState(false);
  const adminHiddenRef = useRef(false);

  // Auth & navigation state
  const [currentUser, setCurrentUser] = useState(null);
  const isLoggedIn = Boolean(currentUser);
  const isBossOrAdmin = currentUser?.role === 'admin' || currentUser?.id === 'ted';
  const isFrontDeskStaff = currentUser?.role === 'staff';
  const canViewAllStoreAppointments = isBossOrAdmin || isFrontDeskStaff;
  const canOperateAllStoreCheckin =
    isBossOrAdmin || isFrontDeskStaff || Boolean(studioConfig.allowAdvisorAllStoreCheckin);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [isManualLogin, setIsManualLogin] = useState(false);
  const [loginForm, setLoginForm] = useState({ account: '', password: '' });
  const [showPwdModal, setShowPwdModal] = useState(false);
  const [userNewPwd, setUserNewPwd] = useState('');
  const [appMode, setAppMode] = useState(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      return p.get('tab') === 'passport' && !p.get('sso') ? 'tracking' : 'booking';
    } catch {
      return 'booking';
    }
  });
  const [adminTab, setAdminTab] = useState('appointments');
  const [showMobileMoreSheet, setShowMobileMoreSheet] = useState(false);
  const deepLinkProcessedRef = useRef(false);

  // Calendar state
  const [calViewMode, setCalViewMode] = useState('week');
  const [calBaseDate, setCalBaseDate] = useState(new Date());
  const [calTargetAdvisor, setCalTargetAdvisor] = useState('all');
  const [currentTimeLine, setCurrentTimeLine] = useState(new Date());

  // Public booking & tracking state
  const getSavedCustomer = () => {
    try {
      const saved = localStorage.getItem('smartRecoveryCustomer');
      return saved ? JSON.parse(saved) : { name: '', phone: '' };
    } catch {
      return { name: '', phone: '' };
    }
  };
  const savedInfo = useMemo(() => getSavedCustomer(), []);

  const [formData, setFormData] = useState({
    name: savedInfo.name || '',
    phone: savedInfo.phone || '',
    isFirstTime: '',
    durationMinutes: 0,
    advisorId: '',
    date: '',
    timeSlots: [],
    serviceType: '',
    needs: '',
    painLevel: 5,
    bodyParts: []
  });
  const [conflictError, setConflictError] = useState('');
  const [successData, setSuccessData] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [clientSearchPhone, setClientSearchPhone] = useState(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      return p.get('tab') === 'passport' ? p.get('phone') || '' : '';
    } catch {
      return '';
    }
  });
  const [clientVerifyName, setClientVerifyName] = useState(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      return p.get('tab') === 'passport' ? p.get('name') || '' : '';
    } catch {
      return '';
    }
  });
  const [rememberDevice, setRememberDevice] = useState(true);
  const [hasSavedDeviceInfo, setHasSavedDeviceInfo] = useState(() =>
    Boolean(savedInfo.name || savedInfo.phone)
  );
  const [currentDeviceId] = useState(() => getOrCreateDeviceId());
  const [clientAppts, setClientAppts] = useState([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [isSearchingAppt, setIsSearchingAppt] = useState(false);

  // Modals & action guards
  const [showRebookModal, setShowRebookModal] = useState(false);
  const [rebookCustomer, setRebookCustomer] = useState({ name: '', phone: '' });
  const [rebookFormData, setRebookFormData] = useState({
    date: '',
    timeSlots: [],
    service: '',
    consultant: '',
    planKey: 'return_60',
    isFirstTime: 'no',
    durationMinutes: 60,
    needs: ''
  });
  const [rebookSuccessInfo, setRebookSuccessInfo] = useState(null);
  const [isRebooking, setIsRebooking] = useState(false);

  const [showHistoryModal, setShowHistoryModal] = useState(null);
  const [memoInput, setMemoInput] = useState('');
  const [statusInput, setStatusInput] = useState('active');

  const [editingAppt, setEditingAppt] = useState(null);
  const [editFormData, setEditFormData] = useState({ date: '', timeSlots: [], advisorId: '' });
  const [isSavingEditAppt, setIsSavingEditAppt] = useState(false);

  const [showPOS, setShowPOS] = useState(false);
  const [cart, setCart] = useState([]);
  const [customItem, setCustomItem] = useState({ name: '', price: '', qty: 1, sessions: '' });
  const [posCustomer, setPosCustomer] = useState({ phone: '', name: '' });
  const [posApptId, setPosApptId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('現金');
  const [calcDiscount, setCalcDiscount] = useState('10');
  const [calcAdvisor, setCalcAdvisor] = useState('');
  const [isDesignated, setIsDesignated] = useState(false);
  const [isSubmittingPos, setIsSubmittingPos] = useState(false);

  const [isProcessingPkg, setIsProcessingPkg] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [receiptCopyBanner, setReceiptCopyBanner] = useState(null);
  const [receiptCopied, setReceiptCopied] = useState(false);

  // Schedule editor state
  const [scheduleDate, setScheduleDate] = useState(() => getLocalDateStr());
  const [scheduleAdvisorId, setScheduleAdvisorId] = useState('');
  const [selectedSlots, setSelectedSlots] = useState([]);
  const [additionalDates, setAdditionalDates] = useState([]);
  const [rangeStartDate, setRangeStartDate] = useState('');
  const [rangeEndDate, setRangeEndDate] = useState('');
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);

  // Admin filters & management state
  const [apptFilter, setApptFilter] = useState('today');
  const [adminViewAdvisor, setAdminViewAdvisor] = useState('all');
  const [selectedMonth, setSelectedMonth] = useState(getLocalMonthStr());
  const [loadAllHistory, setLoadAllHistory] = useState(false);
  const sixMonthsAgoStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 180);
    return getLocalDateStr(d);
  }, []);
  const sixMonthsAgoMonth = sixMonthsAgoStr.slice(0, 7);

  const effectiveLoadAllHistory =
    loadAllHistory || (Boolean(selectedMonth) && selectedMonth < sixMonthsAgoMonth);

  // Cmd+K / Ctrl+K 團隊全域快速搜尋
  useEffect(() => {
    if (!currentUser) return undefined;
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowQuickSearch((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentUser]);

  const handleToggleLoadAllHistory = () => {
    setLoadAllHistory((prev) => {
      const next = !prev;
      if (!next && selectedMonth && selectedMonth < sixMonthsAgoMonth) {
        setSelectedMonth(getLocalMonthStr());
      }
      return next;
    });
  };
  const [selectedAnalyticsAdvisors, setSelectedAnalyticsAdvisors] = useState([]);

  const [newAdvisor, setNewAdvisor] = useState({ id: '', name: '', pwd: '', role: 'advisor', commissionRate: 50, calendarId: '' });
  const [newProduct, setNewProduct] = useState({ type: 'services', name: '', price: '', commission: '' });
  const [newPlan, setNewPlan] = useState({ label: '', sessions: '', defaultPrice: '' });
  const [editingPlanId, setEditingPlanId] = useState(null);
  const [editPlanForm, setEditPlanForm] = useState({ label: '', sessions: '', defaultPrice: '' });

  const [expandedRevCustomer, setExpandedRevCustomer] = useState(null);
  const [editingRevenue, setEditingRevenue] = useState(null);

  // Unified Auto-Update System (pauses auto-reload while staff has an editing modal open)
  const autoUpdate = useAutoUpdate({
    isBusy: Boolean(
      showPOS ||
        showRebookModal ||
        editingAppt ||
        editingRevenue ||
        showHistoryModal ||
        showDailyClosingModal ||
        isSavingStudioConfig
    ),
  });

  // AI state (staff post-session advice)
  const [adviceMap, setAdviceMap] = useState({});

  // Real-time notification center & Browser Push state
  const [realtimeEvents, setRealtimeEvents] = useState([]);
  const [pushEnabled, setPushEnabled] = useState(() => {
    try {
      return (
        localStorage.getItem('smart_recovery_push_enabled') === '1' &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      );
    } catch {
      return false;
    }
  });
  const pushEnabledRef = useRef(pushEnabled);
  const apptSnapInitRef = useRef(false);
  const prevApptsMapRef = useRef(new Map());
  const custSnapInitRef = useRef(false);
  const prevCustIntakeMapRef = useRef(new Map());

  useEffect(() => {
    pushEnabledRef.current = pushEnabled;
  }, [pushEnabled]);

  const handleTogglePush = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast('此瀏覽器不支援桌面推播通知。');
      return;
    }
    if (pushEnabled) {
      setPushEnabled(false);
      try {
        localStorage.setItem('smart_recovery_push_enabled', '0');
      } catch {
        // ignore
      }
      return;
    }
    try {
      let perm = Notification.permission;
      if (perm !== 'granted') {
        perm = await Notification.requestPermission();
      }
      if (perm === 'granted') {
        setPushEnabled(true);
        try {
          localStorage.setItem('smart_recovery_push_enabled', '1');
        } catch {
          // ignore
        }
        new Notification('智理 Smart Recovery 通知已開啟', {
          body: '有新預約、預約取消或客戶填寫首次行前評估表時，將即時推播提醒您。'
        });
      } else {
        showToast('瀏覽器未授權推播通知，請至瀏覽器網站設定中允許通知權限。');
      }
    } catch (err) {
      console.warn('開啟推播通知失敗：', err);
    }
  };

  const handleMarkAllRead = () => {
    setRealtimeEvents((prev) => prev.map((e) => ({ ...e, read: true })));
  };

  const handleClearEvents = () => {
    setRealtimeEvents([]);
  };

  const handleToggleReminded = async (appt, reminded = true) => {
    if (!appt?.id) return;
    try {
      await updateDoc(doc(db, 'appointments', appt.id), {
        isReminded: Boolean(reminded),
        remindedAt: reminded ? new Date().toISOString() : null,
        remindedBy: reminded ? (currentUser?.name || '手動提醒') : null
      });
    } catch (err) {
      console.error('更新明日提醒狀態失敗：', err);
    }
  };

  // Clock tick for calendar red line
  useEffect(() => {
    const timer = setInterval(() => setCurrentTimeLine(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  // LINE in-app browser redirect
  useEffect(() => {
    const isLineApp = navigator.userAgent.includes('Line');
    const hasExternalParam = window.location.search.includes('openExternalBrowser=1');
    if (isLineApp && !hasExternalParam) {
      const newUrl = new URL(window.location.href);
      newUrl.searchParams.set('openExternalBrowser', '1');
      window.location.href = newUrl.toString();
    }
  }, []);

  // Public Firestore listeners (schedules, settings, plans, users)
  useEffect(() => {
    let cancelled = false;
    let unsubSched = () => {};
    let unsubSettings = () => {};
    let unsubPriceList = () => {};
    let unsubStudioConfig = () => {};
    let unsubPlans = () => {};

    const initPublicListeners = async () => {
      try {
        if (!auth.currentUser) {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error('Firebase Auth 匿名登入失敗：', err);
      }

      if (cancelled) return;

      unsubSched = onSnapshot(
        query(collection(db, 'schedules')),
        (snapshot) => {
          const scheds = [];
          snapshot.forEach((docSnap) => scheds.push({ id: docSnap.id, ...docSnap.data() }));
          setSchedules(scheds);
        },
        (err) => console.error('schedules 監聽失敗：', err)
      );

      unsubSettings = onSnapshot(
        doc(db, 'settings', 'teamConfig'),
        (docSnap) => {
          if (docSnap.exists()) {
            const hidden = docSnap.data().isAdminHidden || false;
            adminHiddenRef.current = hidden;
            setActiveAdvisors(docSnap.data().activeIds || []);
            setIsAdminHidden(hidden);
          }
        },
        (err) => console.error('teamConfig 監聽失敗：', err)
      );

      unsubPriceList = onSnapshot(
        doc(db, 'settings', 'priceList'),
        (docSnap) => {
          if (docSnap.exists()) {
            setPriceList(docSnap.data());
          } else {
            setPriceList({
              services: [
                { name: '單堂調理 (30分)', price: 800 },
                { name: '標準單堂 (60分)', price: 1600 },
                { name: '首次評估 (40分)', price: 2000 }
              ],
              addons: [
                { name: '加時半小', price: 800 },
                { name: '專業肌貼', price: 150 },
                { name: '筋膜球', price: 350 },
                { name: '能量飲', price: 80 }
              ]
            });
          }
        },
        (err) => console.error('priceList 監聽失敗：', err)
      );

      unsubStudioConfig = onSnapshot(
        doc(db, 'settings', 'studioConfig'),
        (docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data();
            const nextBasicId =
              typeof data.lineOaBasicId === 'string' && data.lineOaBasicId.trim()
                ? data.lineOaBasicId.trim()
                : '@391rliyb';
            const rawInvite =
              typeof data.lineOaInviteUrl === 'string' ? data.lineOaInviteUrl.trim() : '';
            const nextInviteUrl =
              rawInvite && rawInvite !== 'https://lin.ee/SaYoB3y'
                ? rawInvite
                : 'https://line.me/R/ti/p/@391rliyb';
            const nextCheckinKey = data.inStoreCheckinKey || 'SR-INSTORE-2026';
            const nextMapsUrl = typeof data.studioMapsUrl === 'string' ? data.studioMapsUrl : '';
            const nextReviewUrl = typeof data.googleReviewUrl === 'string' ? data.googleReviewUrl : '';
            const nextMinHours = Math.max(
              1,
              Math.min(168, Math.round(Number(data.selfRescheduleMinHours) || 24))
            );
            const nextAllowSelfReschedule = data.allowClientSelfReschedule !== false;
            const nextShowAiHelper = data.showAiHelper !== false;
            const nextShowLineConcierge = data.showLineConciergeCard !== false;
            const nextShowWaitlist = data.showWaitlistOption !== false;
            const nextNoticeBanner = typeof data.bookingNoticeBanner === 'string' ? data.bookingNoticeBanner : '';
            const nextAllowAdvisorAllStore = Boolean(data.allowAdvisorAllStoreCheckin);
            const nextRequirePassportNameVerify = data.requirePassportNameVerify !== false;
            const nextStaffIdleLogoutMinutes =
              data.staffIdleLogoutMinutes !== undefined
                ? Math.max(0, Math.min(480, Math.round(Number(data.staffIdleLogoutMinutes) || 0)))
                : 120;
            const nextMaskClientPhoneForStaff = Boolean(data.maskClientPhoneForStaff);
            const nextPublicBookingMaxDays =
              data.publicBookingMaxDays !== undefined
                ? Math.max(7, Math.min(365, Math.round(Number(data.publicBookingMaxDays) || 30)))
                : 30;
            const nextEnableBodyMapCompareExport = Boolean(data.enableBodyMapCompareExport);
            const nextEnablePassportStatementExport = Boolean(data.enablePassportStatementExport);
            const nextEnableTestClients = Boolean(data.enableTestClients);
            const nextBoundKioskDevices = Array.isArray(data.boundKioskDevices)
              ? data.boundKioskDevices
              : [];
            const nextKioskRevokedBefore = Number(data.kioskRevokedBefore) || 0;
            const nextRevokedKioskDevices =
              data.revokedKioskDevices && typeof data.revokedKioskDevices === 'object'
                ? data.revokedKioskDevices
                : {};
            setStudioConfig((prev) => ({
              ...prev,
              lineOaBasicId: nextBasicId,
              lineOaInviteUrl: nextInviteUrl,
              inStoreCheckinKey: nextCheckinKey,
              studioMapsUrl: nextMapsUrl,
              googleReviewUrl: nextReviewUrl,
              selfRescheduleMinHours: nextMinHours,
              allowClientSelfReschedule: nextAllowSelfReschedule,
              showAiHelper: nextShowAiHelper,
              showLineConciergeCard: nextShowLineConcierge,
              showWaitlistOption: nextShowWaitlist,
              bookingNoticeBanner: nextNoticeBanner,
              allowAdvisorAllStoreCheckin: nextAllowAdvisorAllStore,
              requirePassportNameVerify: nextRequirePassportNameVerify,
              staffIdleLogoutMinutes: nextStaffIdleLogoutMinutes,
              maskClientPhoneForStaff: nextMaskClientPhoneForStaff,
              publicBookingMaxDays: nextPublicBookingMaxDays,
              enableBodyMapCompareExport: nextEnableBodyMapCompareExport,
              enablePassportStatementExport: nextEnablePassportStatementExport,
              enableTestClients: nextEnableTestClients,
              boundKioskDevices: nextBoundKioskDevices,
              kioskRevokedBefore: nextKioskRevokedBefore,
              revokedKioskDevices: nextRevokedKioskDevices
            }));
            setStudioConfigDraft((prev) => ({
              ...prev,
              lineOaBasicId: nextBasicId,
              lineOaInviteUrl: nextInviteUrl,
              studioMapsUrl: nextMapsUrl,
              googleReviewUrl: nextReviewUrl,
              selfRescheduleMinHours: nextMinHours,
              allowClientSelfReschedule: nextAllowSelfReschedule,
              showAiHelper: nextShowAiHelper,
              showLineConciergeCard: nextShowLineConcierge,
              showWaitlistOption: nextShowWaitlist,
              bookingNoticeBanner: nextNoticeBanner,
              allowAdvisorAllStoreCheckin: nextAllowAdvisorAllStore,
              requirePassportNameVerify: nextRequirePassportNameVerify,
              staffIdleLogoutMinutes: nextStaffIdleLogoutMinutes,
              maskClientPhoneForStaff: nextMaskClientPhoneForStaff,
              publicBookingMaxDays: nextPublicBookingMaxDays,
              enableBodyMapCompareExport: nextEnableBodyMapCompareExport,
              enablePassportStatementExport: nextEnablePassportStatementExport,
              enableTestClients: nextEnableTestClients
            }));
          }
        },
        (err) => console.error('studioConfig 監聽失敗：', err)
      );

      unsubPlans = onSnapshot(
        collection(db, 'deposit_plans'),
        (snapshot) => {
          const plans = [];
          snapshot.forEach((docSnap) => plans.push({ id: docSnap.id, ...docSnap.data() }));
          setDepositPlans(plans.sort((a, b) => (a.sessions || 0) - (b.sessions || 0)));
        },
        (err) => console.error('deposit_plans 監聽失敗：', err)
      );
    };

    initPublicListeners();

    return () => {
      cancelled = true;
      unsubSched();
      unsubSettings();
      unsubPriceList();
      unsubStudioConfig();
      unsubPlans();
    };
  }, []);

  // 公開端專用：僅在「未登入」狀態監聽去敏版 settings/publicTeam，避免登入後反向覆蓋完整 users 資料（calendarId、commissionRate）
  useEffect(() => {
    if (isLoggedIn) return undefined;
    let cancelled = false;
    let unsubTeam = () => {};

    const initPublicTeam = async () => {
      try {
        if (!auth.currentUser) {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error('Firebase Auth 匿名登入失敗：', err);
      }
      if (cancelled) return;

      unsubTeam = onSnapshot(
        doc(db, 'settings', 'publicTeam'),
        async (docSnap) => {
          let members = [];
          if (docSnap.exists() && Array.isArray(docSnap.data()?.members) && docSnap.data().members.length > 0) {
            members = docSnap.data().members.map(sanitizePublicTeamMember).filter(Boolean);
          } else {
            // 相容遷移：若尚未建立 publicTeam，單次讀取 users 並立即剔除敏感欄位（pwd 等）
            try {
              const fallbackSnap = await getDocs(collection(db, 'users'));
              fallbackSnap.forEach((uDoc) => {
                const clean = sanitizePublicTeamMember({ id: uDoc.id, ...uDoc.data() });
                if (clean) members.push(clean);
              });
            } catch (fallbackErr) {
              console.error('publicTeam fallback 讀取失敗：', fallbackErr);
            }
          }
          if (cancelled) return;
          const sorted = sortTeamMembers(members);
          setTeamMembers(sorted);
          setSelectedAnalyticsAdvisors((prev) => (prev.length > 0 ? prev : sorted.map((m) => m.id)));
          if (sorted.length > 0) {
            setLoginForm((prev) => {
              if (prev.account) return prev;
              const visible = sorted.filter((m) => !(m.id === 'admin' && adminHiddenRef.current));
              return { ...prev, account: visible[0]?.id || sorted[0].id };
            });
          }
          setTeamLoaded(true);
        },
        (err) => {
          console.error('publicTeam 監聽失敗：', err);
          setTeamLoaded(true);
        }
      );
    };

    initPublicTeam();
    return () => {
      cancelled = true;
      unsubTeam();
    };
  }, [isLoggedIn]);



  // Helper to establish staff session
  const establishStaffSession = async (user, options = {}) => {
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
    } catch (err) {
      console.error('Firebase Auth 匿名登入失敗：', err);
    }

    setCurrentUser(user);
    setScheduleAdvisorId(user.id);
    setApptFilter('today');
    setAdminViewAdvisor('all');
    const adminCheck = user.role === 'admin' || user.id === 'ted';
    const staffCheck = user.role === 'staff';
    setCalTargetAdvisor(adminCheck || staffCheck ? 'all' : user.id);

    const loginAt =
      options.restoredLoginAt !== undefined ? Number(options.restoredLoginAt) || 0 : Date.now();
    const deviceId = options.restoredDeviceId || getOrCreateDeviceId();

    if (!options.isRestore) {
      writeStaffSession(user, { deviceId, loginAt });
      registerStaffDevice(db, user.id, '預約系統').catch(() => {});
    }

    if (options.month && /^\d{4}-\d{2}$/.test(options.month)) {
      setSelectedMonth(options.month);
    }
    if (options.tab && ALLOWED_TABS.has(options.tab)) {
      const blockedForRole =
        (ADMIN_ONLY_TABS.has(options.tab) && !adminCheck) ||
        (staffCheck && STAFF_HIDDEN_TABS.has(options.tab));
      if (!blockedForRole) {
        setAdminTab(options.tab);
      } else if (staffCheck) {
        setAdminTab('frontdesk');
      } else if (adminCheck) {
        setAdminTab('cockpit');
      } else {
        setAdminTab('appointments');
      }
    } else if (adminCheck) {
      setAdminTab('cockpit');
    } else if (staffCheck) {
      setAdminTab('frontdesk');
    } else {
      setAdminTab('appointments');
    }
    if (options.phone) {
      const norm = normalizeContact(options.phone);
      if (norm) {
        setShowHistoryModal(norm);
        getDoc(doc(db, 'customerMemos', norm))
          .then((snap) => {
            const memoData = snap.exists() ? snap.data() : {};
            setMemoInput(memoData.text || '');
            setStatusInput(memoData.status || 'active');
          })
          .catch(() => {
            setMemoInput('');
            setStatusInput('active');
          });
      }
    }
  };

  const establishStaffSessionRef = useRef(establishStaffSession);
  useEffect(() => {
    establishStaffSessionRef.current = establishStaffSession;
  });

  // 一次性 SSO Token (?sso=...&tab=...&month=...&phone=...) 與 localStorage session 還原
  useEffect(() => {
    if (!teamLoaded || deepLinkProcessedRef.current) return;
    deepLinkProcessedRef.current = true;

    const params = new URLSearchParams(window.location.search);
    const ssoToken = params.get('sso');
    const tabParam = params.get('tab');
    const monthParam = params.get('month');
    const phoneParam = params.get('phone');

    if (ssoToken) {
      window.history.replaceState({}, '', window.location.pathname);
      let cancelledSso = false;
      (async () => {
        if (!auth.currentUser) {
          await signInAnonymously(auth).catch(() => {});
        }
        const ssoUser = await consumeSsoToken(db, ssoToken);
        if (cancelledSso || !ssoUser) return;
        const matched = teamMembers.find((m) => m.id === ssoUser.id) || ssoUser;
        establishStaffSessionRef.current(matched, { tab: tabParam, month: monthParam, phone: phoneParam });
      })();
      return () => {
        cancelledSso = true;
      };
    }

    const saved = readStaffSession();
    if (saved?.id) {
      const matched = teamMembers.find((m) => m.id === saved.id);
      if (matched) {
        Promise.resolve().then(() => {
          establishStaffSessionRef.current(matched, {
            tab: tabParam,
            month: monthParam,
            phone: phoneParam,
            isRestore: true,
            restoredLoginAt: saved.loginAt || 0,
            restoredDeviceId: saved.deviceId || ''
          });
        });
      } else {
        try {
          localStorage.removeItem(SESSION_STORAGE_KEY);
        } catch {
          // ignore storage errors
        }
      }
    }
  }, [teamLoaded, teamMembers]);

  const emitRealtimeEvents = (newEvents) => {
    if (!newEvents || newEvents.length === 0) return;
    setRealtimeEvents((prev) => [...newEvents, ...prev].slice(0, 30));
    if (
      pushEnabledRef.current &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      newEvents.forEach((ev) => {
        try {
          new Notification(ev.title, { body: ev.body });
        } catch {
          // ignore push errors
        }
      });
    }
  };

  // Effect A: Time-windowed listeners (appointments & revenueRecords)
  // Switching history window only re-subscribes these two collections without tearing down the rest.
  useEffect(() => {
    apptSnapInitRef.current = false;
    prevApptsMapRef.current = new Map();

    const todayStr = getLocalDateStr();
    const apptQuery = currentUser
      ? (effectiveLoadAllHistory
          ? query(collection(db, 'appointments'))
          : query(collection(db, 'appointments'), where('date', '>=', sixMonthsAgoStr)))
      : query(collection(db, 'appointments'), where('date', '>=', todayStr));

    const unsubAppt = onSnapshot(
      apptQuery,
      (snapshot) => {
        const appts = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const slotsArray = data.timeSlots || (data.timeSlot ? [data.timeSlot] : []);
          appts.push({ id: docSnap.id, ...data, timeSlots: slotsArray });
        });
        appts.sort((a, b) => {
          if (!a.date || !b.date) return 0;
          if (a.date !== b.date) return a.date.localeCompare(b.date);
          return compareSlots(
            a.exactDisplayTime || a.timeSlots?.[0] || '',
            b.exactDisplayTime || b.timeSlots?.[0] || ''
          );
        });

        if (currentUser) {
          const nextMap = new Map();
          appts.forEach((a) => nextMap.set(a.id, a.status));
          if (!apptSnapInitRef.current) {
            apptSnapInitRef.current = true;
            prevApptsMapRef.current = nextMap;
          } else {
            const detected = [];
            const nowIso = new Date().toISOString();
            appts.forEach((a) => {
              if (isTestClientRecord(a)) return;
              if (!prevApptsMapRef.current.has(a.id)) {
                detected.push({
                  id: `new_appt_${a.id}_${Date.now()}`,
                  type: 'new_appt',
                  title: `新預約：${a.name || '客戶'}`,
                  body: `${a.date || ''} ${a.exactDisplayTime || ''} ・ ${a.serviceType || ''} (${a.advisorName || '顧問'})`,
                  phone: a.phone || '',
                  apptId: a.id,
                  createdAt: nowIso,
                  read: false
                });
              } else if (
                prevApptsMapRef.current.get(a.id) !== '已取消' &&
                a.status === '已取消'
              ) {
                detected.push({
                  id: `cancel_appt_${a.id}_${Date.now()}`,
                  type: 'cancel_appt',
                  title: `預約已取消：${a.name || '客戶'}`,
                  body: `${a.date || ''} ${a.exactDisplayTime || ''} (${a.advisorName || '顧問'})`,
                  phone: a.phone || '',
                  apptId: a.id,
                  createdAt: nowIso,
                  read: false
                });
              }
            });
            prevApptsMapRef.current = nextMap;
            emitRealtimeEvents(detected);
          }
        }

        setRawAppointments(appts);
      },
      (err) => console.error('appointments 監聽失敗：', err)
    );

    if (!currentUser) {
      return () => {
        unsubAppt();
      };
    }

    const revenueQuery = effectiveLoadAllHistory
      ? query(collection(db, 'revenueRecords'))
      : query(collection(db, 'revenueRecords'), where('dateStr', '>=', sixMonthsAgoStr));

    const unsubRevenue = onSnapshot(
      revenueQuery,
      (snapshot) => {
        const records = [];
        snapshot.forEach((docSnap) => records.push({ id: docSnap.id, ...docSnap.data() }));
        setRawRevenueRecords(records);
      },
      (err) => console.error('revenueRecords 監聽失敗：', err)
    );

    return () => {
      unsubAppt();
      unsubRevenue();
    };
  }, [currentUser, effectiveLoadAllHistory, sixMonthsAgoStr]);

  // Effect B: Permanent logged-in listeners (memos, customers, snapshots, waitlist, users, client_feedbacks, notificationConfig)
  useEffect(() => {
    if (!currentUser) return undefined;
    custSnapInitRef.current = false;
    prevCustIntakeMapRef.current = new Map();

    const unsubMemos = onSnapshot(
      query(collection(db, 'customerMemos')),
      (snapshot) => {
        const memos = {};
        snapshot.forEach((docSnap) => {
          memos[docSnap.id] = docSnap.data();
        });
        setRawCustomerMemos(memos);
      },
      (err) => console.error('customerMemos 監聽失敗：', err)
    );

    const unsubCustomers = onSnapshot(
      collection(db, 'customers'),
      (snapshot) => {
        const custList = [];
        snapshot.forEach((docSnap) => custList.push({ id: docSnap.id, ...docSnap.data() }));

        const nextIntakeMap = new Map();
        custList.forEach((c) => nextIntakeMap.set(c.id, Boolean(c.hasNewIntake)));
        if (!custSnapInitRef.current) {
          custSnapInitRef.current = true;
          prevCustIntakeMapRef.current = nextIntakeMap;
        } else {
          const detected = [];
          const nowIso = new Date().toISOString();
          custList.forEach((c) => {
            if (isTestClientRecord(c)) return;
            const wasNew = prevCustIntakeMapRef.current.get(c.id) === true;
            if (!wasNew && c.hasNewIntake === true) {
              detected.push({
                id: `new_intake_${c.id}_${Date.now()}`,
                type: 'new_intake',
                title: `新首次行前評估表送出：${c.name || c.phone || '客戶'}`,
                body: `客戶已完成行前評估與服務同意簽名，點擊開啟評估戰情室檢視`,
                phone: c.phone || c.id,
                createdAt: nowIso,
                read: false
              });
            }
          });
          prevCustIntakeMapRef.current = nextIntakeMap;
          emitRealtimeEvents(detected);
        }

        setRawCustomers(custList);
      },
      (err) => console.error('customers 監聽失敗：', err)
    );

    const unsubSnapshots = onSnapshot(
      collection(db, 'payroll_snapshots'),
      (snapshot) => {
        const snaps = {};
        snapshot.forEach((docSnap) => {
          snaps[docSnap.id] = docSnap.data();
        });
        setPayrollSnapshots(snaps);
      },
      (err) => console.error('payroll_snapshots 監聽失敗：', err)
    );

    const unsubWaitlist = onSnapshot(
      collection(db, 'waitlist'),
      (snapshot) => {
        const list = [];
        snapshot.forEach((docSnap) => list.push({ id: docSnap.id, ...docSnap.data() }));
        setRawWaitlist(list);
      },
      (err) => console.error('waitlist 監聽失敗：', err)
    );

    const unsubFeedbacks = onSnapshot(
      collection(db, 'client_feedbacks'),
      (snapshot) => {
        const list = [];
        snapshot.forEach((docSnap) => list.push({ id: docSnap.id, ...docSnap.data() }));
        list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        setRawClientFeedbacks(list);
      },
      (err) => console.error('client_feedbacks 監聽失敗：', err)
    );

    const unsubUsersAuthed = onSnapshot(
      collection(db, 'users'),
      (snapshot) => {
        const members = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() || {};
          // 移除前端不需要的明文密碼欄位，僅保留管理與排班欄位
          const { pwd: _omittedPwd, ...safeData } = data;
          void _omittedPwd;
          members.push({ id: docSnap.id, ...safeData });
        });
        const sorted = sortTeamMembers(members);
        setTeamMembers(sorted);
        setTeamLoaded(true);
        setSelectedAnalyticsAdvisors((prev) => {
          if (prev.length === 0) return sorted.map((m) => m.id);
          const merged = new Set(prev);
          sorted.forEach((m) => {
            if (!merged.has(m.id)) merged.add(m.id);
          });
          return Array.from(merged);
        });
        if (isBossOrAdmin && sorted.length > 0) {
          syncPublicTeamDoc(db, sorted).catch(() => {});
        }
      },
      (err) => console.error('users 授權監聽失敗：', err)
    );

    let unsubNotifConfig = () => {};
    if (isBossOrAdmin) {
      unsubNotifConfig = onSnapshot(
        doc(db, 'settings', 'notificationConfig'),
        async (docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data();
            const privPatch = {
              telegramBotToken: typeof data.telegramBotToken === 'string' ? data.telegramBotToken : '',
              telegramChatId: typeof data.telegramChatId === 'string' ? data.telegramChatId : '',
              discordWebhookUrl: typeof data.discordWebhookUrl === 'string' ? data.discordWebhookUrl : '',
              internalLinePushEnabled: data.internalLinePushEnabled !== false
            };
            setStudioConfig((prev) => ({ ...prev, ...privPatch }));
            setStudioConfigDraft((prev) => ({ ...prev, ...privPatch }));
          } else {
            // 相容遷移：若尚未拆出私有文件，先從舊 studioConfig 讀取一次既有通知設定
            try {
              const legacySnap = await getDoc(doc(db, 'settings', 'studioConfig'));
              if (legacySnap.exists()) {
                const legacy = legacySnap.data();
                const legacyPatch = {
                  telegramBotToken: typeof legacy.telegramBotToken === 'string' ? legacy.telegramBotToken : '',
                  telegramChatId: typeof legacy.telegramChatId === 'string' ? legacy.telegramChatId : '',
                  discordWebhookUrl: typeof legacy.discordWebhookUrl === 'string' ? legacy.discordWebhookUrl : '',
                  internalLinePushEnabled: legacy.internalLinePushEnabled !== false
                };
                setStudioConfig((prev) => ({ ...prev, ...legacyPatch }));
                setStudioConfigDraft((prev) => ({ ...prev, ...legacyPatch }));
              }
            } catch {
              // ignore legacy read failure
            }
          }
        },
        (err) => console.error('notificationConfig 監聽失敗：', err)
      );
    }

    return () => {
      unsubMemos();
      unsubCustomers();
      unsubSnapshots();
      unsubWaitlist();
      unsubFeedbacks();
      unsubUsersAuthed();
      unsubNotifConfig();
    };
  }, [currentUser, isBossOrAdmin]);

  // Derived clean slices isolating test clients (and permanently keeping test revenue out of financials)
  const enableTestClients = Boolean(studioConfig.enableTestClients);
  const realAppointments = useMemo(
    () => rawAppointments.filter((a) => !isTestClientRecord(a)),
    [rawAppointments]
  );
  const realRevenueRecords = useMemo(
    () => rawRevenueRecords.filter((r) => !isTestClientRecord(r)),
    [rawRevenueRecords]
  );
  const realCustomers = useMemo(
    () => rawCustomers.filter((c) => !isTestClientRecord(c)),
    [rawCustomers]
  );
  const realWaitlist = useMemo(
    () => rawWaitlist.filter((w) => !isTestClientRecord(w)),
    [rawWaitlist]
  );
  const realClientFeedbacks = useMemo(
    () => rawClientFeedbacks.filter((f) => !isTestClientRecord(f)),
    [rawClientFeedbacks]
  );

  const appointments = enableTestClients ? rawAppointments : realAppointments;
  const customers = enableTestClients ? rawCustomers : realCustomers;
  // 正式營收／帳務／報表永遠排除測試個案收銀紀錄
  const revenueRecords = realRevenueRecords;
  const customerMemos = useMemo(() => {
    if (enableTestClients) return rawCustomerMemos;
    const filtered = {};
    Object.entries(rawCustomerMemos).forEach(([key, val]) => {
      if (!isTestClientRecord({ id: key, ...val })) {
        filtered[key] = val;
      }
    });
    return filtered;
  }, [rawCustomerMemos, enableTestClients]);
  const waitlist = enableTestClients ? rawWaitlist : realWaitlist;
  const clientFeedbacks = enableTestClients ? rawClientFeedbacks : realClientFeedbacks;

  // Normalized lookup maps for customers & memos
  const customerByNormPhone = useMemo(() => {
    const map = {};
    customers.forEach((c) => {
      const k1 = normalizeContact(c.phone || '');
      const k2 = normalizeContact(c.id || '');
      if (k1) map[k1] = c;
      if (k2) map[k2] = c;
    });
    return map;
  }, [customers]);

  const memoByNormPhone = {};
  Object.entries(customerMemos).forEach(([key, data]) => {
    const norm = normalizeContact(key);
    if (norm) memoByNormPhone[norm] = { ...data, _docId: key };
  });

  // 排班日期／顧問切換時直接同步既有班表（無須 effect）
  const syncScheduleSelection = (nextAdvisorId, nextDate) => {
    if (nextAdvisorId && nextDate) {
      const existing = schedules.find((s) => s.advisorId === nextAdvisorId && s.date === nextDate);
      setSelectedSlots(existing ? existing.slots : []);
      setAdditionalDates([]);
    }
  };
  const handleScheduleAdvisorChange = (nextAdvisorId) => {
    setScheduleAdvisorId(nextAdvisorId);
    syncScheduleSelection(nextAdvisorId, scheduleDate);
  };
  const handleScheduleDateChange = (nextDate) => {
    setScheduleDate(nextDate);
    syncScheduleSelection(scheduleAdvisorId, nextDate);
  };

  // Derived data
  const displayTeam = useMemo(
    () => teamMembers.filter((m) => !(m.id === 'admin' && isAdminHidden)),
    [teamMembers, isAdminHidden]
  );

  const next28Days = useMemo(() => {
    const days = [];
    const today = new Date();
    const maxDays = Math.max(
      7,
      Math.min(365, Math.round(Number(studioConfig.publicBookingMaxDays) || 30))
    );
    for (let i = 1; i <= maxDays; i++) {
      const nextDay = new Date(today);
      nextDay.setDate(today.getDate() + i);
      days.push(getLocalDateStr(nextDay));
    }
    return days;
  }, [studioConfig.publicBookingMaxDays]);

  const availableMonths = useMemo(() => {
    const months = new Set();
    appointments.forEach((a) => {
      if (a.date && a.date.length >= 7) months.add(a.date.substring(0, 7));
    });
    revenueRecords.forEach((r) => {
      const d = extractRecordDateStr(r);
      if (d && d.length >= 7) months.add(d.substring(0, 7));
    });
    const monthArray = Array.from(months).sort().reverse();
    const currentMonth = getLocalMonthStr();
    if (!monthArray.includes(currentMonth)) monthArray.unshift(currentMonth);
    return monthArray;
  }, [appointments, revenueRecords]);

  // Revenue grouped by customer (prefer r.customerName before falling back to item.name parsing)
  const monthlyRevenuesByCustomer = useMemo(() => {
    const filtered = revenueRecords.filter((r) => extractRecordDateStr(r).startsWith(selectedMonth));
    const groups = {};
    filtered.forEach((r) => {
      let cName = (r.customerName || '').trim();
      if (!cName) {
        const baseItem = (r.items || []).find((i) => i.isBase || (i.name && i.name.includes('(')));
        if (baseItem?.name) {
          const match = baseItem.name.match(/\(([^)]+)\)/);
          if (match) cName = match[1].trim();
        }
      }
      if (!cName) cName = '一般現場客';

      if (!groups[cName]) groups[cName] = { total: 0, records: [] };
      groups[cName].records.push(r);
      groups[cName].total += Number(r.finalAmount ?? r.amount ?? 0);
    });
    return Object.entries(groups).sort((a, b) => b[1].total - a[1].total);
  }, [revenueRecords, selectedMonth]);

  const cartTotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const calcFinalAmount = Math.round((cartTotal * (Number(calcDiscount) || 10)) / 10);

  const editAvailableSlots = useMemo(() => {
    if (!editFormData.date || !editFormData.advisorId) return [];
    const dailySchedule = schedules.find(
      (s) => s.advisorId === editFormData.advisorId && s.date === editFormData.date
    );
    if (!dailySchedule || !dailySchedule.slots) return [];

    const bookedSlots = appointments
      .filter(
        (a) =>
          a.advisorId === editFormData.advisorId &&
          a.date === editFormData.date &&
          a.status !== '已取消' &&
          a.id !== editingAppt?.id
      )
      .flatMap((a) => a.timeSlots || []);

    return sortTimeSlots(dailySchedule.slots.filter((slot) => !bookedSlots.includes(slot)));
  }, [editFormData.date, editFormData.advisorId, schedules, appointments, editingAppt]);

  const rebookAvailableSlots = useMemo(() => {
    if (!rebookFormData.date || !rebookFormData.consultant) return [];
    const dailySchedule = schedules.find(
      (s) => s.advisorId === rebookFormData.consultant && s.date === rebookFormData.date
    );
    if (!dailySchedule?.slots) return [];
    const bookedSlots = appointments
      .filter(
        (a) =>
          a.advisorId === rebookFormData.consultant &&
          a.date === rebookFormData.date &&
          a.status !== '已取消'
      )
      .flatMap((a) => a.timeSlots || []);
    return sortTimeSlots(dailySchedule.slots.filter((slot) => !bookedSlots.includes(slot)));
  }, [rebookFormData.date, rebookFormData.consultant, schedules, appointments]);

  const advisorFutureSchedules = useMemo(() => {
    if (!scheduleAdvisorId) return [];
    const today = getLocalDateStr();
    return schedules
      .filter((s) => s.advisorId === scheduleAdvisorId && s.date >= today && s.slots && s.slots.length > 0)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [schedules, scheduleAdvisorId]);

  const analyticsData = useMemo(() => {
    if (!currentUser || !isBossOrAdmin) return null;
    return calculateTeamPayroll({
      appointments: realAppointments,
      revenueRecords: realRevenueRecords,
      teamMembers,
      payrollSnapshots,
      month: selectedMonth,
      selectedAdvisorIds: selectedAnalyticsAdvisors
    });
  }, [
    realAppointments,
    realRevenueRecords,
    teamMembers,
    payrollSnapshots,
    selectedMonth,
    selectedAnalyticsAdvisors,
    currentUser,
    isBossOrAdmin
  ]);

  const blacklistedList = useMemo(() => {
    return Object.entries(customerMemos)
      .filter(([, data]) => data?.text && data.text.includes('【黑名單】'))
      .map(([phone, data]) => {
        const norm = normalizeContact(phone);
        const latestAppt = appointments.find((a) => normalizeContact(a.phone) === norm);
        const matchedCust = customerByNormPhone[norm];
        return {
          phone,
          name: latestAppt?.name || matchedCust?.name || '未知客戶',
          memo: data.text
        };
      });
  }, [customerMemos, appointments, customerByNormPhone]);

  const publicBookableTeam = useMemo(
    () => teamMembers.filter((m) => m.role !== 'staff'),
    [teamMembers]
  );

  const displayAppointments = useMemo(() => {
    let rawList = appointments;
    if (canViewAllStoreAppointments && adminViewAdvisor !== 'all') {
      rawList = appointments.filter((a) => a.advisorId === adminViewAdvisor);
    } else if (!canViewAllStoreAppointments && currentUser) {
      rawList = appointments.filter((a) => a.advisorId === currentUser.id);
    }
    const todayStr = getLocalDateStr();

    return rawList.filter((appt) => {
      if (!appt.date) return false;
      if (apptFilter === 'today') return appt.date === todayStr && appt.status !== '已完成' && appt.status !== '已取消';
      if (apptFilter === 'upcoming') return appt.date > todayStr && appt.status !== '已完成' && appt.status !== '已取消';
      if (apptFilter === 'past') return appt.date < todayStr || appt.status === '已完成' || appt.status === '已取消';
      return true;
    });
  }, [appointments, canViewAllStoreAppointments, adminViewAdvisor, currentUser, apptFilter]);

  const monthlyFilteredOrders = useMemo(() => {
    return appointments.filter((appt) => {
      if (!appt.date || !appt.date.startsWith(selectedMonth)) return false;
      if (!canViewAllStoreAppointments && currentUser) {
        return appt.advisorId === currentUser.id;
      }
      if (canViewAllStoreAppointments && adminViewAdvisor !== 'all') {
        return appt.advisorId === adminViewAdvisor;
      }
      return true;
    });
  }, [appointments, selectedMonth, canViewAllStoreAppointments, currentUser, adminViewAdvisor]);

  // ==============================================
  // Handlers
  // ==============================================

  const todayAppointments = useMemo(() => {
    const todayStr = getLocalDateStr();
    return appointments
      .filter((a) => a.date === todayStr && a.status !== '已取消')
      .sort((a, b) =>
        compareSlots(
          a.exactDisplayTime || a.timeSlots?.[0] || '',
          b.exactDisplayTime || b.timeSlots?.[0] || ''
        )
      );
  }, [appointments]);

  const todayPendingCheckinCount = useMemo(
    () =>
      todayAppointments.filter((a) => {
        if (a.status === '已報到' || a.status === '已完成') return false;
        if (!canOperateAllStoreCheckin && currentUser?.id && a.advisorId !== currentUser.id) {
          return false;
        }
        return true;
      }).length,
    [todayAppointments, canOperateAllStoreCheckin, currentUser]
  );

  // Team management
  const [isReorderingTeam, setIsReorderingTeam] = useState(false);

  const unresolvedFeedbackCount = useMemo(
    () => clientFeedbacks.filter((f) => Number(f.rating) <= 3 && f.followUpStatus !== 'resolved').length,
    [clientFeedbacks]
  );

  // 操作邏輯（拆至 src/hooks/）
  const { handleLogin, handleLogout, handleUpdatePassword, handleUpdateCommission, getAdvisorCalendarId, handleUpdateCalendarId, handleUpdateAdvisorProfile, handleUpdateFeedbackStatus, handleTogglePaid, handleUpdateRevenue, handleDeleteRevenue, exportToGoogleSheets, handleSaveStudioConfig, handleToggleTestClients, handleResetTestClients, handlePurgeTestClients, handleMarkCareDone, handleResolveWaitlist, handleDeleteWaitlist, handleRotateStoreKey, handleUnbindCustomerLine, handleRevokeKioskDevice, handleRevokeAllKioskDevices, handleRevokeStaffDevice, handleForceLogoutMember, handleForceLogoutAllOtherDevices, handleAddProduct, handleDeleteProduct, handleAddPlan, handleDeletePlan, handleStartEditPlan, handleSaveEditPlan } = useAdminActions({ currentUser, customerByNormPhone, displayTeam, editPlanForm, editingRevenue, establishStaffSession, isBossOrAdmin, isManagingTestClients, isRotatingStoreKey, loginForm, newPlan, newProduct, payrollSnapshots, priceList, revenueRecords, setAdditionalDates, setAdminTab, setClientFeedbacks: setRawClientFeedbacks, setCurrentUser, setEditPlanForm, setEditingAppt, setEditingPlanId, setEditingRevenue, setIsManagingTestClients, setIsRotatingStoreKey, setIsSavingStudioConfig, setLoginForm, setNewPlan, setNewProduct, setRangeEndDate, setRangeStartDate, setRealtimeEvents, setReceiptCopied, setReceiptCopyBanner, setShowDailyClosingModal, setShowHistoryModal, setShowLoginModal, setShowPOS, setShowPwdModal, setShowQrModal, setShowRebookModal, setStudioConfig, setStudioConfigDraft, setStudioConfigSaved, setUserNewPwd, studioConfigDraft, teamMembers });
  const { handleAddCartItem, handleAddCustomItem, handleClosePos, handleSelectTodayAppt, handleConfirmPayment, handleQuickCheckout, handleOpenPosForCustomer, handleDeductPackage, handleDeductFamilyPackage, handleUpdateApptStatus } = usePosActions({ appointments, calcAdvisor, calcDiscount, calcFinalAmount, cart, cartTotal, currentUser, customItem, customerByNormPhone, customers, getAdvisorCalendarId, isDesignated, isProcessingPkg, isSubmittingPos, isUpdatingStatus, paymentMethod, posApptId, posCustomer, priceList, setCalcAdvisor, setCalcDiscount, setCart, setCustomItem, setIsDesignated, setIsProcessingPkg, setIsSubmittingPos, setIsUpdatingStatus, setPaymentMethod, setPosApptId, setPosCustomer, setReceiptCopied, setReceiptCopyBanner, setShowPOS, teamMembers, todayAppointments });
  const { handleEmptySlotClick, handleOpenNewBooking, handleOpenRebookModal, handleSubmitRebook, handleOpenHistoryModal, handleSaveMemo, handleRemoveBlacklist, handleSubmit, handleSearchAppt, handleInputChange, toggleBodyPart, handleDelete, handleOpenEditModal, handleToggleEditSlot, handleSaveEditAppt, handleClearDeviceMemory } = useBookingActions({ activeAdvisors, calTargetAdvisor, clientSearchPhone, editFormData, editingAppt, formData, getAdvisorCalendarId, isRebooking, isSavingEditAppt, isSubmitting, memoByNormPhone, memoInput, rebookCustomer, rebookFormData, rememberDevice, schedules, setClientAppts, setClientSearchPhone, setClientVerifyName, setConflictError, setEditFormData, setEditingAppt, setFormData, setHasSavedDeviceInfo, setHasSearched, setIsRebooking, setIsSavingEditAppt, setIsSearchingAppt, setIsSubmitting, setMemoInput, setRebookCustomer, setRebookFormData, setRebookSuccessInfo, setShowHistoryModal, setShowRebookModal, setStatusInput, setSuccessData, showHistoryModal, statusInput, studioConfig, teamMembers });
  const { handleMoveAdvisorOrder, handleAddAdvisor, handleDeleteAdvisor, handleToggleAdminVisibility, handleSectionSelect, toggleAdminSlot, toggleExtraDate, handleBatchAddRange, handleSaveSchedule, handleCopyLastWeekSingleDay, handleCopyLastWeekFullWeek, handleDeleteFullDay, handleToggleAdvisor, generatePostSessionAdvice, copyAdvice } = useTeamScheduleActions({ activeAdvisors, additionalDates, adviceMap, currentUser, isAdminHidden, isBossOrAdmin, isReorderingTeam, newAdvisor, rangeEndDate, rangeStartDate, scheduleAdvisorId, scheduleDate, schedules, selectedSlots, setActiveAdvisors, setAdditionalDates, setAdviceMap, setIsReorderingTeam, setIsSavingSchedule, setNewAdvisor, setRangeEndDate, setRangeStartDate, setSelectedSlots, teamMembers });

  const handleLogoutRef = useRef(handleLogout);
  useEffect(() => {
    handleLogoutRef.current = handleLogout;
  });

  // 即時監聽當前帳號裝置撤銷狀態（遠端強制登出／重設密碼／刪除帳號）
  useEffect(() => {
    const activeId = currentUser?.id;
    if (!activeId) return undefined;
    const unsubRevoke = onSnapshot(
      doc(db, 'users', activeId),
      (snap) => {
        const session = readStaffSession();
        if (!snap.exists() || isSessionRevoked(snap.data(), session)) {
          handleLogoutRef.current({
            forced: true,
            reason: '🔒 此裝置的登入權限已被管理員解除，請重新登入。'
          });
        }
      },
      (err) => console.error('裝置撤銷監聽失敗：', err)
    );
    return () => unsubRevoke();
  }, [currentUser?.id]);

  // 後台閒置自動安全登出
  const idleMinutesConfig = Number(studioConfig.staffIdleLogoutMinutes) || 0;
  useEffect(() => {
    if (!currentUser?.id || idleMinutesConfig <= 0) return undefined;
    let lastActivityAt = Date.now();
    let lastThrottledAt = lastActivityAt;
    const markActive = () => {
      const now = Date.now();
      if (now - lastThrottledAt >= 10_000) {
        lastActivityAt = now;
        lastThrottledAt = now;
      }
    };
    const events = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));
    const timer = setInterval(() => {
      if (Date.now() - lastActivityAt >= idleMinutesConfig * 60_000) {
        handleLogoutRef.current({
          forced: true,
          reason: `⏱️ 系統閒置已超過 ${idleMinutesConfig} 分鐘，為保護客資已自動安全登出。`
        });
      }
    }, 30_000);
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, markActive));
      clearInterval(timer);
    };
  }, [currentUser?.id, idleMinutesConfig]);


  const isFeedbackRoute =
    typeof window !== 'undefined' &&
    (window.location.pathname.replace(/\/+$/, '') === '/feedback' ||
      new URLSearchParams(window.location.search).get('view') === 'feedback');

  // ==============================================
  // Render
  // ==============================================
  if (isFeedbackRoute) {
    return (
      <Suspense fallback={LAZY_FALLBACK}>
        <ClientFeedbackPage studioConfig={studioConfig} />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen brand-wave-bg px-3 sm:px-4 md:px-8 pt-0 pb-[max(2rem,env(safe-area-inset-bottom))] font-sans text-slate-800 selection:bg-[#e3b5a1] selection:text-[#192039] flex flex-col relative">
      {/* 手機字體放大防護罩 */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
      html {
        -webkit-text-size-adjust: 100% !important;
        text-size-adjust: 100% !important;
      }
      @media (max-width: 640px) {
        .text-xs {
          font-size: 0.85rem !important;
          line-height: 1.35rem !important;
        }
        .text-sm {
          font-size: 0.95rem !important;
          line-height: 1.45rem !important;
        }
        input, select, textarea {
          font-size: 16px !important;
        }
      }
    `
        }}
      />

      {/* 頂部統一導覽工具列與即時跨系統通知中心（sticky 排版，絕不遮擋內容或通知彈窗） */}
      {!currentUser ? (
        <div className="relative z-20 -mx-3 sm:-mx-4 md:-mx-8 px-3 sm:px-4 md:px-8 pt-[max(0.75rem,env(safe-area-inset-top))] pb-1 flex items-center justify-between bg-transparent">
          <button
            type="button"
            onClick={() => setShowLoginModal(true)}
            className="p-2.5 bg-[#151b2b]/90 backdrop-blur-md rounded-full text-white/60 hover:text-[#e3b5a1] hover:bg-[#202942] border border-white/15 transition-all duration-200 shadow-[0_4px_16px_-4px_rgba(0,0,0,0.35)] shrink-0"
            title="管理員入口"
          >
            <Settings size={18} />
          </button>
        </div>
      ) : (
        <div className="sticky top-0 z-50 -mx-3 sm:-mx-4 md:-mx-8 px-3 sm:px-4 md:px-8 pt-[max(0.6rem,env(safe-area-inset-top))] pb-2.5 mb-4 bg-[#0b1628] border-b border-[#e3b5a1]/25 shadow-[0_10px_28px_-10px_rgba(0,0,0,0.75)]">
          <div className="max-w-7xl mx-auto">
            {/* Row 1: Brand + Desktop Action Capsule + Right Utilities */}
            <div className="flex items-center justify-between gap-2">
              {/* Left — Compact Clickable Brand Identity */}
              <button
                type="button"
                onClick={() =>
                  setAdminTab(isBossOrAdmin ? 'cockpit' : isFrontDeskStaff ? 'frontdesk' : 'appointments')
                }
                className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-90 transition-opacity active:scale-[0.99]"
                title={isBossOrAdmin ? '返回執行長遠端總覽' : '返回主畫面'}
              >
                <div className="w-9 h-9 rounded-full p-[1.5px] bg-gradient-to-b from-[#e3b5a1]/80 to-[#9aa486]/60 shadow-sm shrink-0">
                  <div className="w-full h-full rounded-full overflow-hidden bg-[#0b1628] flex items-center justify-center">
                    <img
                      src="/logo.png"
                      alt="智理運動恢復"
                      width={36}
                      height={36}
                      className="w-full h-full object-contain"
                      onError={(e) => {
                        e.target.style.display = 'none';
                      }}
                    />
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] sm:text-sm font-black tracking-[0.14em] text-white leading-tight truncate">
                    智理運動恢復
                  </div>
                  <div className="text-[9px] sm:text-[10px] font-bold tracking-[0.2em] text-[#e3b5a1]/85 uppercase leading-tight truncate mt-0.5">
                    Smart Recovery
                  </div>
                </div>
              </button>

              {/* Center — Desktop Unified Pill Capsule */}
              <div className="hidden lg:flex items-center gap-1 bg-white/[0.04] border border-white/[0.08] rounded-full px-1.5 py-1">
                <button
                  type="button"
                  onClick={() => setShowPOS(true)}
                  className="h-8 px-3 rounded-full bg-[#9aa486]/20 hover:bg-[#9aa486]/30 text-[#d8e3c4] border border-[#9aa486]/40 text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Wallet size={14} /> 收銀機
                </button>

                <button
                  type="button"
                  onClick={() => setShowQrModal(true)}
                  className="h-8 px-3 rounded-full text-[#e3b5a1] hover:bg-white/[0.08] text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  title="開啟店內報到立牌 QR 與官方 LINE 綁定引導"
                >
                  <QrCode size={14} /> 報到 QR
                </button>

                <button
                  type="button"
                  onClick={() => setShowQuickSearch(true)}
                  className="h-8 px-3 rounded-full text-white/85 hover:text-[#e3b5a1] hover:bg-white/[0.08] text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  title="快速搜尋客戶與指令（⌘K / Ctrl+K）"
                >
                  <Search size={14} className="text-[#e3b5a1]" />
                  <span>搜尋</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 text-[10px] font-bold text-white/60 leading-none">
                    ⌘K
                  </kbd>
                </button>

                <button
                  type="button"
                  onClick={() => setShowDailyClosingModal(true)}
                  className="h-8 px-3 rounded-full text-white/85 hover:text-[#9aa486] hover:bg-white/[0.08] text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  title="打烊一鍵日結與收銀／扣堂／紀錄防漏核對"
                >
                  <ShieldCheck size={14} className="text-[#9aa486]" /> 日結核對
                </button>

                <span className="w-px h-4 bg-white/15 mx-1 shrink-0" />

                <SuiteNav
                  currentUser={currentUser}
                  currentApp="recovery"
                  targetPhone={showHistoryModal || editingAppt?.phone || ''}
                  selectedMonth={selectedMonth}
                  variant="ribbon"
                />
              </div>

              {/* Right — Mobile Primary Actions + Settings + NotificationBell */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowPOS(true)}
                  className="lg:hidden h-9 px-3 rounded-full bg-[#9aa486]/20 hover:bg-[#9aa486]/30 text-[#d8e3c4] border border-[#9aa486]/40 text-xs font-bold inline-flex items-center gap-1.5 transition-colors active:scale-95 whitespace-nowrap"
                >
                  <Wallet size={14} /> 收銀
                </button>

                <button
                  type="button"
                  onClick={() => setShowQuickSearch(true)}
                  className="lg:hidden w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white/90 hover:text-[#e3b5a1] flex items-center justify-center transition-colors active:scale-95"
                  title="快速搜尋"
                >
                  <Search size={16} />
                </button>

                {isBossOrAdmin && (
                  <button
                    type="button"
                    onClick={() => setAdminTab('settings')}
                    className={`w-9 h-9 rounded-full border flex items-center justify-center transition-all active:scale-95 ${
                      adminTab === 'settings'
                        ? 'bg-[#e3b5a1] text-[#192039] border-[#e3b5a1]'
                        : 'bg-white/10 hover:bg-white/20 text-white/85 hover:text-[#e3b5a1] border-white/20'
                    }`}
                    title="系統設定中心"
                  >
                    <Settings size={16} />
                  </button>
                )}

                <div className="pointer-events-auto shrink-0">
                  <NotificationBell
                    currentUser={currentUser}
                    isBossOrAdmin={isBossOrAdmin}
                    appointments={appointments}
                    customers={customers}
                    realtimeEvents={realtimeEvents}
                    onMarkAllRead={handleMarkAllRead}
                    onClearEvents={handleClearEvents}
                    pushEnabled={pushEnabled}
                    onTogglePush={handleTogglePush}
                    onToggleReminded={handleToggleReminded}
                  />
                </div>
              </div>
            </div>

            {/* Row 2: Mobile/Tablet Single-Line Scrollable Utility Ribbon */}
            <div className="flex lg:hidden items-center gap-1.5 overflow-x-auto no-scrollbar mt-2.5 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setShowQrModal(true)}
                className="h-8 px-3 rounded-full bg-white/10 hover:bg-white/20 border border-[#e3b5a1]/40 text-[#e3b5a1] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                title="開啟店內報到立牌 QR 與官方 LINE 綁定引導"
              >
                <QrCode size={13} /> 報到 QR
              </button>

              <button
                type="button"
                onClick={() => setShowDailyClosingModal(true)}
                className="h-8 px-3 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white/90 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                title="打烊一鍵日結與收銀／扣堂／紀錄防漏核對"
              >
                <ShieldCheck size={13} className="text-[#9aa486]" /> 日結核對
              </button>

              <span className="w-px h-4 bg-white/20 mx-0.5 shrink-0" />

              <SuiteNav
                currentUser={currentUser}
                currentApp="recovery"
                targetPhone={showHistoryModal || editingAppt?.phone || ''}
                selectedMonth={selectedMonth}
                variant="ribbon"
              />
            </div>
          </div>
        </div>
      )}

      {!currentUser && (
        <a
          href={studioConfig?.lineOaInviteUrl || 'https://line.me/R/ti/p/@391rliyb'}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="開啟官方 LINE 諮詢"
          title="官方 LINE 諮詢"
          className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-3 sm:right-6 z-40 w-11 h-11 sm:w-auto sm:h-auto sm:px-3.5 sm:py-3 bg-[#06C755]/95 hover:bg-[#06C755] text-white rounded-full ring-2 ring-white/85 shadow-[0_8px_20px_rgba(6,199,85,0.35)] hover:scale-105 transition-all flex items-center justify-center sm:gap-1.5 group"
        >
          <MessageCircle size={21} className="sm:w-6 sm:h-6 shrink-0" />
          <span className="hidden sm:inline-block max-w-0 overflow-hidden group-hover:max-w-[120px] transition-all duration-500 ease-in-out whitespace-nowrap font-bold text-[15px]">
            <span className="pl-1 pr-2">LINE 諮詢</span>
          </span>
        </a>
      )}



      {/* 歷史紀錄 & 備忘錄彈窗 (含調理階段切換) */}
      {showHistoryModal && (
        <Suspense fallback={LAZY_FALLBACK}>
          <HistoryMemoModal
            phone={showHistoryModal}
            onClose={() => setShowHistoryModal(null)}
            memoInput={memoInput}
            setMemoInput={setMemoInput}
            statusInput={statusInput}
            setStatusInput={setStatusInput}
            handleSaveMemo={handleSaveMemo}
            appointments={appointments}
            isBossOrAdmin={isBossOrAdmin}
            customer={customerByNormPhone[normalizeContact(showHistoryModal)] || null}
            onUnbindLine={handleUnbindCustomerLine}
          />
        </Suspense>
      )}

      {/* 測試個案演練模式提示條（僅啟用時顯示） */}
      {currentUser && enableTestClients && (
        <div className="max-w-7xl mx-auto w-full px-3.5 py-2 rounded-2xl bg-amber-50 border border-amber-300/80 text-amber-950 flex flex-wrap items-center justify-between gap-2 text-xs font-bold shadow-sm">
          <span className="inline-flex items-center gap-2 min-w-0">
            <FlaskConical size={15} className="text-amber-700 shrink-0" />
            <span className="truncate">
              測試個案模式已開啟・測試操作不會發送外部日曆／LINE 通知，亦不計入正式營收與帳務
            </span>
          </span>
          {isBossOrAdmin && (
            <button
              type="button"
              disabled={isManagingTestClients}
              onClick={() => handleToggleTestClients(false)}
              className="shrink-0 px-3 py-1 rounded-lg bg-[#0b1628] hover:bg-[#192039] text-[#e3b5a1] text-[11px] font-black transition-colors disabled:opacity-60"
            >
              {isManagingTestClients ? '處理中...' : '立即關閉'}
            </button>
          )}
        </div>
      )}

      {/* 主要頁面架構 */}
      <div className={`max-w-7xl mx-auto w-full flex-1 ${!currentUser ? 'space-y-4' : 'space-y-6'}`}>
        {!currentUser && (
          <header className="flex flex-col items-center justify-center text-center gap-3 pt-1 sm:pt-3">
            <div className="relative p-1.5 rounded-full border border-[#e3b5a1]/25 bg-white/[0.02]">
              <div className="relative aspect-square shrink-0 rounded-full p-[2.5px] bg-gradient-to-b from-[#e3b5a1]/80 to-[#9aa486]/60 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.6)] flex items-center justify-center w-20 h-20 sm:w-28 sm:h-28">
                <div className="w-full h-full aspect-square shrink-0 rounded-full overflow-hidden bg-[#0b1628] flex items-center justify-center">
                  <img
                    src="/logo.png"
                    alt="智理運動恢復"
                    width={160}
                    height={160}
                    className="w-full h-full object-contain"
                    onError={(e) => {
                      e.target.style.display = 'none';
                    }}
                  />
                </div>
              </div>
            </div>
            <div className="space-y-1 flex flex-col items-center">
              <h1 className="font-extrabold tracking-[0.26em] text-white text-2xl sm:text-3xl pl-[0.26em]">
                智理運動恢復
              </h1>
              <p className="tracking-[0.24em] font-extrabold text-[#e3b5a1] uppercase text-sm sm:text-base pl-[0.24em]">
                Smart Recovery
              </p>
              <div className="brand-hairline w-32 sm:w-44 my-1" />
              <p className="tracking-[0.3em] font-bold text-[#9aa486]/90 uppercase text-[10px] sm:text-[11px] pl-[0.3em]">
                Movement &amp; Recovery
              </p>
            </div>
          </header>
        )}

        {!currentUser ? (
          <PublicBookingView
            appMode={appMode}
            setAppMode={setAppMode}
            successData={successData}
            setSuccessData={setSuccessData}
            formData={formData}
            setFormData={setFormData}
            handleInputChange={handleInputChange}
            toggleBodyPart={toggleBodyPart}
            handleSubmit={handleSubmit}
            conflictError={conflictError}
            isSubmitting={isSubmitting}
            teamMembers={publicBookableTeam}
            teamLoaded={teamLoaded}
            activeAdvisors={activeAdvisors}
            schedules={schedules}
            appointments={realAppointments}
            next28Days={next28Days}
            clientSearchPhone={clientSearchPhone}
            setClientSearchPhone={setClientSearchPhone}
            clientAppts={clientAppts}
            setClientAppts={setClientAppts}
            hasSearched={hasSearched}
            setHasSearched={setHasSearched}
            isSearchingAppt={isSearchingAppt}
            handleSearchAppt={handleSearchAppt}
            studioConfig={studioConfig}
            customerByNormPhone={customerByNormPhone}
            clientVerifyName={clientVerifyName}
            setClientVerifyName={setClientVerifyName}
            rememberDevice={rememberDevice}
            setRememberDevice={setRememberDevice}
            hasSavedDeviceInfo={hasSavedDeviceInfo}
            handleClearDeviceMemory={handleClearDeviceMemory}
          />
        ) : (
          <div className="bg-[#e6e0d4] rounded-3xl shadow-[0_20px_50px_-15px_rgba(0,0,0,0.45)] border border-[#e3b5a1]/15 flex flex-col lg:flex-row min-h-[750px] overflow-hidden">
            {/* 左側名片波紋 Sidebar（< lg 轉為極簡帳號列，導覽改由底部毛玻璃 Dock 承接） */}
            <div className="w-full lg:w-64 brand-card-surface border-b lg:border-b-0 lg:border-r border-[#e3b5a1]/15 p-3.5 sm:p-4 lg:p-6 flex flex-col shrink-0 z-10 relative overflow-hidden">
              {/* 側欄底部 Logo 浮水印（僅桌機顯示） */}
              <img
                src="/logo.png"
                alt=""
                aria-hidden="true"
                className="hidden lg:block pointer-events-none select-none absolute -right-10 bottom-14 w-44 h-44 object-contain opacity-[0.06]"
              />

              <div className="relative z-10 flex items-center justify-between gap-3 lg:mb-7 lg:border-b lg:border-white/10 lg:pb-5">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="bg-[#e3b5a1] p-2 rounded-full shrink-0 shadow-sm">
                    <User size={18} className="text-[#0b1628]" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-white font-bold flex items-center gap-2 truncate tracking-tight text-sm sm:text-base">
                      <span className="truncate">{currentUser.name}</span>
                      {isFrontDeskStaff && (
                        <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#9aa486]/25 text-[#d7e2c5] border border-[#9aa486]/40">
                          櫃檯職員
                        </span>
                      )}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setShowPwdModal(true)}
                      className="mt-0.5 text-[11px] bg-white/[0.08] hover:bg-white/[0.16] px-2.5 py-0.5 rounded-md text-white/75 transition-colors flex items-center gap-1 font-normal border border-white/10"
                    >
                      <Key size={10} /> 修改密碼
                    </button>
                  </div>
                </div>

                {/* < lg 精簡操作列（匯出 + 登出） */}
                <div className="flex lg:hidden items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={exportToGoogleSheets}
                    className="bg-[#9aa486]/20 text-[#dce7c9] hover:bg-[#9aa486]/35 font-bold px-2.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-all border border-[#9aa486]/40"
                    title="匯出至 Google Sheets"
                  >
                    <Download size={14} /> <span className="hidden sm:inline">匯出</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="text-slate-300 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] px-2.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-colors border border-white/10"
                    title="登出系統"
                  >
                    <LogOut size={14} /> <span className="hidden sm:inline">登出</span>
                  </button>
                </div>
              </div>

              <div className="relative z-10 hidden lg:flex lg:flex-col gap-1 lg:flex-1">
                {isBossOrAdmin && (
                  <>
                    <div className="px-3 pt-0.5 pb-1 text-[10px] font-bold tracking-[0.2em] uppercase text-[#e3b5a1]/70">
                      執行長指揮艙
                    </div>
                    <button
                      type="button"
                      onClick={() => setAdminTab('cockpit')}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13.5px] font-bold flex items-center gap-2.5 transition-all duration-200 mb-2 ${
                        adminTab === 'cockpit'
                          ? 'bg-[#e3b5a1] text-[#0b1628] shadow-[0_6px_16px_-6px_rgba(227,181,161,0.55)]'
                          : 'text-[#e3b5a1] bg-[#e3b5a1]/[0.08] hover:bg-[#e3b5a1]/[0.16] border border-[#e3b5a1]/25'
                      }`}
                    >
                      <LayoutDashboard size={16} className="shrink-0" /> 執行長遠端總覽
                    </button>
                  </>
                )}

                <div className="px-3 pt-1 pb-1 text-[10px] font-bold tracking-[0.2em] uppercase text-white/35">
                  日常營運
                </div>
                <button
                  type="button"
                  onClick={() => setAdminTab('frontdesk')}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13.5px] font-bold flex items-center justify-between gap-2.5 transition-all duration-200 ${
                    adminTab === 'frontdesk'
                      ? 'bg-[#e3b5a1] text-[#0b1628] shadow-[0_6px_16px_-6px_rgba(227,181,161,0.55)]'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <UserCheck size={16} className="shrink-0" />
                    {canOperateAllStoreCheckin ? '全店報到／改期' : '我的報到／改期'}
                  </span>
                  {todayPendingCheckinCount > 0 && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                        adminTab === 'frontdesk'
                          ? 'bg-[#0b1628] text-[#e3b5a1]'
                          : 'bg-[#e3b5a1]/25 text-[#e3b5a1]'
                      }`}
                    >
                      {todayPendingCheckinCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab('appointments')}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13.5px] font-bold flex items-center gap-2.5 transition-all duration-200 ${
                    adminTab === 'appointments'
                      ? 'bg-[#e3b5a1] text-[#0b1628] shadow-[0_6px_16px_-6px_rgba(227,181,161,0.55)]'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  <Clipboard size={16} className="shrink-0" /> 預約戰情室
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab('calendar')}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13.5px] font-bold flex items-center gap-2.5 transition-all duration-200 ${
                    adminTab === 'calendar'
                      ? 'bg-[#e3b5a1] text-[#0b1628] shadow-[0_6px_16px_-6px_rgba(227,181,161,0.55)]'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  <Calendar size={16} className="shrink-0" /> 日曆檢視
                </button>
                {!isFrontDeskStaff && (
                  <button
                    type="button"
                    onClick={() => setAdminTab('schedule')}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13.5px] font-bold flex items-center gap-2.5 transition-all duration-200 ${
                      adminTab === 'schedule'
                        ? 'bg-[#e3b5a1] text-[#0b1628] shadow-[0_6px_16px_-6px_rgba(227,181,161,0.55)]'
                        : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    <Clock size={16} className="shrink-0" /> 排班系統
                  </button>
                )}

                <div className="px-3 pt-3 pb-1 text-[10px] font-bold tracking-[0.2em] uppercase text-white/35 border-t border-white/[0.07] mt-2">
                  客戶與個人
                </div>
                <button
                  type="button"
                  onClick={() => setAdminTab('crm')}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13.5px] font-bold flex items-center gap-2.5 transition-all duration-200 ${
                    adminTab === 'crm'
                      ? 'bg-[#e3b5a1] text-[#0b1628] shadow-[0_6px_16px_-6px_rgba(227,181,161,0.55)]'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  <Radar size={16} className="shrink-0" /> 留存雷達
                </button>
                {!isFrontDeskStaff && (
                  <button
                    type="button"
                    onClick={() => setAdminTab('my-performance')}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13.5px] font-bold flex items-center gap-2.5 transition-all duration-200 ${
                      adminTab === 'my-performance'
                        ? 'bg-[#e3b5a1] text-[#0b1628] shadow-[0_6px_16px_-6px_rgba(227,181,161,0.55)]'
                        : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    <Award size={16} className="shrink-0" /> 我的業績分潤
                  </button>
                )}

                {isBossOrAdmin && (
                  <>
                    <div className="px-3 pt-3 pb-1 text-[10px] font-bold tracking-[0.2em] uppercase text-[#e3b5a1]/60 border-t border-white/[0.07] mt-2">
                      執行長管理
                    </div>
                    <button
                      type="button"
                      onClick={() => setAdminTab('analytics')}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13.5px] font-bold flex items-center justify-between gap-2.5 transition-all duration-200 ${
                        adminTab === 'analytics'
                          ? 'bg-[#e3b5a1] text-[#0b1628] shadow-[0_6px_16px_-6px_rgba(227,181,161,0.55)]'
                          : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <BarChart size={16} className="shrink-0" /> 營業營收
                      </span>
                      {unresolvedFeedbackCount > 0 && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                            adminTab === 'analytics'
                              ? 'bg-[#0b1628] text-[#e3b5a1]'
                              : 'bg-rose-500 text-white'
                          }`}
                        >
                          {unresolvedFeedbackCount}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdminTab('team')}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13.5px] font-bold flex items-center gap-2.5 transition-all duration-200 ${
                        adminTab === 'team'
                          ? 'bg-[#e3b5a1] text-[#0b1628] shadow-[0_6px_16px_-6px_rgba(227,181,161,0.55)]'
                          : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      <UserPlus size={16} className="shrink-0" /> 團隊管理
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdminTab('prices')}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13.5px] font-bold flex items-center gap-2.5 transition-all duration-200 ${
                        adminTab === 'prices'
                          ? 'bg-[#e3b5a1] text-[#0b1628] shadow-[0_6px_16px_-6px_rgba(227,181,161,0.55)]'
                          : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      <Package size={16} className="shrink-0" /> 價目與套票
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdminTab('settings')}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13.5px] font-bold flex items-center gap-2.5 transition-all duration-200 ${
                        adminTab === 'settings'
                          ? 'bg-[#e3b5a1] text-[#0b1628] shadow-[0_6px_16px_-6px_rgba(227,181,161,0.55)]'
                          : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      <Settings size={16} className="shrink-0" /> 系統設定中心
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdminTab('blacklist')}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13.5px] font-bold flex items-center gap-2.5 transition-all duration-200 ${
                        adminTab === 'blacklist'
                          ? 'bg-rose-500 text-white shadow-sm'
                          : 'text-slate-300 hover:bg-white/[0.06] hover:text-rose-300'
                      }`}
                    >
                      <ShieldAlert size={16} className="shrink-0" /> 黑名單管理
                    </button>
                  </>
                )}

                <SuiteNav
                  currentUser={currentUser}
                  currentApp="recovery"
                  targetPhone={showHistoryModal || editingAppt?.phone || ''}
                  selectedMonth={selectedMonth}
                  variant="sidebar"
                />
              </div>

              <div className="relative z-10 hidden lg:block border-t border-white/10 pt-6 mt-6 space-y-3">
                <button
                  type="button"
                  onClick={handleToggleLoadAllHistory}
                  className={`w-full px-3 py-2 rounded-full text-[11px] font-bold border transition-all text-center ${
                    effectiveLoadAllHistory
                      ? 'bg-[#9aa486]/20 text-[#dce7c9] border-[#9aa486]/40 hover:bg-[#9aa486]/30'
                      : 'bg-[#e3b5a1]/15 text-[#e3b5a1] border-[#e3b5a1]/30 hover:bg-[#e3b5a1]/25'
                  }`}
                >
                  {effectiveLoadAllHistory ? '已載入全部歷史資料・切回近 6 個月' : '目前顯示近 6 個月資料・載入全部歷史'}
                </button>
                <button
                  type="button"
                  onClick={exportToGoogleSheets}
                  className="w-full bg-[#9aa486]/20 text-[#dce7c9] hover:bg-[#9aa486] hover:text-[#0b1628] font-bold py-3 rounded-xl text-[13px] flex items-center justify-center gap-2 transition-all border border-[#9aa486]/40"
                >
                  <Download size={16} /> 匯出至 Google Sheets
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full text-slate-400 hover:text-white text-[13px] flex items-center gap-2 justify-center py-2 transition-colors"
                >
                  <LogOut size={16} /> 登出系統
                </button>
                <div className="pt-1 flex justify-center">
                  <VersionBadgeButton
                    currentVersion={autoUpdate.currentVersion}
                    isChecking={autoUpdate.isChecking}
                    checkStatus={autoUpdate.checkStatus}
                    updateAvailable={autoUpdate.updateAvailable}
                    onCheckNow={autoUpdate.checkNow}
                    onUpdateNow={autoUpdate.applyUpdate}
                  />
                </div>
              </div>
            </div>

            {/* 右側主控台內容區 */}
            <div className="flex-1 min-w-0 bg-[#e6e0d4] relative overflow-y-auto min-h-[600px] lg:h-auto pb-24 lg:pb-0 custom-scrollbar">
              {/* 執行長海外遠端總覽 */}
              {adminTab === 'cockpit' && isBossOrAdmin && (
                <Suspense fallback={LAZY_FALLBACK}>
                  <ExecutiveCockpitView
                    currentUser={currentUser}
                    teamMembers={teamMembers}
                    activeAdvisors={activeAdvisors}
                    appointments={realAppointments}
                    schedules={schedules}
                    revenueRecords={realRevenueRecords}
                    customers={realCustomers}
                    waitlist={realWaitlist}
                    clientFeedbacks={realClientFeedbacks}
                    studioConfig={studioConfig}
                    selectedMonth={selectedMonth}
                    onNavigateTab={(tab) => setAdminTab(tab)}
                    onOpenPos={() => setShowPOS(true)}
                    onOpenDailyClosing={() => setShowDailyClosingModal(true)}
                    onOpenQrModal={() => setShowQrModal(true)}
                  />
                </Suspense>
              )}

              {/* 價目與套票方案設定 */}
              {adminTab === 'prices' && isBossOrAdmin && (
                <Suspense fallback={LAZY_FALLBACK}>
                  <PricesConfigView
                    priceList={priceList}
                    newProduct={newProduct}
                    setNewProduct={setNewProduct}
                    handleAddProduct={handleAddProduct}
                    handleDeleteProduct={handleDeleteProduct}
                    depositPlans={depositPlans}
                    editingPlanId={editingPlanId}
                    setEditingPlanId={setEditingPlanId}
                    editPlanForm={editPlanForm}
                    setEditPlanForm={setEditPlanForm}
                    handleStartEditPlan={handleStartEditPlan}
                    handleSaveEditPlan={handleSaveEditPlan}
                    handleDeletePlan={handleDeletePlan}
                    newPlan={newPlan}
                    setNewPlan={setNewPlan}
                    handleAddPlan={handleAddPlan}
                  />
                </Suspense>
              )}

              {/* 系統設定中心（僅執行長／admin／管理員可用） */}
              {adminTab === 'settings' && isBossOrAdmin && (
                <Suspense fallback={LAZY_FALLBACK}>
                  <SystemSettingsView
                    studioConfig={studioConfig}
                    studioConfigDraft={studioConfigDraft}
                    setStudioConfigDraft={setStudioConfigDraft}
                    studioConfigSaved={studioConfigSaved}
                    isSavingStudioConfig={isSavingStudioConfig}
                    handleSaveStudioConfig={handleSaveStudioConfig}
                    isRotatingStoreKey={isRotatingStoreKey}
                    handleRotateStoreKey={handleRotateStoreKey}
                    currentUser={currentUser}
                    currentDeviceId={currentDeviceId}
                    teamMembers={teamMembers}
                    handleRevokeKioskDevice={handleRevokeKioskDevice}
                    handleRevokeAllKioskDevices={handleRevokeAllKioskDevices}
                    handleRevokeStaffDevice={handleRevokeStaffDevice}
                    handleForceLogoutMember={handleForceLogoutMember}
                    handleForceLogoutAllOtherDevices={handleForceLogoutAllOtherDevices}
                    isManagingTestClients={isManagingTestClients}
                    handleToggleTestClients={handleToggleTestClients}
                    handleResetTestClients={handleResetTestClients}
                    handlePurgeTestClients={handlePurgeTestClients}
                    onNavigateTab={(tab) => setAdminTab(tab)}
                  />
                </Suspense>
              )}

              {/* 黑名單與團隊管理 */}
              {(adminTab === 'blacklist' || adminTab === 'team') && isBossOrAdmin && (
                <Suspense fallback={LAZY_FALLBACK}>
                  <TeamAndBlacklistView
                    mode={adminTab}
                    isBossOrAdmin={isBossOrAdmin}
                    currentUser={currentUser}
                    handleForceLogoutMember={handleForceLogoutMember}
                    blacklistedList={blacklistedList}
                    handleOpenHistoryModal={handleOpenHistoryModal}
                    handleRemoveBlacklist={handleRemoveBlacklist}
                    isAdminHidden={isAdminHidden}
                    handleToggleAdminVisibility={handleToggleAdminVisibility}
                    teamMembers={teamMembers}
                    isReorderingTeam={isReorderingTeam}
                    handleMoveAdvisorOrder={handleMoveAdvisorOrder}
                    handleUpdatePassword={handleUpdatePassword}
                    handleUpdateCommission={handleUpdateCommission}
                    handleUpdateCalendarId={handleUpdateCalendarId}
                    handleUpdateAdvisorProfile={handleUpdateAdvisorProfile}
                    handleDeleteAdvisor={handleDeleteAdvisor}
                    newAdvisor={newAdvisor}
                    setNewAdvisor={setNewAdvisor}
                    handleAddAdvisor={handleAddAdvisor}
                  />
                </Suspense>
              )}

              {/* 我的業績分潤 (全體顧問/管理員可見，僅顯示個人資料) */}
              {adminTab === 'my-performance' && currentUser && !isFrontDeskStaff && (
                <Suspense fallback={LAZY_FALLBACK}>
                  <MyPerformanceView
                    currentUser={currentUser}
                    selectedMonth={selectedMonth}
                    setSelectedMonth={setSelectedMonth}
                    availableMonths={availableMonths}
                    appointments={realAppointments}
                    revenueRecords={realRevenueRecords}
                    teamMembers={teamMembers}
                    payrollSnapshots={payrollSnapshots}
                    loadAllHistory={loadAllHistory}
                    onToggleLoadAllHistory={handleToggleLoadAllHistory}
                  />
                </Suspense>
              )}

              {/* 營業營收儀表板 */}
              {adminTab === 'analytics' && isBossOrAdmin && (
                <Suspense fallback={LAZY_FALLBACK}>
                  <AnalyticsView
                    currentUser={currentUser}
                    isBossOrAdmin={isBossOrAdmin}
                    selectedMonth={selectedMonth}
                    setSelectedMonth={setSelectedMonth}
                    availableMonths={availableMonths}
                    teamMembers={teamMembers}
                    selectedAnalyticsAdvisors={selectedAnalyticsAdvisors}
                    setSelectedAnalyticsAdvisors={setSelectedAnalyticsAdvisors}
                    analyticsData={analyticsData}
                    handleTogglePaid={handleTogglePaid}
                    monthlyRevenuesByCustomer={monthlyRevenuesByCustomer}
                    expandedRevCustomer={expandedRevCustomer}
                    setExpandedRevCustomer={setExpandedRevCustomer}
                    setEditingRevenue={setEditingRevenue}
                    handleDeleteRevenue={handleDeleteRevenue}
                    loadAllHistory={loadAllHistory}
                    onToggleLoadAllHistory={handleToggleLoadAllHistory}
                    clientFeedbacks={clientFeedbacks}
                    onUpdateFeedbackStatus={handleUpdateFeedbackStatus}
                  />
                </Suspense>
              )}

              {/* 報到／修改預約時間專區（依權限分級：一般顧問看自己、執行長／管理員／櫃檯看全店） */}
              {adminTab === 'frontdesk' && (
                <Suspense fallback={LAZY_FALLBACK}>
                  <FrontDeskCheckinView
                    currentUser={currentUser}
                    canOperateAllStore={canOperateAllStoreCheckin}
                    maskPhone={Boolean(studioConfig.maskClientPhoneForStaff && !isBossOrAdmin)}
                    appointments={appointments}
                    teamMembers={teamMembers}
                    customerByNormPhone={customerByNormPhone}
                    isUpdatingStatus={isUpdatingStatus}
                    handleUpdateApptStatus={handleUpdateApptStatus}
                    handleOpenEditModal={handleOpenEditModal}
                    handleOpenHistoryModal={handleOpenHistoryModal}
                    onOpenQrModal={() => setShowQrModal(true)}
                    onOpenNewBooking={handleOpenNewBooking}
                  />
                </Suspense>
              )}

              {/* 預約戰情室 (Appointments) */}
              {adminTab === 'appointments' && (
                <Suspense fallback={LAZY_FALLBACK}>
                  <AppointmentsWarRoomView
                    isBossOrAdmin={isBossOrAdmin}
                    canViewAllStore={canViewAllStoreAppointments}
                    maskPhone={Boolean(studioConfig.maskClientPhoneForStaff && !isBossOrAdmin)}
                    currentUser={currentUser}
                    adminViewAdvisor={adminViewAdvisor}
                    setAdminViewAdvisor={setAdminViewAdvisor}
                    teamMembers={teamMembers}
                    activeAdvisors={activeAdvisors}
                    apptFilter={apptFilter}
                    setApptFilter={setApptFilter}
                    appointments={appointments}
                    waitlist={waitlist}
                    schedules={schedules}
                    studioConfig={studioConfig}
                    customerByNormPhone={customerByNormPhone}
                    memoByNormPhone={memoByNormPhone}
                    displayAppointments={displayAppointments}
                    monthlyFilteredOrders={monthlyFilteredOrders}
                    selectedMonth={selectedMonth}
                    setSelectedMonth={setSelectedMonth}
                    availableMonths={availableMonths}
                    isProcessingPkg={isProcessingPkg}
                    isUpdatingStatus={isUpdatingStatus}
                    adviceMap={adviceMap}
                    generatePostSessionAdvice={generatePostSessionAdvice}
                    copyAdvice={copyAdvice}
                    handleToggleReminded={handleToggleReminded}
                    handleUnbindCustomerLine={handleUnbindCustomerLine}
                    handleResolveWaitlist={handleResolveWaitlist}
                    handleDeleteWaitlist={handleDeleteWaitlist}
                    handleMarkCareDone={handleMarkCareDone}
                    handleQuickCheckout={handleQuickCheckout}
                    handleDeductPackage={handleDeductPackage}
                    handleDeductFamilyPackage={(appt) => setFamilyDeductAppt(appt)}
                    handleOpenHistoryModal={handleOpenHistoryModal}
                    handleUpdateApptStatus={handleUpdateApptStatus}
                    handleOpenEditModal={handleOpenEditModal}
                    handleDelete={handleDelete}
                    handleOpenRebookModal={handleOpenRebookModal}
                    unresolvedFeedbackCount={unresolvedFeedbackCount}
                    onOpenFeedbackDashboard={() => setAdminTab('analytics')}
                  />
                </Suspense>
              )}

              {/* Google Calendar 樣式戰情室 */}
              {adminTab === 'calendar' && (
                <Suspense fallback={LAZY_FALLBACK}>
                  <CalendarView
                    calViewMode={calViewMode}
                    setCalViewMode={setCalViewMode}
                    calBaseDate={calBaseDate}
                    setCalBaseDate={setCalBaseDate}
                    calTargetAdvisor={calTargetAdvisor}
                    setCalTargetAdvisor={setCalTargetAdvisor}
                    isBossOrAdmin={isBossOrAdmin}
                    currentUser={currentUser}
                    teamMembers={teamMembers}
                    appointments={appointments}
                    schedules={schedules}
                    customerByNormPhone={customerByNormPhone}
                    currentTimeLine={currentTimeLine}
                    onEmptySlotClick={handleEmptySlotClick}
                    onAppointmentClick={handleOpenRebookModal}
                  />
                </Suspense>
              )}

              {/* 排班系統 */}
              {adminTab === 'schedule' && !isFrontDeskStaff && (
                <Suspense fallback={LAZY_FALLBACK}>
                  <ScheduleView
                    isBossOrAdmin={isBossOrAdmin}
                    teamMembers={teamMembers}
                    activeAdvisors={activeAdvisors}
                    handleToggleAdvisor={handleToggleAdvisor}
                    scheduleAdvisorId={scheduleAdvisorId}
                    setScheduleAdvisorId={handleScheduleAdvisorChange}
                    scheduleDate={scheduleDate}
                    setScheduleDate={handleScheduleDateChange}
                    selectedSlots={selectedSlots}
                    setSelectedSlots={setSelectedSlots}
                    handleSectionSelect={handleSectionSelect}
                    toggleAdminSlot={toggleAdminSlot}
                    rangeStartDate={rangeStartDate}
                    setRangeStartDate={setRangeStartDate}
                    rangeEndDate={rangeEndDate}
                    setRangeEndDate={setRangeEndDate}
                    handleBatchAddRange={handleBatchAddRange}
                    additionalDates={additionalDates}
                    setAdditionalDates={setAdditionalDates}
                    toggleExtraDate={toggleExtraDate}
                    handleSaveSchedule={handleSaveSchedule}
                    isSavingSchedule={isSavingSchedule}
                    handleCopyLastWeekSingleDay={handleCopyLastWeekSingleDay}
                    handleCopyLastWeekFullWeek={handleCopyLastWeekFullWeek}
                    advisorFutureSchedules={advisorFutureSchedules}
                    handleDeleteFullDay={handleDeleteFullDay}
                  />
                </Suspense>
              )}

              {/* CRM 留存與續約雷達 */}
              {adminTab === 'crm' && (
                <Suspense fallback={LAZY_FALLBACK}>
                  <RetentionRadarView
                    currentUser={currentUser}
                    isBossOrAdmin={isBossOrAdmin}
                    teamMembers={teamMembers}
                    appointments={appointments}
                    customers={customers}
                    customerMemos={customerMemos}
                    onOpenPos={handleOpenPosForCustomer}
                    onOpenRebook={handleOpenRebookModal}
                  />
                </Suspense>
              )}
            </div>
          </div>
        )}

        {!currentUser && (
          <div className="flex justify-center pb-8 pt-4 relative z-10">
            <a
              href="https://www.instagram.com/_smart.recovery?igsh=MWxocGJqanEwa2Rhaw=="
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-white/50 hover:text-white transition-all text-sm font-bold bg-white/5 px-6 py-3 rounded-full border border-white/10 hover:bg-white/10 shadow-sm"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect>
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>
                <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line>
              </svg>
              追蹤我們的 Instagram
            </a>
          </div>
        )}
        <BrandFooter>
          {!currentUser && (
            <div className="pt-2">
              <VersionBadgeButton
                currentVersion={autoUpdate.currentVersion}
                isChecking={autoUpdate.isChecking}
                checkStatus={autoUpdate.checkStatus}
                updateAvailable={autoUpdate.updateAvailable}
                onCheckNow={autoUpdate.checkNow}
                onUpdateNow={autoUpdate.applyUpdate}
              />
            </div>
          )}
        </BrandFooter>
      </div>

      {(showLoginModal || showPwdModal || editingRevenue || editingAppt || receiptCopyBanner) && (
        <Suspense fallback={null}>
          <AdminInlineModals
            currentUser={currentUser}
            canOperateAllStore={canOperateAllStoreCheckin}
            teamMembers={teamMembers}
            displayTeam={displayTeam}
            showLoginModal={showLoginModal}
            setShowLoginModal={setShowLoginModal}
            handleLogin={handleLogin}
            isManualLogin={isManualLogin}
            setIsManualLogin={setIsManualLogin}
            loginForm={loginForm}
            setLoginForm={setLoginForm}
            showPwdModal={showPwdModal}
            setShowPwdModal={setShowPwdModal}
            userNewPwd={userNewPwd}
            setUserNewPwd={setUserNewPwd}
            handleUpdatePassword={handleUpdatePassword}
            editingRevenue={editingRevenue}
            setEditingRevenue={setEditingRevenue}
            handleUpdateRevenue={handleUpdateRevenue}
            editingAppt={editingAppt}
            setEditingAppt={setEditingAppt}
            editFormData={editFormData}
            setEditFormData={setEditFormData}
            editAvailableSlots={editAvailableSlots}
            handleToggleEditSlot={handleToggleEditSlot}
            isSavingEditAppt={isSavingEditAppt}
            handleSaveEditAppt={handleSaveEditAppt}
            receiptCopyBanner={receiptCopyBanner}
            setReceiptCopyBanner={setReceiptCopyBanner}
            receiptCopied={receiptCopied}
            setReceiptCopied={setReceiptCopied}
          />
        </Suspense>
      )}

      {/* 到店報到 & LINE 綁定 QR 彈窗 */}
      {showQrModal && currentUser && (
        <Suspense fallback={LAZY_FALLBACK}>
          <CheckinQrModal
            studioConfig={studioConfig}
            isBossOrAdmin={isBossOrAdmin}
            onRotateStoreKey={handleRotateStoreKey}
            isRotatingKey={isRotatingStoreKey}
            onOpenDeviceSettings={() => {
              setShowQrModal(false);
              setAdminTab('settings');
            }}
            onClose={() => setShowQrModal(false)}
          />
        </Suspense>
      )}

      {/* 打烊一鍵日結與防漏核對彈窗 */}
      {familyDeductAppt && currentUser && (
        <Suspense fallback={null}>
          <FamilyPackageDeductModal
            key={familyDeductAppt.id}
            appt={familyDeductAppt}
            customers={customers}
            customerByNormPhone={customerByNormPhone}
            appointments={appointments}
            teamMembers={teamMembers}
            isProcessing={isProcessingPkg}
            onClose={() => setFamilyDeductAppt(null)}
            onSelectHolder={async (holder) => {
              const ok = await handleDeductFamilyPackage(familyDeductAppt, holder);
              if (ok) setFamilyDeductAppt(null);
            }}
          />
        </Suspense>
      )}

      {showDailyClosingModal && currentUser && (
        <Suspense fallback={LAZY_FALLBACK}>
          <DailyClosingModal
            appointments={realAppointments}
            revenueRecords={realRevenueRecords}
            schedules={schedules}
            currentUser={currentUser}
            onClose={() => setShowDailyClosingModal(false)}
          />
        </Suspense>
      )}

      {/* POS 收銀機彈窗 */}
      {showPOS && (
        <Suspense fallback={LAZY_FALLBACK}>
          <PosModal
            isOpen={showPOS}
            onClose={handleClosePos}
            priceList={priceList}
            depositPlans={depositPlans}
            cart={cart}
            setCart={setCart}
            customItem={customItem}
            setCustomItem={setCustomItem}
            posCustomer={posCustomer}
            setPosCustomer={setPosCustomer}
            customers={customers}
            todayAppointments={todayAppointments}
            posApptId={posApptId}
            onSelectTodayAppt={handleSelectTodayAppt}
            paymentMethod={paymentMethod}
            setPaymentMethod={setPaymentMethod}
            calcAdvisor={calcAdvisor}
            setCalcAdvisor={setCalcAdvisor}
            teamMembers={teamMembers}
            isDesignated={isDesignated}
            setIsDesignated={setIsDesignated}
            calcDiscount={calcDiscount}
            setCalcDiscount={setCalcDiscount}
            cartTotal={cartTotal}
            calcFinalAmount={calcFinalAmount}
            handleAddCartItem={handleAddCartItem}
            handleAddCustomItem={handleAddCustomItem}
            handleConfirmPayment={handleConfirmPayment}
            isSubmittingPos={isSubmittingPos}
          />
        </Suspense>
      )}

      {/* 內部代客預約彈窗 */}
      {showRebookModal && (
        <Suspense fallback={LAZY_FALLBACK}>
          <RebookModal
            isOpen={showRebookModal}
            onClose={() => {
              setShowRebookModal(false);
              setRebookSuccessInfo(null);
            }}
            rebookCustomer={rebookCustomer}
            setRebookCustomer={setRebookCustomer}
            rebookFormData={rebookFormData}
            setRebookFormData={setRebookFormData}
            rebookAvailableSlots={rebookAvailableSlots}
            teamMembers={teamMembers}
            customers={customers}
            customerByNormPhone={customerByNormPhone}
            appointments={appointments}
            isRebooking={isRebooking}
            onSubmit={handleSubmitRebook}
            rebookSuccessInfo={rebookSuccessInfo}
            onClearSuccess={() => {
              setRebookSuccessInfo(null);
              setRebookCustomer({
                name: '',
                phone: '',
                noPhone: false,
                guardianName: '',
                guardianPhone: '',
                birthday: ''
              });
              setRebookFormData((prev) => ({ ...prev, timeSlots: [], needs: '' }));
            }}
          />
        </Suspense>
      )}

      {/* 團隊全域快速搜尋指令列 (⌘K) */}
      {showQuickSearch && currentUser && (
        <Suspense fallback={null}>
          <QuickCommandModal
            open={showQuickSearch}
            onClose={() => setShowQuickSearch(false)}
            currentUser={currentUser}
            customers={customers}
            customerByNormPhone={customerByNormPhone}
            appointments={appointments}
            teamMembers={teamMembers}
            isBossOrAdmin={isBossOrAdmin}
            onSelectTab={(tab) => setAdminTab(tab)}
            onOpenPos={() => setShowPOS(true)}
            onOpenPosForCustomer={handleOpenPosForCustomer}
            onOpenHistoryModal={handleOpenHistoryModal}
            onOpenRebookModal={handleOpenRebookModal}
            onOpenQrModal={() => setShowQrModal(true)}
            onOpenDailyClosingModal={() => setShowDailyClosingModal(true)}
            onQuickCheckout={handleQuickCheckout}
            onDeductPackage={handleDeductPackage}
          />
        </Suspense>
      )}

      {/* 手機／直立平板毛玻璃底部導覽列 */}
      {currentUser && (
        <nav
          aria-label="行動底部導覽"
          className="fixed bottom-0 inset-x-0 z-40 lg:hidden brand-glass-dock px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-10px_30px_-10px_rgba(0,0,0,0.6)]"
        >
          <div className="flex justify-around items-center max-w-xl mx-auto">
            {(isBossOrAdmin
              ? [
                  { id: 'cockpit', label: '總覽', icon: LayoutDashboard },
                  { id: 'frontdesk', label: '報到', icon: UserCheck, badge: todayPendingCheckinCount },
                  { id: 'appointments', label: '預約', icon: Clipboard },
                  { id: 'schedule', label: '排班', icon: Clock }
                ]
              : !isFrontDeskStaff
                ? [
                    { id: 'frontdesk', label: '報到', icon: UserCheck, badge: todayPendingCheckinCount },
                    { id: 'appointments', label: '預約', icon: Clipboard },
                    { id: 'calendar', label: '日曆', icon: Calendar },
                    { id: 'schedule', label: '排班', icon: Clock }
                  ]
                : [
                    { id: 'frontdesk', label: '報到', icon: UserCheck, badge: todayPendingCheckinCount },
                    { id: 'appointments', label: '預約', icon: Clipboard },
                    { id: 'calendar', label: '日曆', icon: Calendar }
                  ]
            ).map((item) => {
              const Icon = item.icon;
              const active = adminTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setShowMobileMoreSheet(false);
                    setAdminTab(item.id);
                  }}
                  className={`relative flex-1 flex flex-col items-center justify-center py-1.5 gap-0.5 transition-colors ${
                    active ? 'text-[#e3b5a1]' : 'text-white/55 hover:text-white/85'
                  }`}
                >
                  {active && (
                    <span className="absolute -top-1.5 w-8 h-[2px] rounded-full bg-[#e3b5a1]" />
                  )}
                  <span className="relative">
                    <Icon size={19} />
                    {item.badge > 0 && (
                      <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#e3b5a1] text-[#0b1628] text-[9px] font-black flex items-center justify-center tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] font-bold leading-none mt-0.5">{item.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setShowMobileMoreSheet(true)}
              className={`relative flex-1 flex flex-col items-center justify-center py-1.5 gap-0.5 transition-colors ${
                showMobileMoreSheet ? 'text-[#e3b5a1]' : 'text-white/55 hover:text-white/85'
              }`}
            >
              <span className="relative">
                <MoreHorizontal size={19} />
                {isBossOrAdmin && unresolvedFeedbackCount > 0 && (
                  <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-rose-500" />
                )}
              </span>
              <span className="text-[10px] font-bold leading-none mt-0.5">更多</span>
            </button>
          </div>
        </nav>
      )}

      {/* 手機／直立平板「全部營運功能」底部滑出抽屜 */}
      {currentUser && showMobileMoreSheet && (
        <div
          className="fixed inset-0 z-[60] bg-[#070d18]/80 backdrop-blur-sm lg:hidden flex items-end"
          onClick={() => setShowMobileMoreSheet(false)}
        >
          <div
            className="w-full brand-card-surface animate-sheet-up rounded-t-3xl border-t border-[#e3b5a1]/30 p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] max-h-[82dvh] overflow-y-auto shadow-[0_-20px_50px_rgba(0,0,0,0.65)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mb-4" />
            <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-white/10">
              <div>
                <h3 className="text-base font-black text-white tracking-wide">全部營運功能</h3>
                <p className="text-[10px] font-bold tracking-[0.2em] text-[#e3b5a1]/80 uppercase mt-0.5">
                  Smart Recovery Suite
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMobileMoreSheet(false)}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white/85 flex items-center justify-center transition-colors"
                aria-label="關閉選單"
              >
                <X size={17} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                ...(isBossOrAdmin
                  ? [{ id: 'cockpit', label: '執行長遠端總覽', icon: LayoutDashboard }]
                  : []),
                {
                  id: 'frontdesk',
                  label: canOperateAllStoreCheckin ? '全店報到／改期' : '我的報到／改期',
                  icon: UserCheck,
                  badge: todayPendingCheckinCount
                },
                { id: 'appointments', label: '預約戰情室', icon: Clipboard },
                { id: 'calendar', label: '日曆檢視', icon: Calendar },
                ...(!isFrontDeskStaff
                  ? [{ id: 'schedule', label: '排班系統', icon: Clock }]
                  : []),
                { id: 'crm', label: '留存雷達', icon: Radar },
                ...(!isFrontDeskStaff
                  ? [{ id: 'my-performance', label: '我的業績分潤', icon: Award }]
                  : []),
                ...(isBossOrAdmin
                  ? [
                      {
                        id: 'analytics',
                        label: '營業營收',
                        icon: BarChart,
                        badge: unresolvedFeedbackCount,
                        badgeTone: 'rose'
                      },
                      { id: 'team', label: '團隊管理', icon: UserPlus },
                      { id: 'prices', label: '價目與套票', icon: Package },
                      { id: 'settings', label: '系統設定中心', icon: Settings },
                      { id: 'blacklist', label: '黑名單管理', icon: ShieldAlert, danger: true }
                    ]
                  : [])
              ].map((item) => {
                const Icon = item.icon;
                const active = adminTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setAdminTab(item.id);
                      setShowMobileMoreSheet(false);
                    }}
                    className={`px-3.5 py-3 rounded-2xl border text-left flex items-center justify-between gap-2 transition-all active:scale-[0.98] ${
                      active
                        ? item.danger
                          ? 'bg-rose-500 text-white border-rose-400'
                          : 'bg-[#e3b5a1] text-[#0b1628] border-[#e3b5a1]'
                        : item.danger
                          ? 'bg-rose-500/10 text-rose-300 border-rose-500/25 hover:bg-rose-500/20'
                          : 'bg-white/[0.06] text-white/90 border-white/10 hover:bg-white/[0.12]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon size={16} className="shrink-0" />
                      <span className="text-xs font-bold truncate">{item.label}</span>
                    </span>
                    {item.badge > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums shrink-0 ${
                          item.badgeTone === 'rose'
                            ? 'bg-rose-500 text-white'
                            : active
                              ? 'bg-[#0b1628] text-[#e3b5a1]'
                              : 'bg-[#e3b5a1]/25 text-[#e3b5a1]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <SuiteNav
              currentUser={currentUser}
              currentApp="recovery"
              targetPhone={showHistoryModal || editingAppt?.phone || ''}
              selectedMonth={selectedMonth}
              variant="sidebar"
            />

            <div className="mt-5 pt-4 border-t border-white/10 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  handleToggleLoadAllHistory();
                  setShowMobileMoreSheet(false);
                }}
                className={`w-full px-3 py-2.5 rounded-xl text-xs font-bold border transition-all text-center ${
                  effectiveLoadAllHistory
                    ? 'bg-[#9aa486]/20 text-[#dce7c9] border-[#9aa486]/40'
                    : 'bg-[#e3b5a1]/15 text-[#e3b5a1] border-[#e3b5a1]/30'
                }`}
              >
                {effectiveLoadAllHistory ? '已載入全部歷史資料・切回近 6 個月' : '目前顯示近 6 個月資料・載入全部歷史'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMobileMoreSheet(false);
                  exportToGoogleSheets();
                }}
                className="w-full bg-[#9aa486]/20 text-[#dce7c9] hover:bg-[#9aa486] hover:text-[#0b1628] font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 transition-all border border-[#9aa486]/40"
              >
                <Download size={15} /> 匯出至 Google Sheets
              </button>
              <div className="pt-1 flex justify-center">
                <VersionBadgeButton
                  currentVersion={autoUpdate.currentVersion}
                  isChecking={autoUpdate.isChecking}
                  checkStatus={autoUpdate.checkStatus}
                  updateAvailable={autoUpdate.updateAvailable}
                  onCheckNow={autoUpdate.checkNow}
                  onUpdateNow={autoUpdate.applyUpdate}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      <UiFeedbackHost />

      <PwaInstallPrompt hidden={!currentUser || autoUpdate.updateAvailable} />

      <UpdateBanner
        updateAvailable={autoUpdate.updateAvailable}
        latestVersion={autoUpdate.latestVersion}
        countdown={autoUpdate.countdown}
        isBusy={autoUpdate.isBusy}
        dismissed={autoUpdate.dismissed}
        isUpdating={autoUpdate.isUpdating}
        onUpdateNow={autoUpdate.applyUpdate}
        onDismiss={autoUpdate.dismiss}
      />
    </div>
  );
}
