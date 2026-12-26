import { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import {
  Calendar, User, Clock, MessageCircle, Clipboard, LogOut, Key, Settings,
  BarChart, Download, UserPlus, ShieldAlert, Package, Radar, Award, QrCode, ShieldCheck
} from 'lucide-react';

import {
  collection, addDoc, deleteDoc, doc, setDoc, onSnapshot, query,
  writeBatch, updateDoc, getDocs, getDoc, where, runTransaction, deleteField
} from 'firebase/firestore';
import { signInAnonymously, signOut } from 'firebase/auth';

import { db, auth } from './config/firebase';
import {
  SUITE_URLS, SESSION_STORAGE_KEY, SERVICE_TYPES, ALL_TIME_SLOTS,
  normalizeContact, getLocalDateStr, getLocalMonthStr, extractRecordDateStr,
  formatTimeSlots, copyToClipboard, sortTeamMembers
} from './utils/shared';
import { calculateTeamPayroll, buildPayrollSnapshotPayload } from './utils/payroll';
import { callGeminiAPI } from './utils/gemini';
import { sendWebhook } from './utils/webhook';
import { logAuditEvent } from './utils/audit';

import SuiteNav from './components/SuiteNav';
import PublicBookingView from './components/PublicBookingView';
import NotificationBell from './components/NotificationBell';
import { UpdateBanner, VersionBadgeButton } from './components/UpdateBanner';
import { useAutoUpdate } from './hooks/useAutoUpdate';

const CalendarView = lazy(() => import('./components/CalendarView'));
const ScheduleView = lazy(() => import('./components/ScheduleView'));
const AnalyticsView = lazy(() => import('./components/AnalyticsView'));
const MyPerformanceView = lazy(() => import('./components/MyPerformanceView'));
const RetentionRadarView = lazy(() => import('./components/RetentionRadarView'));
const PricesConfigView = lazy(() => import('./components/PricesConfigView'));
const TeamAndBlacklistView = lazy(() => import('./components/TeamAndBlacklistView'));
const AppointmentsWarRoomView = lazy(() => import('./components/AppointmentsWarRoomView'));
const AdminInlineModals = lazy(() => import('./components/AdminInlineModals'));
const PosModal = lazy(() => import('./components/PosModal'));
const HistoryMemoModal = lazy(() => import('./components/HistoryMemoModal'));
const RebookModal = lazy(() => import('./components/RebookModal'));
const CheckinQrModal = lazy(() => import('./components/CheckinQrModal'));
const DailyClosingModal = lazy(() => import('./components/DailyClosingModal'));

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

const buildLineReceiptMessage = ({ name, date, time, service, paymentSummary, remaining }) =>
  `【智理運動恢復｜服務與堂數確認】\nHi ${name}，感謝您今日來訪！\n📅 日期：${date} ${time}\n💆 項目：${service}\n💰 紀錄：${paymentSummary}\n🎫 套票剩餘：${remaining} 堂\n若有任何問題隨時 LINE 告訴我們，祝您身體輕鬆舒暢！`;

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
        href="https://lin.ee/SaYoB3y"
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
  'appointments', 'calendar', 'schedule', 'crm', 'my-performance', 'analytics', 'team', 'prices', 'blacklist'
]);
const ADMIN_ONLY_TABS = new Set(['analytics', 'team', 'prices', 'blacklist']);

export default function App() {
  // Core Firestore state
  const [appointments, setAppointments] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [customerMemos, setCustomerMemos] = useState({});
  const [teamMembers, setTeamMembers] = useState([]);
  const [teamLoaded, setTeamLoaded] = useState(false);
  const [customers, setCustomers] = useState([]);
  const [depositPlans, setDepositPlans] = useState([]);
  const [revenueRecords, setRevenueRecords] = useState([]);
  const [priceList, setPriceList] = useState({ services: [], addons: [] });
  const [studioConfig, setStudioConfig] = useState({
    lineOaBasicId: '',
    lineOaInviteUrl: 'https://lin.ee/SaYoB3y',
    inStoreCheckinKey: 'SR-INSTORE-2026',
    studioMapsUrl: '',
    googleReviewUrl: '',
    telegramBotToken: '',
    telegramChatId: '',
    discordWebhookUrl: '',
    internalLinePushEnabled: true
  });
  const [studioConfigDraft, setStudioConfigDraft] = useState({
    lineOaBasicId: '',
    lineOaInviteUrl: 'https://lin.ee/SaYoB3y',
    studioMapsUrl: '',
    googleReviewUrl: '',
    telegramBotToken: '',
    telegramChatId: '',
    discordWebhookUrl: '',
    internalLinePushEnabled: true
  });
  const [isSavingStudioConfig, setIsSavingStudioConfig] = useState(false);
  const [studioConfigSaved, setStudioConfigSaved] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showDailyClosingModal, setShowDailyClosingModal] = useState(false);
  const [waitlist, setWaitlist] = useState([]);
  const [isRotatingStoreKey, setIsRotatingStoreKey] = useState(false);
  const [payrollSnapshots, setPayrollSnapshots] = useState({});
  const [activeAdvisors, setActiveAdvisors] = useState([]);
  const [isAdminHidden, setIsAdminHidden] = useState(false);

  // Auth & navigation state
  const [currentUser, setCurrentUser] = useState(null);
  const isBossOrAdmin = currentUser?.role === 'admin' || currentUser?.id === 'ted';
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [isManualLogin, setIsManualLogin] = useState(false);
  const [loginForm, setLoginForm] = useState({ account: '', password: '' });
  const [showPwdModal, setShowPwdModal] = useState(false);
  const [userNewPwd, setUserNewPwd] = useState('');
  const [appMode, setAppMode] = useState('booking');
  const [adminTab, setAdminTab] = useState('appointments');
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
  const savedInfo = useMemo(getSavedCustomer, []);

  const [formData, setFormData] = useState({
    name: savedInfo.name || '',
    phone: savedInfo.phone || '',
    isFirstTime: '',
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

  const [clientSearchPhone, setClientSearchPhone] = useState('');
  const [clientAppts, setClientAppts] = useState([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [isSearchingAppt, setIsSearchingAppt] = useState(false);

  // Modals & action guards
  const [showRebookModal, setShowRebookModal] = useState(false);
  const [rebookCustomer, setRebookCustomer] = useState({ name: '', phone: '' });
  const [rebookFormData, setRebookFormData] = useState({ date: '', timeSlots: [], service: '', consultant: '' });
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
  const [scheduleDate, setScheduleDate] = useState('');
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

  useEffect(() => {
    if (selectedMonth && selectedMonth < sixMonthsAgoMonth && !loadAllHistory) {
      setLoadAllHistory(true);
    }
  }, [selectedMonth, sixMonthsAgoMonth, loadAllHistory]);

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
    isBusy: Boolean(showPOS || showRebookModal || editingAppt || editingRevenue || showHistoryModal),
  });

  // AI state
  const [aiInput, setAiInput] = useState('');
  const [aiRec, setAiRec] = useState('');
  const [loadingAi, setLoadingAi] = useState(false);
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
      alert('此瀏覽器不支援桌面推播通知。');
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
        alert('瀏覽器未授權推播通知，請至瀏覽器網站設定中允許通知權限。');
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
    let unsubTeam = () => {};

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
            setActiveAdvisors(docSnap.data().activeIds || []);
            setIsAdminHidden(docSnap.data().isAdminHidden || false);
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
              services: [{ name: '標準單堂', price: 1600 }, { name: '首次評估', price: 2000 }],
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
            const nextBasicId = typeof data.lineOaBasicId === 'string' ? data.lineOaBasicId : '';
            const nextInviteUrl = data.lineOaInviteUrl || 'https://lin.ee/SaYoB3y';
            const nextCheckinKey = data.inStoreCheckinKey || 'SR-INSTORE-2026';
            setStudioConfig({
              lineOaBasicId: nextBasicId,
              lineOaInviteUrl: nextInviteUrl,
              inStoreCheckinKey: nextCheckinKey
            });
            setStudioConfigDraft({
              lineOaBasicId: nextBasicId,
              lineOaInviteUrl: nextInviteUrl
            });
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

      unsubTeam = onSnapshot(
        collection(db, 'users'),
        (snapshot) => {
          const members = [];
          snapshot.forEach((docSnap) => {
            members.push({ id: docSnap.id, ...docSnap.data() });
          });
          setTeamMembers(sortTeamMembers(members));
          setTeamLoaded(true);
        },
        (err) => {
          console.error('users 監聽失敗：', err);
          setTeamLoaded(true);
        }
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
      unsubTeam();
    };
  }, []);

  // Default login account once teamMembers load
  useEffect(() => {
    if (teamMembers.length > 0 && !loginForm.account) {
      const visible = teamMembers.filter((m) => !(m.id === 'admin' && isAdminHidden));
      setLoginForm((prev) => ({ ...prev, account: visible[0]?.id || teamMembers[0].id }));
    }
  }, [teamMembers, isAdminHidden, loginForm.account]);

  // Keep analytics advisor filter synced with teamMembers
  useEffect(() => {
    setSelectedAnalyticsAdvisors(teamMembers.map((m) => m.id));
  }, [teamMembers]);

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
    setCalTargetAdvisor(adminCheck ? 'all' : user.id);

    try {
      localStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify({ id: user.id, name: user.name, role: user.role })
      );
    } catch {
      // ignore storage errors
    }

    if (options.month && /^\d{4}-\d{2}$/.test(options.month)) {
      setSelectedMonth(options.month);
    }
    if (options.tab && ALLOWED_TABS.has(options.tab)) {
      if (!ADMIN_ONLY_TABS.has(options.tab) || adminCheck) {
        setAdminTab(options.tab);
      }
    }
    if (options.phone) {
      const norm = normalizeContact(options.phone);
      if (norm) {
        setShowHistoryModal(norm);
      }
    }
  };

  // Deep-link (?autoLogin=...&tab=...&month=...&phone=...) & localStorage session restore
  useEffect(() => {
    if (!teamLoaded || deepLinkProcessedRef.current) return;
    deepLinkProcessedRef.current = true;

    const params = new URLSearchParams(window.location.search);
    const autoLoginId = params.get('autoLogin');
    const tabParam = params.get('tab');
    const monthParam = params.get('month');
    const phoneParam = params.get('phone');

    if (autoLoginId) {
      const matched = teamMembers.find((m) => m.id === autoLoginId);
      // Clean sensitive/one-off params from URL
      window.history.replaceState({}, '', window.location.pathname);
      if (matched) {
        establishStaffSession(matched, { tab: tabParam, month: monthParam, phone: phoneParam });
        return;
      }
    }

    // Restore saved staff session
    try {
      const savedRaw = localStorage.getItem(SESSION_STORAGE_KEY);
      if (savedRaw) {
        const saved = JSON.parse(savedRaw);
        const matched = teamMembers.find((m) => m.id === saved?.id);
        if (matched) {
          establishStaffSession(matched, { tab: tabParam, month: monthParam, phone: phoneParam });
        } else {
          localStorage.removeItem(SESSION_STORAGE_KEY);
        }
      }
    } catch {
      // ignore invalid storage
    }
  }, [teamLoaded, teamMembers]);

  // Appointments listener:
  // - When logged out: subscribe to upcoming appointments (date >= today) so public booking sees accurate booked slots!
  // - When logged in: subscribe to all appointments + memos + revenue + customers + payroll snapshots.
  useEffect(() => {
    apptSnapInitRef.current = false;
    prevApptsMapRef.current = new Map();
    custSnapInitRef.current = false;
    prevCustIntakeMapRef.current = new Map();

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

    const todayStr = getLocalDateStr();
    const apptQuery = currentUser
      ? (loadAllHistory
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
          const timeA = a.timeSlots?.[0]
            ? new Date(`${a.date}T${a.timeSlots[0].split('-')[0]}`)
            : new Date(`${a.date}T00:00`);
          const timeB = b.timeSlots?.[0]
            ? new Date(`${b.date}T${b.timeSlots[0].split('-')[0]}`)
            : new Date(`${b.date}T00:00`);
          return timeA.getTime() - timeB.getTime();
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

        setAppointments(appts);
      },
      (err) => console.error('appointments 監聽失敗：', err)
    );

    if (!currentUser) {
      return () => {
        unsubAppt();
      };
    }

    const unsubMemos = onSnapshot(
      query(collection(db, 'customerMemos')),
      (snapshot) => {
        const memos = {};
        snapshot.forEach((docSnap) => {
          memos[docSnap.id] = docSnap.data();
        });
        setCustomerMemos(memos);
      },
      (err) => console.error('customerMemos 監聽失敗：', err)
    );

    const revenueQuery = loadAllHistory
      ? query(collection(db, 'revenueRecords'))
      : query(collection(db, 'revenueRecords'), where('dateStr', '>=', sixMonthsAgoStr));

    const unsubRevenue = onSnapshot(
      revenueQuery,
      (snapshot) => {
        const records = [];
        snapshot.forEach((docSnap) => records.push({ id: docSnap.id, ...docSnap.data() }));
        setRevenueRecords(records);
      },
      (err) => console.error('revenueRecords 監聽失敗：', err)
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

        setCustomers(custList);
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
        setWaitlist(list);
      },
      (err) => console.error('waitlist 監聽失敗：', err)
    );

    return () => {
      unsubAppt();
      unsubMemos();
      unsubRevenue();
      unsubCustomers();
      unsubSnapshots();
      unsubWaitlist();
    };
  }, [currentUser, loadAllHistory, sixMonthsAgoStr]);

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

  const memoByNormPhone = useMemo(() => {
    const map = {};
    Object.entries(customerMemos).forEach(([key, data]) => {
      const norm = normalizeContact(key);
      if (norm) map[norm] = { ...data, _docId: key };
    });
    return map;
  }, [customerMemos]);

  // Sync HistoryMemoModal inputs whenever opened or memos load
  useEffect(() => {
    if (!showHistoryModal) return;
    const norm = normalizeContact(showHistoryModal);
    const memoData = memoByNormPhone[norm] || customerMemos[showHistoryModal] || {};
    setMemoInput(memoData.text || '');
    setStatusInput(memoData.status || 'active');
  }, [showHistoryModal, memoByNormPhone, customerMemos]);

  // Sync selectedSlots when schedule editor date/advisor changes
  useEffect(() => {
    if (scheduleAdvisorId && scheduleDate) {
      const existing = schedules.find((s) => s.advisorId === scheduleAdvisorId && s.date === scheduleDate);
      setSelectedSlots(existing ? existing.slots : []);
      setAdditionalDates([]);
    }
  }, [scheduleAdvisorId, scheduleDate, schedules]);

  // Derived data
  const displayTeam = useMemo(
    () => teamMembers.filter((m) => !(m.id === 'admin' && isAdminHidden)),
    [teamMembers, isAdminHidden]
  );

  const next28Days = useMemo(() => {
    const days = [];
    const today = new Date();
    for (let i = 1; i <= 28; i++) {
      const nextDay = new Date(today);
      nextDay.setDate(today.getDate() + i);
      days.push(getLocalDateStr(nextDay));
    }
    return days;
  }, []);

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

    return dailySchedule.slots.filter((slot) => !bookedSlots.includes(slot)).sort();
  }, [editFormData.date, editFormData.advisorId, schedules, appointments, editingAppt]);

  const clientAvailableSlots = useMemo(() => {
    if (!formData.date || !formData.advisorId) return [];
    if (formData.advisorId === 'any') {
      const allAvailable = new Set();
      activeAdvisors.forEach((advId) => {
        const dailySchedule = schedules.find((s) => s.advisorId === advId && s.date === formData.date);
        const bookedSlots = appointments
          .filter((a) => a.advisorId === advId && a.date === formData.date && a.status !== '已取消')
          .flatMap((a) => a.timeSlots || []);
        if (dailySchedule?.slots) {
          dailySchedule.slots.forEach((slot) => {
            if (!bookedSlots.includes(slot)) allAvailable.add(slot);
          });
        }
      });
      return Array.from(allAvailable).sort();
    }
    const dailySchedule = schedules.find(
      (s) => s.advisorId === formData.advisorId && s.date === formData.date
    );
    if (!dailySchedule?.slots) return [];
    const bookedSlots = appointments
      .filter((a) => a.advisorId === formData.advisorId && a.date === formData.date && a.status !== '已取消')
      .flatMap((a) => a.timeSlots || []);
    return dailySchedule.slots.filter((slot) => !bookedSlots.includes(slot)).sort();
  }, [formData.date, formData.advisorId, schedules, appointments, activeAdvisors]);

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
    return dailySchedule.slots.filter((slot) => !bookedSlots.includes(slot)).sort();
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
      appointments,
      revenueRecords,
      teamMembers,
      payrollSnapshots,
      month: selectedMonth,
      selectedAdvisorIds: selectedAnalyticsAdvisors
    });
  }, [
    appointments,
    revenueRecords,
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

  const displayAppointments = useMemo(() => {
    let rawList = appointments;
    if (isBossOrAdmin && adminViewAdvisor !== 'all') {
      rawList = appointments.filter((a) => a.advisorId === adminViewAdvisor);
    } else if (!isBossOrAdmin && currentUser) {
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
  }, [appointments, isBossOrAdmin, adminViewAdvisor, currentUser, apptFilter]);

  const monthlyFilteredOrders = useMemo(() => {
    return appointments.filter((appt) => {
      if (!appt.date || !appt.date.startsWith(selectedMonth)) return false;
      if (!isBossOrAdmin && currentUser) {
        return appt.advisorId === currentUser.id;
      }
      if (isBossOrAdmin && adminViewAdvisor !== 'all') {
        return appt.advisorId === adminViewAdvisor;
      }
      return true;
    });
  }, [appointments, selectedMonth, isBossOrAdmin, currentUser, adminViewAdvisor]);

  // ==============================================
  // Handlers
  // ==============================================

  const handleLogin = async (e) => {
    e.preventDefault();
    const targetAccount = String(loginForm.account || displayTeam[0]?.id || '').trim();
    const inputPwd = String(loginForm.password ?? '').trim();
    const user = teamMembers.find(
      (u) => String(u.id).trim() === targetAccount && String(u.pwd ?? '').trim() === inputPwd
    );
    if (user) {
      await establishStaffSession(user);
      setShowLoginModal(false);
      setLoginForm({ account: displayTeam[0]?.id || '', password: '' });
    } else {
      alert('密碼錯誤！請重新輸入。');
    }
  };

  const handleLogout = async () => {
    try {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
    try {
      if (auth.currentUser) {
        await signOut(auth);
      }
      await signInAnonymously(auth);
    } catch (err) {
      console.error('Firebase Auth 登出失敗：', err);
    }
    setCurrentUser(null);
    setAdminTab('appointments');
    setAdditionalDates([]);
    setRangeStartDate('');
    setRangeEndDate('');
    setShowHistoryModal(null);
    setShowPOS(false);
    setShowRebookModal(false);
    setEditingAppt(null);
    setEditingRevenue(null);
    setRealtimeEvents([]);
    setReceiptCopyBanner(null);
    setReceiptCopied(false);
  };

  const handleUpdatePassword = async (targetId, newPassword) => {
    if (!newPassword.trim()) return alert('密碼不能為空！');
    try {
      await setDoc(doc(db, 'users', targetId), { pwd: newPassword.trim() }, { merge: true });
      logAuditEvent(db, {
        actorId: currentUser?.id,
        actorName: currentUser?.name,
        action: 'update_password',
        target: targetId,
        detail: `更新帳號密碼 (${targetId})`
      });
      alert('✅ 密碼更新成功！');
      if (currentUser?.id === targetId) {
        setCurrentUser((prev) => ({ ...prev, pwd: newPassword.trim() }));
        setShowPwdModal(false);
        setUserNewPwd('');
      }
    } catch (err) {
      alert('密碼更新失敗：' + err.message);
    }
  };

  const handleUpdateCommission = async (targetId, newRate) => {
    const rate = Number(newRate);
    if (isNaN(rate) || rate < 0 || rate > 100) return alert('請輸入 0 ~ 100 之間的有效數字！');
    try {
      await setDoc(doc(db, 'users', targetId), { commissionRate: rate }, { merge: true });
      logAuditEvent(db, {
        actorId: currentUser?.id,
        actorName: currentUser?.name,
        action: 'update_commission',
        target: targetId,
        detail: `調整顧問 ${targetId} 基礎抽成率為 ${rate}%`
      });
      alert('✅ 抽成率更新成功！報表已自動重新計算薪資。');
    } catch (err) {
      alert('更新失敗：' + err.message);
    }
  };

  const getAdvisorCalendarId = (advisorId) =>
    teamMembers.find((m) => m.id === advisorId)?.calendarId || '';

  const handleUpdateCalendarId = async (targetId, newCalendarId) => {
    if (!isBossOrAdmin) return;
    const cleanedCalendarId = String(newCalendarId || '').trim();
    try {
      await setDoc(doc(db, 'users', targetId), { calendarId: cleanedCalendarId }, { merge: true });
      logAuditEvent(db, {
        actorId: currentUser?.id,
        actorName: currentUser?.name,
        action: 'update_calendar_id',
        target: targetId,
        detail: cleanedCalendarId
          ? `更新顧問 ${targetId} Google 日曆 ID 為 ${cleanedCalendarId}`
          : `清除顧問 ${targetId} Google 日曆 ID（改用工作室預設日曆）`
      });
      alert(
        cleanedCalendarId
          ? '✅ Google 日曆 ID 更新成功！後續預約將自動同步至該日曆。'
          : '✅ 已清除專屬日曆設定，後續預約將同步至工作室預設日曆。'
      );
    } catch (err) {
      alert('更新失敗：' + err.message);
    }
  };

  const handleTogglePaid = async (advisorId, advisorName, month, currentStats) => {
    const docId = `${advisorId}_${month}`;
    const existingSnap = payrollSnapshots[docId];
    const isLocked = Boolean(existingSnap && (existingSnap.isLocked !== false));

    if (isLocked) {
      const warnMsg = currentStats.isPaid
        ? '⚠️ 注意：財務大腦已標記此月份為「已發薪」！\n確定仍要解除薪資快照鎖定嗎？'
        : '確定要取消「已鎖定快照」狀態嗎？\n這將解除歷史快照鎖定，該月薪資將隨最新規則重新計算。';
      if (window.confirm(warnMsg)) {
        await deleteDoc(doc(db, 'payroll_snapshots', docId));
      }
    } else {
      if (
        window.confirm(
          '💰 鎖定快照後，系統將保存此月份的薪資結算數據（與財務大腦同步）。\n未來即使更改抽成率，此月份數字也不會變動。確定結算嗎？'
        )
      ) {
        const payload = buildPayrollSnapshotPayload(advisorId, advisorName, month, currentStats, {
          isLocked: true
        });
        await setDoc(doc(db, 'payroll_snapshots', docId), payload, { merge: true });
      }
    }
  };

  const handleUpdateRevenue = async (e) => {
    e.preventDefault();
    if (!editingRevenue) return;
    try {
      const dt = new Date(editingRevenue.date);
      const localDateStr = getLocalDateStr(dt);
      const isoDate = dt.toISOString();
      const finalAmt = Number(editingRevenue.finalAmount);

      await setDoc(
        doc(db, 'revenueRecords', editingRevenue.id),
        {
          finalAmount: finalAmt,
          amount: finalAmt,
          advisorId: editingRevenue.advisorId,
          date: isoDate,
          dateStr: localDateStr
        },
        { merge: true }
      );
      logAuditEvent(db, {
        actorId: currentUser?.id,
        actorName: currentUser?.name,
        action: 'update_revenue',
        target: editingRevenue.id,
        detail: `修改營收紀錄：客戶 ${editingRevenue.customerName || '未填'}、金額 $${finalAmt}、歸屬 ${editingRevenue.advisorId}、日期 ${localDateStr}`
      });
      setEditingRevenue(null);
      alert('✅ 營收紀錄修改成功！');
    } catch (err) {
      alert('修改失敗：' + err.message);
    }
  };

  const handleDeleteRevenue = async (id) => {
    if (window.confirm('⚠️ 確定要刪除這筆營收紀錄嗎？\n(刪除後將從本月報表中永久移除，無法復原)')) {
      try {
        const targetRec = revenueRecords.find((r) => r.id === id);
        await deleteDoc(doc(db, 'revenueRecords', id));
        logAuditEvent(db, {
          actorId: currentUser?.id,
          actorName: currentUser?.name,
          action: 'delete_revenue',
          target: id,
          detail: targetRec
            ? `刪除營收紀錄：客戶 ${targetRec.customerName || '未填'}、金額 $${Number(targetRec.finalAmount ?? targetRec.amount) || 0}、歸屬 ${targetRec.advisorId || '-'}`
            : `刪除營收紀錄 (${id})`
        });
        alert('🗑️ 已成功刪除！');
      } catch (err) {
        alert('刪除失敗：' + err.message);
      }
    }
  };

  const exportToGoogleSheets = async () => {
    if (revenueRecords.length === 0) return alert('目前沒有任何營收紀錄可匯出！');
    try {
      alert('正在傳送資料至 Google Sheets...');
      await sendWebhook({ action: 'export', data: revenueRecords });
      alert('✅ 匯出請求已送出，請至你的 Google Sheets 查看！');
    } catch {
      alert('匯出失敗，請檢查網路連線。');
    }
  };

  // Studio Flagship Notification, LINE OA & Links Config
  const handleSaveStudioConfig = async (e) => {
    e.preventDefault();
    const rawId = (studioConfigDraft.lineOaBasicId || '').trim();
    const formattedId = rawId ? (rawId.startsWith('@') ? rawId : `@${rawId}`) : '';
    const cleanInviteUrl = (studioConfigDraft.lineOaInviteUrl || '').trim() || 'https://lin.ee/SaYoB3y';
    const cleanMapsUrl = (studioConfigDraft.studioMapsUrl || '').trim();
    const cleanReviewUrl = (studioConfigDraft.googleReviewUrl || '').trim();
    const cleanTgToken = (studioConfigDraft.telegramBotToken || '').trim();
    const cleanTgChat = (studioConfigDraft.telegramChatId || '').trim();
    const cleanDiscord = (studioConfigDraft.discordWebhookUrl || '').trim();
    const nextInternalLine = studioConfigDraft.internalLinePushEnabled !== false;

    setIsSavingStudioConfig(true);
    try {
      await setDoc(
        doc(db, 'settings', 'studioConfig'),
        {
          lineOaBasicId: formattedId,
          lineOaInviteUrl: cleanInviteUrl,
          studioMapsUrl: cleanMapsUrl,
          googleReviewUrl: cleanReviewUrl,
          telegramBotToken: cleanTgToken,
          telegramChatId: cleanTgChat,
          discordWebhookUrl: cleanDiscord,
          internalLinePushEnabled: nextInternalLine
        },
        { merge: true }
      );
      setStudioConfigDraft((prev) => ({
        ...prev,
        lineOaBasicId: formattedId,
        lineOaInviteUrl: cleanInviteUrl,
        studioMapsUrl: cleanMapsUrl,
        googleReviewUrl: cleanReviewUrl,
        telegramBotToken: cleanTgToken,
        telegramChatId: cleanTgChat,
        discordWebhookUrl: cleanDiscord,
        internalLinePushEnabled: nextInternalLine
      }));
      setStudioConfigSaved(true);
      setTimeout(() => setStudioConfigSaved(false), 3500);
    } catch (err) {
      alert('儲存設定失敗：' + err.message);
    } finally {
      setIsSavingStudioConfig(false);
    }
  };

  const handleMarkCareDone = async (appt, updates) => {
    if (!appt?.id) return;
    try {
      await updateDoc(doc(db, 'appointments', appt.id), updates);
    } catch (err) {
      alert('更新關懷狀態失敗：' + err.message);
    }
  };

  const handleResolveWaitlist = async (item) => {
    if (!item?.id) return;
    try {
      await updateDoc(doc(db, 'waitlist', item.id), {
        status: 'resolved',
        resolvedAt: new Date().toISOString()
      });
    } catch (err) {
      alert('更新候補狀態失敗：' + err.message);
    }
  };

  const handleDeleteWaitlist = async (item) => {
    if (!item?.id) return;
    if (!window.confirm(`確定要刪除 ${item.name || ''} 的候補登記嗎？`)) return;
    try {
      await deleteDoc(doc(db, 'waitlist', item.id));
    } catch (err) {
      alert('刪除候補失敗：' + err.message);
    }
  };

  const handleRotateStoreKey = async () => {
    if (isRotatingStoreKey || !isBossOrAdmin) return;
    if (
      !window.confirm(
        '確定要更換店內報到金鑰嗎？\n更換後「舊立牌 QR Code」將立即失效，需改掃描新立牌。'
      )
    ) {
      return;
    }
    setIsRotatingStoreKey(true);
    try {
      const newKey =
        'SR-' +
        Math.random().toString(36).slice(2, 8).toUpperCase() +
        '-' +
        Date.now().toString(36).slice(-4).toUpperCase();
      await setDoc(
        doc(db, 'settings', 'studioConfig'),
        { inStoreCheckinKey: newKey },
        { merge: true }
      );
      try {
        if (localStorage.getItem('sr_kiosk_store_key')) {
          localStorage.setItem('sr_kiosk_store_key', newKey);
        }
      } catch {
        // ignore storage errors
      }
      alert(`✅ 已更換店內報到金鑰為 ${newKey}，舊立牌 QR 已失效！`);
    } catch (err) {
      alert('更換金鑰失敗：' + err.message);
    } finally {
      setIsRotatingStoreKey(false);
    }
  };

  const handleUnbindCustomerLine = async (rawPhone, customerName) => {
    if (!isBossOrAdmin) {
      alert('此操作僅限管理員／最高管理員／執行長使用！');
      return;
    }
    const normPhone = normalizeContact(rawPhone || '');
    if (!normPhone) return;
    if (
      !window.confirm(
        `確定要解除「${customerName || normPhone}」的官方 LINE 綁定嗎？\n解除後將停止每日 13:30 LINE 自動提醒，客戶日後可重新傳送「綁定 ${normPhone}」再次綁定。`
      )
    ) {
      return;
    }
    try {
      await updateDoc(doc(db, 'customers', normPhone), {
        lineUserId: deleteField(),
        lineBoundAt: deleteField()
      });
      await logAuditEvent(db, {
        actor: currentUser,
        action: 'unbind_line_oa',
        targetType: 'customer',
        targetId: normPhone,
        summary: `解除客戶 ${customerName || normPhone} (${normPhone}) 官方 LINE 綁定`
      });
      alert(`🔓 已解除 ${customerName || normPhone} 的官方 LINE 綁定！`);
    } catch (err) {
      alert('解除 LINE 綁定失敗：' + err.message);
    }
  };

  // Products & Deposit Plans
  const handleAddProduct = async (e) => {
    e.preventDefault();
    if (!newProduct.name || !newProduct.price) return;
    const updatedList = { ...priceList };
    updatedList[newProduct.type] = [
      ...(updatedList[newProduct.type] || []),
      {
        name: newProduct.name,
        price: Number(newProduct.price),
        commission: Number(newProduct.commission) || 0
      }
    ];
    try {
      await setDoc(doc(db, 'settings', 'priceList'), updatedList);
      setNewProduct({ type: newProduct.type, name: '', price: '', commission: '' });
      alert('✅ 商品新增成功！');
    } catch (err) {
      alert('新增失敗: ' + err.message);
    }
  };

  const handleDeleteProduct = async (type, index) => {
    if (!window.confirm('確定要刪除這個項目嗎？')) return;
    const updatedList = { ...priceList };
    updatedList[type] = (updatedList[type] || []).filter((_, i) => i !== index);
    try {
      await setDoc(doc(db, 'settings', 'priceList'), updatedList);
    } catch {
      alert('刪除失敗');
    }
  };

  const handleAddPlan = async (e) => {
    e.preventDefault();
    if (!newPlan.label || !newPlan.sessions || !newPlan.defaultPrice) {
      return alert('請完整填寫方案名稱、堂數與價格！');
    }
    try {
      await addDoc(collection(db, 'deposit_plans'), {
        label: newPlan.label,
        sessions: Number(newPlan.sessions),
        defaultPrice: Number(newPlan.defaultPrice)
      });
      setNewPlan({ label: '', sessions: '', defaultPrice: '' });
      alert('✅ 儲值方案新增成功！前台將會自動同步。');
    } catch (err) {
      alert('新增失敗: ' + err.message);
    }
  };

  const handleDeletePlan = async (id, label) => {
    if (!window.confirm(`確定要刪除「${label}」嗎？\n這將會從前台收銀選項中移除。`)) return;
    try {
      await deleteDoc(doc(db, 'deposit_plans', id));
    } catch {
      alert('刪除失敗');
    }
  };

  const handleStartEditPlan = (plan) => {
    setEditingPlanId(plan.id);
    setEditPlanForm({
      label: plan.label || '',
      sessions: String(plan.sessions ?? ''),
      defaultPrice: String(plan.defaultPrice ?? '')
    });
  };

  const handleSaveEditPlan = async (id) => {
    if (!editPlanForm.label || !editPlanForm.sessions || !editPlanForm.defaultPrice) {
      return alert('資料不能為空！');
    }
    try {
      await updateDoc(doc(db, 'deposit_plans', id), {
        label: editPlanForm.label,
        sessions: Number(editPlanForm.sessions),
        defaultPrice: Number(editPlanForm.defaultPrice)
      });
      setEditingPlanId(null);
      alert('✅ 方案修改成功！');
    } catch (err) {
      alert('修改失敗: ' + err.message);
    }
  };

  // POS handlers
  const handleAddCartItem = (name, price, qty, isBase = false, commission = 0, sessions = 0) => {
    setCart((prev) => {
      let newCart = [...prev];
      if (isBase) newCart = newCart.filter((item) => !item.isBase);
      const existingIdx = newCart.findIndex(
        (item) =>
          item.name === name &&
          item.price === Number(price) &&
          (item.sessions || 0) === Number(sessions)
      );
      if (existingIdx >= 0 && !isBase) {
        newCart[existingIdx] = {
          ...newCart[existingIdx],
          qty: newCart[existingIdx].qty + Number(qty)
        };
      } else {
        newCart.push({
          id: Date.now() + Math.random(),
          name,
          price: Number(price),
          qty: Number(qty),
          isBase,
          commission: Number(commission),
          sessions: Number(sessions) || 0
        });
      }
      return newCart;
    });
  };

  const handleAddCustomItem = () => {
    if (!customItem.name || !customItem.price || customItem.qty < 1) {
      return alert('請填寫完整的自訂商品名稱、單價與數量！');
    }
    handleAddCartItem(
      customItem.name,
      customItem.price,
      customItem.qty,
      false,
      0,
      Number(customItem.sessions) || 0
    );
    setCustomItem({ name: '', price: '', qty: 1, sessions: '' });
  };

  const todayAppointments = useMemo(() => {
    const todayStr = getLocalDateStr();
    return appointments
      .filter((a) => a.date === todayStr && a.status !== '已取消')
      .sort((a, b) =>
        (a.exactDisplayTime || a.timeSlots?.[0] || '').localeCompare(
          b.exactDisplayTime || b.timeSlots?.[0] || ''
        )
      );
  }, [appointments]);

  const handleClosePos = () => {
    setShowPOS(false);
    setPosApptId('');
    setPaymentMethod('現金');
  };

  const handleSelectTodayAppt = (apptId) => {
    setPosApptId(apptId);
    if (!apptId) return;
    const appt = todayAppointments.find((a) => a.id === apptId);
    if (!appt) return;
    setPosCustomer({
      name: appt.name || '',
      phone: normalizeContact(appt.phone || '')
    });
    if (appt.advisorId && appt.advisorId !== 'any') {
      setCalcAdvisor(appt.advisorId);
    }
  };

  const handleConfirmPayment = async () => {
    if (isSubmittingPos) return;
    if (cart.length === 0 || cartTotal <= 0) return alert('請先加入商品或服務項目！');
    if (!calcAdvisor) return alert('⚠️ 請先選擇「本次收款人」是誰，才能結帳喔！');

    const totalAddedSessions = cart.reduce(
      (sum, item) => sum + (Number(item.sessions) || 0) * (Number(item.qty) || 1),
      0
    );
    const hasNonDepositItem = cart.some((item) => (Number(item.sessions) || 0) === 0);
    const cleanPhone = normalizeContact(posCustomer.phone);
    const matchedCust = cleanPhone ? customerByNormPhone[cleanPhone] : null;
    const trimmedInputName = (posCustomer.name || '').trim();
    const resolvedName = trimmedInputName || (matchedCust?.name || '').trim();

    if (!cleanPhone || !resolvedName) {
      return alert('⚠️ 請先選擇今日預約個案，或填寫完整的「客戶手機號碼」與「客戶姓名」後才能結帳喔！');
    }

    const advisorName = teamMembers.find((m) => m.id === calcAdvisor)?.name || '未知';
    const finalCustName = resolvedName;
    const todayStr = getLocalDateStr();
    const nowDate = new Date();
    const nowIso = nowDate.toISOString();
    const nowTimeStr = nowDate.toLocaleTimeString('zh-TW', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });

    const nonDepositItems = cart.filter((item) => (Number(item.sessions) || 0) === 0);
    const summaryServiceName =
      (nonDepositItems.length > 0 ? nonDepositItems : cart)
        .map((i) => i.name)
        .join('、') || '現場結帳服務';
    const summaryItemsStr =
      cart
        .map((i) => (Number(i.qty) > 1 ? `${i.name} x${i.qty}` : i.name))
        .join('、') || 'POS 結帳';

    const linkedAppt =
      (posApptId ? appointments.find((a) => a.id === posApptId && a.status !== '已取消') : null) ||
      (cleanPhone
        ? appointments.find(
            (a) =>
              a.date === todayStr &&
              normalizeContact(a.phone) === cleanPhone &&
              a.status !== '已完成' &&
              a.status !== '已取消'
          ) ||
          appointments.find(
            (a) =>
              a.date === todayStr &&
              normalizeContact(a.phone) === cleanPhone &&
              a.status !== '已取消'
          )
        : null);

    const shouldCreateWalkInAppt =
      !linkedAppt && Boolean(cleanPhone) && (hasNonDepositItem || totalAddedSessions === 0);

    setIsSubmittingPos(true);
    try {
      let updatedRemaining = null;

      await runTransaction(db, async (transaction) => {
        const revRef = doc(collection(db, 'revenueRecords'));
        const walkInApptRef = shouldCreateWalkInAppt ? doc(collection(db, 'appointments')) : null;
        const resolvedApptId = linkedAppt?.id || walkInApptRef?.id || '';

        const newRecord = {
          date: nowIso,
          dateStr: todayStr,
          timestamp: nowIso,
          originalPrice: cartTotal,
          discount: Number(calcDiscount),
          finalAmount: calcFinalAmount,
          amount: calcFinalAmount,
          advisorId: calcAdvisor,
          advisorName,
          customerName: finalCustName,
          customerPhone: cleanPhone || '',
          paymentMethod,
          appointmentId: resolvedApptId,
          addedSessions: totalAddedSessions,
          isDeposit: totalAddedSessions > 0,
          items: cart,
          isDesignated,
          isPackageDeduction: false
        };

        if (cleanPhone) {
          const targetDocId = matchedCust?.id || cleanPhone;
          const custRef = doc(db, 'customers', targetDocId);
          const custSnap = await transaction.get(custRef);
          const custData = custSnap.exists() ? custSnap.data() : {};

          const currentTotal = Number(custData.totalSessions) || 0;
          const currentRemaining = Number(custData.remainingSessions) || 0;
          const curRemaining = currentRemaining + totalAddedSessions;
          updatedRemaining = curRemaining;

          const nextLogs = [...(Array.isArray(custData.packageLogs) ? custData.packageLogs : [])];

          if (totalAddedSessions > 0) {
            nextLogs.push({
              type: 'deposit_add',
              date: todayStr,
              time: nowTimeStr,
              targetName: finalCustName,
              holderName: finalCustName,
              holderPhone: cleanPhone,
              serviceType: `POS 儲值 +${totalAddedSessions} 堂`,
              advisorName,
              remainingAfter: curRemaining
            });
          }

          if (hasNonDepositItem || totalAddedSessions === 0) {
            nextLogs.push({
              type: 'service_checkout',
              date: todayStr,
              time: nowTimeStr,
              targetName: finalCustName,
              holderName: finalCustName,
              holderPhone: cleanPhone,
              serviceType: summaryItemsStr,
              amount: calcFinalAmount,
              paymentMethod,
              advisorName,
              remainingAfter: curRemaining
            });
          }

          const custUpdate = {
            name: finalCustName,
            phone: cleanPhone,
            packageLogs: nextLogs.slice(-30)
          };
          if (totalAddedSessions > 0) {
            custUpdate.totalSessions = currentTotal + totalAddedSessions;
            custUpdate.remainingSessions = curRemaining;
          }

          transaction.set(custRef, custUpdate, { merge: true });
        }

        transaction.set(revRef, newRecord);

        if (linkedAppt) {
          transaction.set(
            doc(db, 'appointments', linkedAppt.id),
            {
              status: '已完成',
              ...(linkedAppt.isRecordWritten ? {} : { isRecordWritten: false })
            },
            { merge: true }
          );
        } else if (walkInApptRef) {
          transaction.set(walkInApptRef, {
            name: finalCustName,
            phone: cleanPhone,
            advisorId: calcAdvisor,
            advisorName,
            date: todayStr,
            timeSlots: [],
            exactDisplayTime: nowTimeStr,
            serviceType: summaryServiceName,
            customerType: matchedCust ? '舊客保養' : '首次評估',
            status: '已完成',
            isRecordWritten: false,
            createdAt: nowIso
          });
        }
      });

      const receiptRemaining =
        updatedRemaining !== null
          ? updatedRemaining
          : Number(matchedCust?.remainingSessions) || 0;
      const receiptPaymentSummary =
        totalAddedSessions > 0
          ? `${paymentMethod} $${calcFinalAmount.toLocaleString()}（儲值 +${totalAddedSessions} 堂）`
          : `${paymentMethod} $${calcFinalAmount.toLocaleString()}`;
      const receiptDate = linkedAppt?.date || todayStr;
      const receiptTime = linkedAppt?.exactDisplayTime || linkedAppt?.gasTime || nowTimeStr;
      setReceiptCopied(false);
      setReceiptCopyBanner({
        text: buildLineReceiptMessage({
          name: finalCustName,
          date: receiptDate,
          time: receiptTime,
          service: summaryItemsStr,
          paymentSummary: receiptPaymentSummary,
          remaining: receiptRemaining
        }),
        summary: `${finalCustName}｜${receiptPaymentSummary}（套票剩餘 ${receiptRemaining} 堂）`
      });

      setCart([]);
      setCalcDiscount('10');
      setIsDesignated(false);
      setPosCustomer({ phone: '', name: '' });
      setPosApptId('');
      setPaymentMethod('現金');

      alert(
        totalAddedSessions > 0
          ? `✅ 收款與儲值成功！\n經手人：${advisorName}\n付款方式：${paymentMethod}\n入帳金額：$${calcFinalAmount} 元\n已為【${finalCustName}】增加 ${totalAddedSessions} 堂（目前剩餘 ${updatedRemaining} 堂）`
          : `✅ 收款成功！已自動存入雲端\n經手人：${advisorName}\n付款方式：${paymentMethod}\n入帳金額：$${calcFinalAmount} 元`
      );
      setShowPOS(false);
    } catch (err) {
      alert('結帳失敗，請檢查網路：' + err.message);
    } finally {
      setIsSubmittingPos(false);
    }
  };

  const handleQuickCheckout = (appt) => {
    const validAdvisor = teamMembers.find((m) => m.id === appt.advisorId);
    setCalcAdvisor(validAdvisor ? validAdvisor.id : '');
    setIsDesignated(
      !appt.wasAutoAssigned &&
        appt.advisorName !== '不指定顧問' &&
        appt.advisorName !== '未指定' &&
        appt.advisorName !== '顧問團隊'
    );

    let basePrice = 1600;
    if (appt.customerType === '首次評估') basePrice = 2000;
    if (appt.timeSlots && appt.timeSlots.length > 2) basePrice += 800 * (appt.timeSlots.length - 2);

    setPosApptId(appt.id || '');
    setPaymentMethod('現金');
    setPosCustomer({
      phone: normalizeContact(appt.phone || ''),
      name: appt.name || ''
    });
    setCart([
      {
        id: 'base',
        name: `${appt.serviceType || '基礎服務'} (${appt.name})`,
        price: basePrice,
        qty: 1,
        isBase: true,
        sessions: 0
      }
    ]);
    setCalcDiscount('10');
    setShowPOS(true);
  };

  const handleOpenPosForCustomer = ({ name = '', phone = '' } = {}) => {
    setPosApptId('');
    setPaymentMethod('現金');
    setPosCustomer({
      name: name || '',
      phone: normalizeContact(phone || '')
    });
    setCart([]);
    setCalcDiscount('10');
    setIsDesignated(false);
    if (!calcAdvisor && currentUser?.id) {
      setCalcAdvisor(currentUser.id);
    }
    setShowPOS(true);
  };

  // Atomic package deduction (self)
  const handleDeductPackage = async (appt, cust) => {
    if (isProcessingPkg) return;
    if (appt.packageDeducted) return alert('此預約已經扣抵過套票了！');
    if (
      !window.confirm(
        `確定要扣抵 ${cust.name} 的套票 1 堂嗎？\n(扣抵後剩餘 ${(cust.remainingSessions || 0) - 1} 堂)`
      )
    ) {
      return;
    }

    setIsProcessingPkg(true);
    try {
      let finalRemaining = Math.max(0, (Number(cust.remainingSessions) || 0) - 1);
      let receiptTimeStr = appt.exactDisplayTime || appt.gasTime || appt.time || '';

      await runTransaction(db, async (transaction) => {
        const custRef = doc(db, 'customers', cust.id);
        const apptRef = doc(db, 'appointments', appt.id);
        const revRef = doc(collection(db, 'revenueRecords'));

        const [custSnap, apptSnap] = await Promise.all([
          transaction.get(custRef),
          transaction.get(apptRef)
        ]);

        if (!custSnap.exists()) throw new Error('找不到該客戶檔案');
        const freshCust = custSnap.data();
        const freshAppt = apptSnap.exists() ? apptSnap.data() : {};

        if (freshAppt.packageDeducted) throw new Error('此預約已扣抵過套票，請勿重複操作');
        const currentRemaining = Number(freshCust.remainingSessions) || 0;
        if (currentRemaining <= 0) throw new Error('客戶套票餘額不足');

        const nextSessions = currentRemaining - 1;
        finalRemaining = nextSessions;
        const nowTimeStr = new Date().toLocaleTimeString('zh-TW', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        });
        const apptTimeStr = appt.exactDisplayTime || appt.gasTime || appt.time || nowTimeStr;
        receiptTimeStr = apptTimeStr;
        const nextLogs = [
          ...(Array.isArray(freshCust.packageLogs) ? freshCust.packageLogs : []),
          {
            type: 'self_deduct',
            date: appt.date || getLocalDateStr(),
            time: apptTimeStr,
            targetName: appt.name,
            holderName: freshCust.name || cust.name,
            holderPhone: freshCust.phone || cust.id,
            serviceType: appt.serviceType || '',
            advisorName: appt.advisorName || currentUser?.name || '',
            remainingAfter: nextSessions
          }
        ].slice(-20);

        transaction.update(custRef, {
          remainingSessions: nextSessions,
          packageLogs: nextLogs
        });

        transaction.set(
          apptRef,
          {
            status: '已完成',
            packageDeducted: true,
            deductedFromPhone: normalizeContact(freshCust.phone || cust.id),
            deductedFromDocId: cust.id,
            deductedFromName: freshCust.name || cust.name,
            packageRevenueId: revRef.id
          },
          { merge: true }
        );

        const nowIso = new Date().toISOString();
        transaction.set(revRef, {
          date: nowIso,
          dateStr: getLocalDateStr(),
          finalAmount: 0,
          amount: 0,
          advisorId: appt.advisorId,
          customerName: appt.name || freshCust.name || '',
          customerPhone: normalizeContact(appt.phone || ''),
          apptId: appt.id,
          items: [{ name: `[套票核銷] ${appt.serviceType}`, price: 0, qty: 1, isBase: true }],
          isDesignated: false,
          isPackageDeduction: true
        });
      });

      const receiptName = appt.name || cust.name || '貴賓';
      const receiptDate = appt.date || getLocalDateStr();
      const receiptService = appt.serviceType || '運動恢復服務';
      setReceiptCopied(false);
      setReceiptCopyBanner({
        text: buildLineReceiptMessage({
          name: receiptName,
          date: receiptDate,
          time: receiptTimeStr,
          service: receiptService,
          paymentSummary: '套票核銷 1 堂',
          remaining: finalRemaining
        }),
        summary: `${receiptName}｜套票核銷 1 堂（套票剩餘 ${finalRemaining} 堂）`
      });

      alert('✅ 套票核銷成功！預約已自動結案。');
    } catch (e) {
      alert('核銷失敗：' + e.message);
    } finally {
      setIsProcessingPkg(false);
    }
  };

  // Atomic package deduction (family)
  const handleDeductFamilyPackage = async (appt) => {
    if (isProcessingPkg) return;
    if (appt.packageDeducted) return alert('此預約已經扣抵過套票了！');

    const normApptPhone = normalizeContact(appt.phone || '');
    const targetCust = normApptPhone ? customerByNormPhone[normApptPhone] : null;
    const prelinkedHolderPhone = normalizeContact(targetCust?.sharedPackageHolderPhone || '');

    const familyPhone = window.prompt(
      prelinkedHolderPhone
        ? `已自動帶入授權共用主卡人（${targetCust?.sharedPackageHolderName || prelinkedHolderPhone}）手機號碼，按確定即可核銷（或改輸入其他家人號碼）：`
        : '請輸入「持有套票的家人」手機號碼 (10碼)：',
      prelinkedHolderPhone
    );
    if (!familyPhone || familyPhone.trim() === '') return;

    const searchPhone = normalizeContact(familyPhone);
    const mainCust = customerByNormPhone[searchPhone];

    if (!mainCust) {
      return alert(`❌ 找不到手機號碼為 ${searchPhone} 的客檔，請確認號碼是否正確！`);
    }
    if ((mainCust.remainingSessions || 0) <= 0) {
      return alert(`❌ 【${mainCust.name}】的套票已經沒有餘額了喔！`);
    }
    if (
      !window.confirm(
        `確定要扣抵【${mainCust.name}】的套票 1 堂，來支付本次服務嗎？\n(扣抵後剩餘 ${mainCust.remainingSessions - 1} 堂)`
      )
    ) {
      return;
    }

    setIsProcessingPkg(true);
    try {
      let finalRemaining = Math.max(0, (Number(mainCust.remainingSessions) || 0) - 1);
      let holderDisplayName = mainCust.name || '';
      let receiptTimeStr = appt.exactDisplayTime || appt.gasTime || appt.time || '';

      await runTransaction(db, async (transaction) => {
        const mainRef = doc(db, 'customers', mainCust.id);
        const apptRef = doc(db, 'appointments', appt.id);
        const revRef = doc(collection(db, 'revenueRecords'));
        const targetRef =
          targetCust && targetCust.id !== mainCust.id ? doc(db, 'customers', targetCust.id) : null;

        const reads = [transaction.get(mainRef), transaction.get(apptRef)];
        if (targetRef) reads.push(transaction.get(targetRef));
        const [mainSnap, apptSnap, targetSnap] = await Promise.all(reads);

        if (!mainSnap.exists()) throw new Error('找不到持票人客檔');
        const freshMain = mainSnap.data();
        const freshAppt = apptSnap.exists() ? apptSnap.data() : {};

        if (freshAppt.packageDeducted) throw new Error('此預約已扣抵過套票，請勿重複操作');
        const currentRemaining = Number(freshMain.remainingSessions) || 0;
        if (currentRemaining <= 0) throw new Error('持票人套票餘額不足');

        const nextSessions = currentRemaining - 1;
        finalRemaining = nextSessions;
        holderDisplayName = freshMain.name || mainCust.name || '';
        const nowTimeStr = new Date().toLocaleTimeString('zh-TW', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        });
        const apptTimeStr = appt.exactDisplayTime || appt.gasTime || appt.time || nowTimeStr;
        receiptTimeStr = apptTimeStr;
        const deductEntry = {
          type: 'family_deduct',
          date: appt.date || getLocalDateStr(),
          time: apptTimeStr,
          targetName: appt.name,
          holderName: holderDisplayName,
          holderPhone: normalizeContact(freshMain.phone || mainCust.id),
          serviceType: appt.serviceType || '',
          advisorName: appt.advisorName || currentUser?.name || '',
          remainingAfter: nextSessions
        };

        const nextHolderLogs = [
          ...(Array.isArray(freshMain.packageLogs) ? freshMain.packageLogs : []),
          deductEntry
        ].slice(-20);

        transaction.update(mainRef, {
          remainingSessions: nextSessions,
          packageLogs: nextHolderLogs
        });

        if (targetRef && targetSnap?.exists()) {
          const freshTarget = targetSnap.data();
          const nextTargetLogs = [
            ...(Array.isArray(freshTarget.packageLogs) ? freshTarget.packageLogs : []),
            deductEntry
          ].slice(-20);
          transaction.update(targetRef, { packageLogs: nextTargetLogs });
        }

        const updatedNeeds = appt.needs
          ? `${appt.needs}\n[系統註記：由親友 ${holderDisplayName} 扣抵套票]`
          : `[系統註記：由親友 ${holderDisplayName} 扣抵套票]`;

        transaction.set(
          apptRef,
          {
            status: '已完成',
            packageDeducted: true,
            deductedFromPhone: normalizeContact(freshMain.phone || mainCust.id),
            deductedFromDocId: mainCust.id,
            deductedFromName: holderDisplayName,
            packageRevenueId: revRef.id,
            needs: updatedNeeds
          },
          { merge: true }
        );

        const nowIso = new Date().toISOString();
        transaction.set(revRef, {
          date: nowIso,
          dateStr: getLocalDateStr(),
          finalAmount: 0,
          amount: 0,
          advisorId: appt.advisorId,
          customerName: appt.name || '',
          customerPhone: normApptPhone,
          apptId: appt.id,
          items: [
            {
              name: `[親友套票核銷] ${appt.serviceType} (由 ${holderDisplayName} 扣抵)`,
              price: 0,
              qty: 1,
              isBase: true
            }
          ],
          isDesignated: false,
          isPackageDeduction: true
        });
      });

      const receiptName = appt.name || holderDisplayName || '貴賓';
      const receiptDate = appt.date || getLocalDateStr();
      const receiptService = appt.serviceType || '運動恢復服務';
      const receiptPaymentSummary = `親友套票核銷 1 堂（由 ${holderDisplayName} 扣抵）`;
      setReceiptCopied(false);
      setReceiptCopyBanner({
        text: buildLineReceiptMessage({
          name: receiptName,
          date: receiptDate,
          time: receiptTimeStr,
          service: receiptService,
          paymentSummary: receiptPaymentSummary,
          remaining: finalRemaining
        }),
        summary: `${receiptName}｜親友套票核銷 1 堂（${holderDisplayName} 剩餘 ${finalRemaining} 堂）`
      });

      alert('✅ 親友套票核銷成功！預約已自動結案。');
    } catch (e) {
      alert('核銷失敗：' + e.message);
    } finally {
      setIsProcessingPkg(false);
    }
  };

  // Atomic status update + optional 1-session refund + cleanup linked $0 package revenue
  const handleUpdateApptStatus = async (appt, newStatus) => {
    if (isUpdatingStatus) return;
    let shouldRefund = false;
    let holderDocId = null;

    if (newStatus === '已取消' && appt.packageDeducted && (appt.deductedFromDocId || appt.deductedFromPhone)) {
      if (
        window.confirm(
          `這筆預約已扣抵套票 1 堂（扣自 ${appt.deductedFromName || appt.deductedFromPhone}），取消時是否要回沖 1 堂？`
        )
      ) {
        const normHolder = normalizeContact(appt.deductedFromPhone || '');
        const holder =
          (appt.deductedFromDocId && customers.find((c) => c.id === appt.deductedFromDocId)) ||
          customerByNormPhone[normHolder];
        if (holder) {
          shouldRefund = true;
          holderDocId = holder.id;
        }
      }
    }

    setIsUpdatingStatus(true);
    try {
      let refundedInTx = false;
      let refundedHolderLabel = appt.deductedFromName || appt.deductedFromPhone || holderDocId || '';

      await runTransaction(db, async (transaction) => {
        const apptRef = doc(db, 'appointments', appt.id);
        const apptSnap = await transaction.get(apptRef);
        const freshAppt = apptSnap.exists() ? apptSnap.data() : appt;

        if (shouldRefund && holderDocId && freshAppt.packageDeducted) {
          const holderRef = doc(db, 'customers', holderDocId);
          const holderSnap = await transaction.get(holderRef);
          if (holderSnap.exists()) {
            const freshHolder = holderSnap.data();
            refundedHolderLabel = freshHolder.name || refundedHolderLabel;
            const nextRemaining = (Number(freshHolder.remainingSessions) || 0) + 1;
            const nowTimeStr = new Date().toLocaleTimeString('zh-TW', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: false
            });
            const nextLogs = [
              ...(Array.isArray(freshHolder.packageLogs) ? freshHolder.packageLogs : []),
              {
                type: 'refund_deduct',
                date: getLocalDateStr(),
                time: nowTimeStr,
                targetName: appt.name,
                holderName: freshHolder.name || '',
                holderPhone: normalizeContact(freshHolder.phone || holderDocId),
                serviceType: '預約取消回沖',
                advisorName: currentUser?.name || '',
                remainingAfter: nextRemaining
              }
            ].slice(-20);

            transaction.update(holderRef, {
              remainingSessions: nextRemaining,
              packageLogs: nextLogs
            });
            refundedInTx = true;
          }

          // Clean up linked $0 package deduction revenue record if tracked
          if (freshAppt.packageRevenueId) {
            transaction.delete(doc(db, 'revenueRecords', freshAppt.packageRevenueId));
          }
        }

        transaction.set(
          apptRef,
          {
            status: newStatus,
            ...(newStatus === '已取消' ? { isRecordWritten: true } : {}),
            ...(shouldRefund ? { packageDeducted: false, packageRevenueId: null } : {})
          },
          { merge: true }
        );
      });

      if (refundedInTx) {
        logAuditEvent(db, {
          actorId: currentUser?.id,
          actorName: currentUser?.name,
          action: 'refund_package_session',
          target: appt.id,
          detail: `取消預約並回沖 1 堂套票：客戶 ${appt.name || '-'}、持票人 ${refundedHolderLabel}、預約日期 ${appt.date || '-'}`
        });
      }

      if (newStatus === '已取消') {
        sendWebhook({
          action: 'cancel',
          appointmentId: appt.id,
          advisorId: appt.advisorId || '',
          advisorName: appt.advisorName || '',
          calendarId: getAdvisorCalendarId(appt.advisorId),
          name: appt.name,
          date: appt.date,
          time: appt.gasTime || appt.exactDisplayTime,
          service: `[${appt.customerType || '預約'}] ${appt.serviceType} (指定：${appt.advisorName})`
        });
      }
    } catch (error) {
      alert('狀態更新失敗：' + error.message);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  // Rebook modal handlers
  const handleEmptySlotClick = (dateStr, timeSlot) => {
    setRebookCustomer({ name: '現場客', phone: '' });
    let targetAdv = calTargetAdvisor;
    if (targetAdv === 'all') {
      targetAdv = teamMembers.filter((m) => activeAdvisors.includes(m.id))[0]?.id || '';
    }
    setRebookFormData({
      date: dateStr,
      timeSlots: timeSlot ? [timeSlot] : [],
      service: SERVICE_TYPES[0],
      consultant: targetAdv || ''
    });
    setShowRebookModal(true);
  };

  const handleOpenRebookModal = (order) => {
    setRebookCustomer({ name: order.name, phone: order.phone || '' });
    setRebookFormData({
      date: '',
      timeSlots: [],
      service: order.serviceType || '',
      consultant: order.advisorId || ''
    });
    setShowRebookModal(true);
  };

  const handleSubmitRebook = async () => {
    if (isRebooking) return;
    const chosenSlots = Array.isArray(rebookFormData.timeSlots) ? [...rebookFormData.timeSlots].sort() : [];
    if (!rebookFormData.date || chosenSlots.length === 0 || !rebookFormData.service || !rebookFormData.consultant) {
      alert('請填寫完整預約資料並至少選擇一個時段！');
      return;
    }

    setIsRebooking(true);
    const cleanRebookPhone = normalizeContact(rebookCustomer.phone);
    const finalAdvisorName = teamMembers.find((m) => m.id === rebookFormData.consultant)?.name || '未指定';

    try {
      // Server-side double-booking check
      const q = query(
        collection(db, 'appointments'),
        where('advisorId', '==', rebookFormData.consultant),
        where('date', '==', rebookFormData.date)
      );
      const snap = await getDocs(q);
      const serverBooked = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        if (d.status !== '已取消') {
          serverBooked.push(...(d.timeSlots || []));
        }
      });

      if (chosenSlots.some((slot) => serverBooked.includes(slot))) {
        alert('⚠️ 所選時段已被預約，請重新選擇其他時段！');
        setRebookFormData((prev) => ({ ...prev, timeSlots: [] }));
        return;
      }

      const exactDisplayTime = formatTimeSlots(chosenSlots);
      const gasTime = `${chosenSlots[0].split('-')[0]}-${chosenSlots[chosenSlots.length - 1].split('-')[1]}`;

      const rebookDocRef = await addDoc(collection(db, 'appointments'), {
        name: rebookCustomer.name,
        phone: cleanRebookPhone,
        isFirstTime: 'no',
        advisorId: rebookFormData.consultant,
        advisorName: finalAdvisorName,
        customerType: '舊客保養',
        serviceType: rebookFormData.service,
        date: rebookFormData.date,
        timeSlots: chosenSlots,
        exactDisplayTime,
        gasTime,
        needs: '現場預約下次',
        status: 'confirmed',
        createdAt: new Date().toISOString()
      });

      sendWebhook({
        action: 'new',
        appointmentId: rebookDocRef.id,
        advisorId: rebookFormData.consultant,
        advisorName: finalAdvisorName,
        calendarId: getAdvisorCalendarId(rebookFormData.consultant),
        name: rebookCustomer.name,
        date: rebookFormData.date,
        time: gasTime,
        service: `[舊客保養] ${rebookFormData.service} (指定：${finalAdvisorName})`,
        phone: cleanRebookPhone || rebookCustomer.phone,
        needs: '現場直接預約下次'
      });

      alert('✅ 現場預約大成功！資料已同步至戰情室與 LINE。');
      setShowRebookModal(false);
    } catch (error) {
      alert('預約失敗，請稍後再試：' + error.message);
    } finally {
      setIsRebooking(false);
    }
  };

  // History & Memo modal
  const handleOpenHistoryModal = (phone) => {
    const norm = normalizeContact(phone);
    setShowHistoryModal(norm || phone);
  };

  const handleSaveMemo = async () => {
    if (!showHistoryModal) return;
    const norm = normalizeContact(showHistoryModal) || showHistoryModal;
    try {
      await setDoc(
        doc(db, 'customerMemos', norm),
        {
          text: memoInput,
          status: statusInput
        },
        { merge: true }
      );
      alert('✅ 客戶備忘錄與調理階段已成功儲存！ 下次預約時將會跳出提醒。');
    } catch (e) {
      alert('儲存失敗：' + e.message);
    }
  };

  const handleRemoveBlacklist = async (phone, currentMemo) => {
    if (window.confirm(`確定要將 ${phone} 移出黑名單嗎？\n(移除後他們即可正常預約)`)) {
      const newMemo = currentMemo.replace(/【黑名單】/g, '').trim();
      try {
        await setDoc(doc(db, 'customerMemos', phone), { text: newMemo }, { merge: true });
        alert('✅ 已成功解除黑名單狀態！');
      } catch (e) {
        alert('解除失敗：' + e.message);
      }
    }
  };

  // Public Booking Submit (with direct Firestore blacklist check + 'any' advisor auto-assignment)
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (
      !formData.name ||
      !formData.phone ||
      formData.timeSlots.length === 0 ||
      !formData.serviceType ||
      !formData.advisorId ||
      !formData.isFirstTime ||
      !formData.date
    ) {
      setConflictError('請完整填寫所有必填欄位，並選擇至少一個時段');
      return;
    }

    const cleanPhone = normalizeContact(formData.phone);
    const phoneRegex = /^09\d{8}$/;
    const lineIdRegex = /^[a-zA-Z0-9.\-_]{4,20}$/;
    if (!phoneRegex.test(cleanPhone) && !lineIdRegex.test(cleanPhone)) {
      setConflictError('⚠️ 聯絡資訊格式錯誤：請輸入 10 碼台灣手機號碼 (09開頭) 或有效的 LINE ID！');
      return;
    }

    const sortedSlots = [...formData.timeSlots].sort();
    if (formData.isFirstTime === 'yes') {
      if (sortedSlots.length < 2) {
        setConflictError('首次來店需進行詳細的身體評估，請至少選擇 2 個時段 (共 1 小時) 喔！');
        return;
      }
      let isContinuous = true;
      for (let i = 0; i < sortedSlots.length - 1; i++) {
        if (sortedSlots[i].split('-')[1] !== sortedSlots[i + 1].split('-')[0]) {
          isContinuous = false;
          break;
        }
      }
      if (!isContinuous) {
        setConflictError('⚠️ 首次預約的時段必須是「連續不斷開」的喔！請重新點選相連的時段。');
        return;
      }
    }

    setIsSubmitting(true);
    setConflictError('');

    try {
      // 1. Direct Firestore blacklist check (works even when logged out)
      let clientMemoText = memoByNormPhone[cleanPhone]?.text || '';
      if (!clientMemoText) {
        const memoSnap = await getDoc(doc(db, 'customerMemos', cleanPhone));
        if (memoSnap.exists()) {
          clientMemoText = memoSnap.data()?.text || '';
        } else if (formData.phone.trim() !== cleanPhone) {
          const rawSnap = await getDoc(doc(db, 'customerMemos', formData.phone.trim()));
          if (rawSnap.exists()) clientMemoText = rawSnap.data()?.text || '';
        }
      }
      if (clientMemoText.includes('【黑名單】')) {
        setConflictError('系統目前無法受理您的線上預約，請透過官方 LINE 聯繫專人為您服務。');
        setIsSubmitting(false);
        return;
      }

      // 2. Resolve advisor & server-side conflict verification
      let finalAdvisorId = formData.advisorId;
      let finalAdvisorName = '顧問團隊';
      let wasAutoAssigned = false;

      if (formData.advisorId === 'any') {
        // Fetch all appointments for that date to check real availability across active advisors
        const dateQuery = query(collection(db, 'appointments'), where('date', '==', formData.date));
        const dateSnap = await getDocs(dateQuery);
        const bookedByAdvisor = {};
        dateSnap.forEach((docSnap) => {
          const d = docSnap.data();
          if (d.status !== '已取消' && d.advisorId) {
            if (!bookedByAdvisor[d.advisorId]) bookedByAdvisor[d.advisorId] = new Set();
            (d.timeSlots || []).forEach((s) => bookedByAdvisor[d.advisorId].add(s));
          }
        });

        let assignedAdvisorId = null;
        for (const advId of activeAdvisors) {
          const sched = schedules.find((s) => s.advisorId === advId && s.date === formData.date);
          if (!sched?.slots) continue;
          const hasAllScheduled = sortedSlots.every((slot) => sched.slots.includes(slot));
          if (!hasAllScheduled) continue;
          const bookedSet = bookedByAdvisor[advId] || new Set();
          const hasConflict = sortedSlots.some((slot) => bookedSet.has(slot));
          if (!hasConflict) {
            assignedAdvisorId = advId;
            break;
          }
        }

        if (!assignedAdvisorId) {
          setConflictError('⚠️ 所選時段目前沒有單一顧問同時有空檔（可能剛被預約），請重新選擇時段或指定顧問！');
          setFormData((prev) => ({ ...prev, timeSlots: [] }));
          setIsSubmitting(false);
          return;
        }

        finalAdvisorId = assignedAdvisorId;
        const advisorObj = teamMembers.find((t) => t.id === assignedAdvisorId);
        finalAdvisorName = advisorObj ? advisorObj.name : assignedAdvisorId;
        wasAutoAssigned = true;
      } else {
        const advisorObj = teamMembers.find((t) => t.id === formData.advisorId);
        finalAdvisorName = advisorObj ? advisorObj.name : '顧問團隊';

        const q = query(
          collection(db, 'appointments'),
          where('advisorId', '==', finalAdvisorId),
          where('date', '==', formData.date)
        );
        const querySnapshot = await getDocs(q);
        const serverAppointments = [];
        querySnapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (data.status !== '已取消') {
            serverAppointments.push(...(data.timeSlots || []));
          }
        });

        const isDoubleBooked = sortedSlots.some((slot) => serverAppointments.includes(slot));
        if (isDoubleBooked) {
          setConflictError('⚠️ 哎呀！這個時段剛剛被別人預約走了，請重新選擇其他時段！');
          setFormData((prev) => ({ ...prev, timeSlots: [] }));
          setIsSubmitting(false);
          return;
        }
      }

      // 3. Save appointment
      const customerTypeStr = formData.isFirstTime === 'yes' ? '首次評估' : '舊客保養';
      const gasTime = `${sortedSlots[0].split('-')[0]}-${sortedSlots[sortedSlots.length - 1].split('-')[1]}`;
      const exactDisplayTime = formatTimeSlots(sortedSlots);
      const isFirstTimeBooking = formData.isFirstTime === 'yes' || customerTypeStr === '首次評估';
      const intakeUrl = isFirstTimeBooking
        ? `${SUITE_URLS.medical}/intake?name=${encodeURIComponent(formData.name)}&phone=${encodeURIComponent(cleanPhone)}`
        : '';

      const apptDocRef = await addDoc(collection(db, 'appointments'), {
        ...formData,
        phone: cleanPhone,
        advisorId: finalAdvisorId,
        advisorName: finalAdvisorName,
        wasAutoAssigned,
        customerType: customerTypeStr,
        timeSlots: sortedSlots,
        exactDisplayTime,
        gasTime,
        status: 'confirmed',
        createdAt: new Date().toISOString()
      });

      sendWebhook({
        action: 'new',
        appointmentId: apptDocRef.id,
        advisorId: finalAdvisorId,
        advisorName: finalAdvisorName,
        calendarId: getAdvisorCalendarId(finalAdvisorId),
        name: formData.name,
        date: formData.date,
        time: gasTime,
        service: `[${customerTypeStr}] ${formData.serviceType} (${wasAutoAssigned ? '系統指派' : '指定'}：${finalAdvisorName})`,
        phone: cleanPhone || '未提供',
        needs: formData.needs || '無',
        ...(intakeUrl ? { intakeUrl } : {})
      });

      try {
        localStorage.setItem('smartRecoveryCustomer', JSON.stringify({ name: formData.name, phone: cleanPhone }));
      } catch {
        // ignore
      }

      setSuccessData({
        name: formData.name,
        phone: cleanPhone,
        isFirstTime: formData.isFirstTime,
        customerType: customerTypeStr,
        date: formData.date,
        time: exactDisplayTime,
        service: formData.serviceType,
        advisor: finalAdvisorName,
        wasAutoAssigned,
        intakeUrl
      });
      setFormData((prev) => ({
        ...prev,
        advisorId: '',
        isFirstTime: '',
        date: '',
        timeSlots: [],
        serviceType: '',
        needs: '',
        bodyParts: [],
        painLevel: 5
      }));
    } catch (error) {
      console.error('預約送出失敗：', error);
      setConflictError('系統連線錯誤，請稍後再試。');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Public Appointment Search (queries Firestore directly so it works even when logged out)
  const handleSearchAppt = async (e) => {
    e.preventDefault();
    const rawInput = clientSearchPhone.trim();
    const normPhone = normalizeContact(rawInput);
    if (!normPhone) return;

    setIsSearchingAppt(true);
    try {
      const resultsMap = new Map();
      const q1 = query(collection(db, 'appointments'), where('phone', '==', normPhone));
      const snap1 = await getDocs(q1);
      snap1.forEach((docSnap) => {
        const d = docSnap.data();
        resultsMap.set(docSnap.id, {
          id: docSnap.id,
          ...d,
          timeSlots: d.timeSlots || (d.timeSlot ? [d.timeSlot] : [])
        });
      });

      if (rawInput !== normPhone) {
        const q2 = query(collection(db, 'appointments'), where('phone', '==', rawInput));
        const snap2 = await getDocs(q2);
        snap2.forEach((docSnap) => {
          const d = docSnap.data();
          resultsMap.set(docSnap.id, {
            id: docSnap.id,
            ...d,
            timeSlots: d.timeSlots || (d.timeSlot ? [d.timeSlot] : [])
          });
        });
      }

      const found = Array.from(resultsMap.values()).sort(
        (a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()
      );
      setClientAppts(found);
      setHasSearched(true);
    } catch (err) {
      console.error('查詢預約失敗：', err);
      alert('查詢失敗，請稍後再試。');
    } finally {
      setIsSearchingAppt(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => {
      const newData = { ...prev, [name]: value };
      if (name === 'date' || name === 'advisorId' || name === 'isFirstTime') newData.timeSlots = [];
      return newData;
    });
    setConflictError('');
    setSuccessData(null);
  };

  const handleToggleClientSlot = (slot) => {
    setFormData((prev) => ({
      ...prev,
      timeSlots: prev.timeSlots.includes(slot)
        ? prev.timeSlots.filter((s) => s !== slot)
        : [...prev.timeSlots, slot]
    }));
    setConflictError('');
    setSuccessData(null);
  };

  const toggleBodyPart = (part) =>
    setFormData((prev) => ({
      ...prev,
      bodyParts: prev.bodyParts.includes(part)
        ? prev.bodyParts.filter((p) => p !== part)
        : [...prev.bodyParts, part]
    }));

  const handleDelete = async (appt) => {
    if (window.confirm(`確定要取消 ${appt.name} (${appt.date} ${appt.exactDisplayTime}) 的預約嗎？`)) {
      await deleteDoc(doc(db, 'appointments', appt.id));
      sendWebhook({
        action: 'delete',
        appointmentId: appt.id,
        advisorId: appt.advisorId || '',
        advisorName: appt.advisorName || '',
        calendarId: getAdvisorCalendarId(appt.advisorId),
        name: appt.name,
        date: appt.date,
        time: appt.gasTime || appt.exactDisplayTime || ''
      });
    }
  };

  // Edit Appointment (reschedule)
  const handleOpenEditModal = (appt) => {
    setEditingAppt(appt);
    setEditFormData({
      date: appt.date,
      timeSlots: appt.timeSlots || [],
      advisorId: appt.advisorId
    });
  };

  const handleToggleEditSlot = (slot) => {
    setEditFormData((prev) => ({
      ...prev,
      timeSlots: prev.timeSlots.includes(slot)
        ? prev.timeSlots.filter((s) => s !== slot)
        : [...prev.timeSlots, slot]
    }));
  };

  const handleSaveEditAppt = async () => {
    if (isSavingEditAppt) return;
    if (editFormData.timeSlots.length === 0) return alert('請至少選擇一個時段！');

    const sortedSlots = [...editFormData.timeSlots].sort();
    const exactDisplayTime = formatTimeSlots(sortedSlots);
    const gasTime = `${sortedSlots[0].split('-')[0]}-${sortedSlots[sortedSlots.length - 1].split('-')[1]}`;
    const finalAdvisorName = teamMembers.find((m) => m.id === editFormData.advisorId)?.name || '未知';
    const oldDateStr = `${editingAppt.date} ${editingAppt.exactDisplayTime}`;
    const newDateStr = `${editFormData.date} ${exactDisplayTime}`;

    let updatedNeeds = editingAppt.needs || '';
    if (oldDateStr !== newDateStr || editingAppt.advisorId !== editFormData.advisorId) {
      updatedNeeds += `\n⚠️ [系統紀錄: 由 ${oldDateStr} 改期至 ${newDateStr}]`;
    }

    setIsSavingEditAppt(true);
    try {
      await setDoc(
        doc(db, 'appointments', editingAppt.id),
        {
          date: editFormData.date,
          timeSlots: sortedSlots,
          exactDisplayTime,
          gasTime,
          advisorId: editFormData.advisorId,
          advisorName: finalAdvisorName,
          needs: updatedNeeds.trim()
        },
        { merge: true }
      );
      sendWebhook({
        action: 'reschedule',
        appointmentId: editingAppt.id,
        name: editingAppt.name,
        phone: editingAppt.phone || '',
        oldDate: editingAppt.date,
        oldTime: editingAppt.gasTime || editingAppt.exactDisplayTime || '',
        oldAdvisorId: editingAppt.advisorId || '',
        oldCalendarId: getAdvisorCalendarId(editingAppt.advisorId),
        date: editFormData.date,
        time: gasTime,
        advisorId: editFormData.advisorId,
        advisorName: finalAdvisorName,
        calendarId: getAdvisorCalendarId(editFormData.advisorId),
        service: `[${editingAppt.customerType || '預約'}] ${editingAppt.serviceType || '一般服務'} (指定：${finalAdvisorName})`,
        needs: editingAppt.needs || ''
      });
      alert(`✅ 改期成功！\n已更新為：${newDateStr}`);
      setEditingAppt(null);
    } catch (error) {
      alert('改期失敗：' + error.message);
    } finally {
      setIsSavingEditAppt(false);
    }
  };

  // Team management
  const [isReorderingTeam, setIsReorderingTeam] = useState(false);

  const handleMoveAdvisorOrder = async (index, direction) => {
    if (!isBossOrAdmin || isReorderingTeam) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= teamMembers.length) return;

    const reordered = [...teamMembers];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    setIsReorderingTeam(true);
    try {
      const batch = writeBatch(db);
      reordered.forEach((member, idx) => {
        batch.set(doc(db, 'users', member.id), { sortOrder: idx }, { merge: true });
      });
      await batch.commit();
      logAuditEvent(db, {
        actorId: currentUser?.id,
        actorName: currentUser?.name,
        action: 'reorder_advisors',
        target: moved.id,
        detail: `調整顧問排序：${moved.name || moved.id}（位置 ${index + 1} → ${targetIndex + 1}）`
      });
    } catch (err) {
      alert('調整順序失敗：' + err.message);
    } finally {
      setIsReorderingTeam(false);
    }
  };

  const handleAddAdvisor = async (e) => {
    e.preventDefault();
    if (teamMembers.find((m) => m.id === newAdvisor.id)) {
      return alert('帳號ID已存在，請使用另一個英文帳號！');
    }
    try {
      const advisorData = {
        ...newAdvisor,
        commissionRate: Number(newAdvisor.commissionRate) || 50,
        calendarId: (newAdvisor.calendarId || '').trim(),
        sortOrder: teamMembers.length
      };
      await setDoc(doc(db, 'users', newAdvisor.id), advisorData);

      const updatedActive = Array.from(new Set([...activeAdvisors, newAdvisor.id]));
      await setDoc(doc(db, 'settings', 'teamConfig'), { activeIds: updatedActive }, { merge: true });
      setNewAdvisor({ id: '', name: '', pwd: '', role: 'advisor', commissionRate: 50, calendarId: '' });
      alert('✅ 新增團隊成員成功！');
    } catch (err) {
      alert('新增失敗：' + err.message);
    }
  };

  const handleDeleteAdvisor = async (id, name) => {
    if (id === 'ted' || id === 'admin') return alert('⚠️ 無法刪除最高管理員！');
    if (
      !window.confirm(
        `確定要徹底刪除團隊成員「${name}」嗎？\n(過去由他服務的訂單依然會保留姓名，不會影響營收數據)`
      )
    ) {
      return;
    }
    try {
      await deleteDoc(doc(db, 'users', id));
      logAuditEvent(db, {
        actorId: currentUser?.id,
        actorName: currentUser?.name,
        action: 'delete_advisor',
        target: id,
        detail: `刪除團隊成員：${name} (${id})`
      });
      alert('🗑️ 團隊成員已刪除！');
    } catch (err) {
      alert('刪除失敗：' + err.message);
    }
  };

  const handleToggleAdminVisibility = async () => {
    try {
      await setDoc(doc(db, 'settings', 'teamConfig'), { isAdminHidden: !isAdminHidden }, { merge: true });
      alert(isAdminHidden ? '✅ 最高管理員已顯示於選單。' : '🛡️ 最高管理員已隱藏！請在登入時使用「手動輸入」來登入。');
    } catch (err) {
      alert('設定失敗：' + err.message);
    }
  };

  // Schedule handlers
  const handleSectionSelect = (startH, endH) => {
    const sectionSlots = ALL_TIME_SLOTS.filter((s) => {
      const h = parseInt(s.split(':')[0], 10);
      return h >= startH && h < endH;
    });
    const allSelected = sectionSlots.every((s) => selectedSlots.includes(s));
    setSelectedSlots(
      allSelected
        ? (prev) => prev.filter((s) => !sectionSlots.includes(s))
        : Array.from(new Set([...selectedSlots, ...sectionSlots]))
    );
  };

  const toggleAdminSlot = (slot) =>
    setSelectedSlots((prev) => (prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot]));

  const toggleExtraDate = (dateStr) => {
    if (dateStr === scheduleDate) {
      alert('此日期已是上方選擇的主排班日期！');
      return;
    }
    setAdditionalDates((prev) =>
      prev.includes(dateStr) ? prev.filter((d) => d !== dateStr) : [...prev, dateStr]
    );
  };

  const handleBatchAddRange = () => {
    if (!rangeStartDate || !rangeEndDate) return alert('請填寫開始與結束日期！');
    if (new Date(rangeEndDate) < new Date(rangeStartDate)) return alert('結束日期不能早於開始日期！');
    const [sy, sm, sd] = rangeStartDate.split('-').map(Number);
    const [ey, em, ed] = rangeEndDate.split('-').map(Number);
    const currentDate = new Date(sy, sm - 1, sd);
    const endDate = new Date(ey, em - 1, ed);
    const addedList = [];
    while (currentDate <= endDate) {
      const dateStr = getLocalDateStr(currentDate);
      if (dateStr !== scheduleDate && !additionalDates.includes(dateStr)) addedList.push(dateStr);
      currentDate.setDate(currentDate.getDate() + 1);
    }
    if (addedList.length > 0) {
      setAdditionalDates((prev) => [...prev, ...addedList].sort());
      alert(`✅ 已成功匯入 ${addedList.length} 天！`);
      setRangeStartDate('');
      setRangeEndDate('');
    }
  };

  const handleSaveSchedule = async () => {
    if (!scheduleDate || !scheduleAdvisorId) return alert('請先選擇顧問與日期！');
    setIsSavingSchedule(true);
    try {
      const batch = writeBatch(db);
      [scheduleDate, ...additionalDates].forEach((date) => {
        const docRef = doc(db, 'schedules', `${scheduleAdvisorId}_${date}`);
        if (selectedSlots.length === 0) batch.delete(docRef);
        else
          batch.set(docRef, {
            advisorId: scheduleAdvisorId,
            date,
            slots: [...selectedSlots].sort(),
            updatedAt: new Date().toISOString()
          });
      });
      await batch.commit();
      alert(`✅ 排班設定已成功套用至 ${1 + additionalDates.length} 個日期！`);
      setAdditionalDates([]);
    } catch (err) {
      alert('儲存失敗：' + err.message);
    } finally {
      setIsSavingSchedule(false);
    }
  };

  const handleDeleteFullDay = async (schedId, sDate) => {
    if (window.confirm(`確定要刪除 ${sDate} 的所有排班嗎？\n(若有客人已預約該日，客人的預約紀錄仍會保留)`)) {
      try {
        await deleteDoc(doc(db, 'schedules', schedId));
        if (sDate === scheduleDate) setSelectedSlots([]);
      } catch (err) {
        alert('刪除失敗：' + err.message);
      }
    }
  };

  const handleToggleAdvisor = async (advisorId) => {
    if (!isBossOrAdmin) return alert('權限不足：只有管理員能夠更改顧問前台顯示狀態！');
    const newActiveIds = activeAdvisors.includes(advisorId)
      ? activeAdvisors.filter((id) => id !== advisorId)
      : [...activeAdvisors, advisorId];
    setActiveAdvisors(newActiveIds);
    try {
      await setDoc(doc(db, 'settings', 'teamConfig'), { activeIds: newActiveIds }, { merge: true });
    } catch {
      alert('狀態更新失敗，請檢查網路連線。');
    }
  };

  // AI handlers
  const handleAIGetRecommendation = async () => {
    if (!aiInput.trim()) return;
    setLoadingAi(true);
    const prompt = `客人描述身體狀況：「${aiInput}」。請從以下 Smart Recovery 的服務中，推薦一個最適合的項目，並給予一句溫暖簡短的建議原因。服務選項：${SERVICE_TYPES.join('、')}。回應格式：【推薦項目】：(填入服務名稱)\n【建議原因】：(填入簡短原因)`;
    try {
      const res = await callGeminiAPI(prompt);
      setAiRec(res.trim());
    } catch {
      setAiRec('抱歉，目前 AI 顧問有點忙碌，請稍後再試。');
    } finally {
      setLoadingAi(false);
    }
  };

  const applyAiService = () => {
    const matchedService = SERVICE_TYPES.find((s) => aiRec && aiRec.includes(s));
    if (matchedService) {
      setFormData((prev) => ({ ...prev, serviceType: matchedService }));
      alert(`✅ 已為您自動套用服務：${matchedService}`);
    } else {
      alert('請手動在下方表單選擇對應的服務喔！');
    }
  };

  const generatePostSessionAdvice = async (apptId, customerName, service, note) => {
    setAdviceMap((prev) => ({ ...prev, [apptId]: '✨ 正在為客人量身打造課後保養建議...' }));
    const prompt = `您是專業運動恢復顧問。您剛為客人「${customerName}」完成了「${service}」服務。客人備註：「${note || '無'}」。請生成一段溫暖的 LINE 課後關心訊息。包含：1.溫馨問候 2.針對服務的3個居家伸展建議(條列式) 3.結語。`;
    try {
      const advice = await callGeminiAPI(prompt);
      setAdviceMap((prev) => ({ ...prev, [apptId]: advice }));
    } catch (e) {
      setAdviceMap((prev) => ({ ...prev, [apptId]: `❌ 產生失敗：${e.message}` }));
    }
  };

  const copyAdvice = async (apptId) => {
    const text = adviceMap[apptId];
    if (!text) return;
    const ok = await copyToClipboard(text);
    if (ok) alert('✅ 已複製！可直接貼上至 LINE 傳給客人');
  };

  // ==============================================
  // Render
  // ==============================================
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

      {/* 頂部統一導覽工具列與即時跨系統通知中心（sticky 排版，絕不遮擋 Logo） */}
      <div
        className={`sticky top-0 z-50 -mx-3 sm:-mx-4 md:-mx-8 px-3 sm:px-4 md:px-8 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 mb-2 flex items-center justify-between gap-2 transition-colors ${
          currentUser
            ? 'bg-[#151c33]/88 backdrop-blur-xl border-b border-white/[0.08] shadow-[0_6px_24px_-12px_rgba(0,0,0,0.45)]'
            : 'bg-transparent'
        }`}
      >
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap min-w-0">
          <button
            type="button"
            onClick={() => (!currentUser ? setShowLoginModal(true) : handleLogout())}
            className="p-2.5 bg-[#151b2b]/90 backdrop-blur-md rounded-full text-white/60 hover:text-[#e3b5a1] hover:bg-[#202942] border border-white/15 transition-all duration-200 shadow-[0_4px_16px_-4px_rgba(0,0,0,0.35)] shrink-0"
            title={currentUser ? '登出' : '管理員入口'}
          >
            <Settings size={18} />
          </button>

          {currentUser && (
            <>
              <button
                type="button"
                onClick={() => setShowPOS(true)}
                className="bg-emerald-600/95 hover:bg-emerald-500 text-white border border-emerald-400/30 font-bold py-2 sm:py-2.5 px-3 sm:px-4 rounded-full shadow-[0_4px_16px_-4px_rgba(0,0,0,0.35)] backdrop-blur-md flex items-center gap-1.5 transition-all duration-200 active:scale-[0.98] text-xs sm:text-sm whitespace-nowrap"
              >
                💰 收銀機
              </button>

              <button
                type="button"
                onClick={() => setShowQrModal(true)}
                className="bg-[#1b233d]/95 hover:bg-[#253052] text-[#e3b5a1] border border-[#e3b5a1]/35 font-bold py-2 sm:py-2.5 px-3 sm:px-3.5 rounded-full shadow-[0_4px_16px_-4px_rgba(0,0,0,0.35)] backdrop-blur-md flex items-center gap-1.5 transition-all duration-200 active:scale-[0.98] text-xs sm:text-sm whitespace-nowrap"
                title="開啟店內報到立牌 QR 與官方 LINE 綁定引導"
              >
                <QrCode size={15} /> 報到 QR
              </button>

              <button
                type="button"
                onClick={() => setShowDailyClosingModal(true)}
                className="bg-[#1b233d]/95 hover:bg-[#253052] text-white/90 hover:text-[#e3b5a1] border border-white/15 font-bold py-2 sm:py-2.5 px-3 sm:px-3.5 rounded-full shadow-[0_4px_16px_-4px_rgba(0,0,0,0.35)] backdrop-blur-md flex items-center gap-1.5 transition-all duration-200 active:scale-[0.98] text-xs sm:text-sm whitespace-nowrap"
                title="打烊一鍵日結與收銀／扣堂／紀錄防漏核對"
              >
                <ShieldCheck size={15} className="text-[#9aa486]" /> 日結核對
              </button>

              <SuiteNav
                currentUser={currentUser}
                currentApp="recovery"
                targetPhone={showHistoryModal || editingAppt?.phone || ''}
                selectedMonth={selectedMonth}
                variant="floating"
              />
            </>
          )}
        </div>

        {currentUser && (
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
        )}
      </div>

      {!currentUser && (
        <a
          href={studioConfig?.lineOaInviteUrl || 'https://lin.ee/SaYoB3y'}
          target="_blank"
          rel="noopener noreferrer"
          className="fixed bottom-[max(1.5rem,env(safe-area-inset-bottom))] right-4 sm:right-6 z-50 bg-[#06C755] text-white p-4 rounded-full shadow-[0_10px_25px_rgba(6,199,85,0.4)] hover:scale-110 transition-all flex items-center justify-center gap-2 group"
        >
          <MessageCircle size={28} />
          <span className="max-w-0 overflow-hidden group-hover:max-w-[120px] transition-all duration-500 ease-in-out whitespace-nowrap font-bold text-[15px]">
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

      {/* 主要頁面架構 */}
      <div className="max-w-7xl mx-auto space-y-6 w-full flex-1">
        <header className="flex flex-col items-center justify-center gap-4 text-center pt-2 sm:pt-4">
          <div className="relative w-32 h-32 sm:w-40 sm:h-40 aspect-square shrink-0 rounded-full p-[3px] bg-gradient-to-b from-[#e3b5a1]/65 to-[#9aa486]/55 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.55)] flex items-center justify-center">
            <div className="w-full h-full aspect-square shrink-0 rounded-full overflow-hidden bg-[#121b3a] flex items-center justify-center">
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
          <div className="space-y-1">
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-[0.26em] text-white">
              智理運動恢復
            </h1>
            <p className="text-lg sm:text-xl tracking-[0.24em] font-extrabold text-[#e3b5a1] uppercase">
              Smart Recovery
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-0.5">
            <span className="h-px w-6 bg-white/15" />
            <p className="text-xs sm:text-sm tracking-[0.24em] font-semibold text-[#9aa486] uppercase">
              Movement &amp; Recovery
            </p>
            <span className="h-px w-6 bg-white/15" />
          </div>
          {!currentUser && (
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] sm:text-xs font-medium text-white/55 tracking-wider">
              <span>動作評估與體態優化</span>
              <span className="text-[#9aa486]">·</span>
              <span>運動防護與肌筋膜恢復</span>
              <span className="text-[#9aa486]">·</span>
              <span>專項表現與功能訓練</span>
            </div>
          )}
        </header>

        {!currentUser ? (
          <PublicBookingView
            appMode={appMode}
            setAppMode={setAppMode}
            successData={successData}
            setSuccessData={setSuccessData}
            formData={formData}
            setFormData={setFormData}
            handleInputChange={handleInputChange}
            handleToggleClientSlot={handleToggleClientSlot}
            toggleBodyPart={toggleBodyPart}
            handleSubmit={handleSubmit}
            conflictError={conflictError}
            isSubmitting={isSubmitting}
            teamMembers={teamMembers}
            activeAdvisors={activeAdvisors}
            clientAvailableSlots={clientAvailableSlots}
            aiInput={aiInput}
            setAiInput={setAiInput}
            aiRec={aiRec}
            loadingAi={loadingAi}
            handleAIGetRecommendation={handleAIGetRecommendation}
            applyAiService={applyAiService}
            clientSearchPhone={clientSearchPhone}
            setClientSearchPhone={setClientSearchPhone}
            clientAppts={clientAppts}
            hasSearched={hasSearched}
            isSearchingAppt={isSearchingAppt}
            handleSearchAppt={handleSearchAppt}
            studioConfig={studioConfig}
            customerByNormPhone={customerByNormPhone}
          />
        ) : (
          <div className="bg-[#f6f5f0] rounded-3xl shadow-[0_20px_50px_-15px_rgba(0,0,0,0.45)] border border-white/10 flex flex-col lg:flex-row min-h-[750px] overflow-hidden">
            {/* 左側 Sidebar（< lg 轉為上方緊湊帳號列 + 可橫向滑動膠囊分頁，讓 iPad 直立與手機獲得完整寬度） */}
            <div className="w-full lg:w-64 bg-gradient-to-b from-[#192039] to-[#12182b] border-b lg:border-b-0 lg:border-r border-white/10 p-4 sm:p-5 lg:p-6 flex flex-col shrink-0 z-10">
              <div className="flex items-center justify-between gap-3 mb-4 lg:mb-8 border-b border-white/10 pb-4 lg:pb-6">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="bg-[#e3b5a1] p-2 rounded-full shrink-0 shadow-sm">
                    <User size={20} className="text-[#192039]" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-white font-bold flex items-center gap-2 truncate tracking-tight">{currentUser.name}</h2>
                    <button
                      type="button"
                      onClick={() => setShowPwdModal(true)}
                      className="mt-1 text-[11px] bg-white/[0.08] hover:bg-white/[0.16] px-2.5 py-1 rounded-md text-white/75 transition-colors flex items-center gap-1 font-normal border border-white/10"
                    >
                      <Key size={10} /> 修改密碼
                    </button>
                  </div>
                </div>

                {/* < lg 精簡操作列（匯出 + 登出） */}
                <div className="flex lg:hidden items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={exportToGoogleSheets}
                    className="bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500 hover:text-white font-bold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-all border border-emerald-500/30"
                    title="匯出至 Google Sheets"
                  >
                    <Download size={14} /> <span className="hidden sm:inline">匯出</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="text-slate-300 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-colors border border-white/10"
                    title="登出系統"
                  >
                    <LogOut size={14} /> <span className="hidden sm:inline">登出</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-row lg:flex-col gap-2 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0 lg:space-y-1.5 lg:flex-1 no-scrollbar">
                <button
                  type="button"
                  onClick={() => setAdminTab('appointments')}
                  className={`shrink-0 whitespace-nowrap w-auto lg:w-full text-left px-3.5 py-2 lg:px-4 lg:py-3 rounded-full lg:rounded-xl text-[13px] lg:text-[14px] font-bold flex items-center gap-2 lg:gap-3 transition-all duration-200 ${
                    adminTab === 'appointments'
                      ? 'bg-[#e3b5a1] text-[#192039] shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.06] bg-white/[0.05] lg:bg-transparent'
                  }`}
                >
                  <Clipboard size={17} className="shrink-0" /> 預約戰情室
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab('calendar')}
                  className={`shrink-0 whitespace-nowrap w-auto lg:w-full text-left px-3.5 py-2 lg:px-4 lg:py-3 rounded-full lg:rounded-xl text-[13px] lg:text-[14px] font-bold flex items-center gap-2 lg:gap-3 transition-all duration-200 ${
                    adminTab === 'calendar'
                      ? 'bg-[#e3b5a1] text-[#192039] shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.06] bg-white/[0.05] lg:bg-transparent'
                  }`}
                >
                  <Calendar size={17} className="shrink-0" /> 日曆檢視模式
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab('schedule')}
                  className={`shrink-0 whitespace-nowrap w-auto lg:w-full text-left px-3.5 py-2 lg:px-4 lg:py-3 rounded-full lg:rounded-xl text-[13px] lg:text-[14px] font-bold flex items-center gap-2 lg:gap-3 transition-all duration-200 ${
                    adminTab === 'schedule'
                      ? 'bg-[#e3b5a1] text-[#192039] shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.06] bg-white/[0.05] lg:bg-transparent'
                  }`}
                >
                  <Clock size={17} className="shrink-0" /> 排班系統
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab('crm')}
                  className={`shrink-0 whitespace-nowrap w-auto lg:w-full text-left px-3.5 py-2 lg:px-4 lg:py-3 rounded-full lg:rounded-xl text-[13px] lg:text-[14px] font-bold flex items-center gap-2 lg:gap-3 transition-all duration-200 ${
                    adminTab === 'crm'
                      ? 'bg-[#e3b5a1] text-[#192039] shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.06] bg-white/[0.05] lg:bg-transparent'
                  }`}
                >
                  <Radar size={17} className="shrink-0" /> 留存雷達
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab('my-performance')}
                  className={`shrink-0 whitespace-nowrap w-auto lg:w-full text-left px-3.5 py-2 lg:px-4 lg:py-3 rounded-full lg:rounded-xl text-[13px] lg:text-[14px] font-bold flex items-center gap-2 lg:gap-3 transition-all duration-200 ${
                    adminTab === 'my-performance'
                      ? 'bg-[#e3b5a1] text-[#192039] shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.06] bg-white/[0.05] lg:bg-transparent'
                  }`}
                >
                  <Award size={17} className="shrink-0" /> 我的業績分潤
                </button>

                {isBossOrAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() => setAdminTab('analytics')}
                      className={`shrink-0 whitespace-nowrap w-auto lg:w-full text-left px-3.5 py-2 lg:px-4 lg:py-3 rounded-full lg:rounded-xl text-[13px] lg:text-[14px] font-bold flex items-center gap-2 lg:gap-3 transition-all duration-200 ${
                        adminTab === 'analytics'
                          ? 'bg-[#e3b5a1] text-[#192039] shadow-sm'
                          : 'text-slate-300 hover:text-white hover:bg-white/[0.06] bg-white/[0.05] lg:bg-transparent'
                      }`}
                    >
                      <BarChart size={17} className="shrink-0" /> 營業營收
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdminTab('team')}
                      className={`shrink-0 whitespace-nowrap w-auto lg:w-full text-left px-3.5 py-2 lg:px-4 lg:py-3 rounded-full lg:rounded-xl text-[13px] lg:text-[14px] font-bold flex items-center gap-2 lg:gap-3 transition-all duration-200 ${
                        adminTab === 'team'
                          ? 'bg-[#e3b5a1] text-[#192039] shadow-sm'
                          : 'text-slate-300 hover:text-white hover:bg-white/[0.06] bg-white/[0.05] lg:bg-transparent'
                      }`}
                    >
                      <UserPlus size={17} className="shrink-0" /> 團隊管理
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdminTab('prices')}
                      className={`shrink-0 whitespace-nowrap w-auto lg:w-full text-left px-3.5 py-2 lg:px-4 lg:py-3 rounded-full lg:rounded-xl text-[13px] lg:text-[14px] font-bold flex items-center gap-2 lg:gap-3 transition-all duration-200 ${
                        adminTab === 'prices'
                          ? 'bg-[#e3b5a1] text-[#192039] shadow-sm'
                          : 'text-slate-300 hover:text-white hover:bg-white/[0.06] bg-white/[0.05] lg:bg-transparent'
                      }`}
                    >
                      <Package size={17} className="shrink-0" /> 商業邏輯設定
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdminTab('blacklist')}
                      className={`shrink-0 whitespace-nowrap w-auto lg:w-full text-left px-3.5 py-2 lg:px-4 lg:py-3 rounded-full lg:rounded-xl text-[13px] lg:text-[14px] font-bold flex items-center gap-2 lg:gap-3 transition-all duration-200 ${
                        adminTab === 'blacklist'
                          ? 'bg-rose-500 text-white shadow-sm'
                          : 'text-slate-300 hover:bg-white/[0.06] hover:text-rose-300 bg-white/[0.05] lg:bg-transparent'
                      }`}
                    >
                      <ShieldAlert size={17} className="shrink-0" /> 黑名單管理
                    </button>
                  </>
                )}

                <div className="hidden lg:block">
                  <SuiteNav
                    currentUser={currentUser}
                    currentApp="recovery"
                    targetPhone={showHistoryModal || editingAppt?.phone || ''}
                    selectedMonth={selectedMonth}
                    variant="sidebar"
                  />
                </div>
              </div>

              <div className="hidden lg:block border-t border-white/10 pt-6 mt-6 space-y-3">
                <button
                  type="button"
                  onClick={handleToggleLoadAllHistory}
                  className={`w-full px-3 py-2 rounded-full text-[11px] font-bold border transition-all text-center ${
                    loadAllHistory
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30 hover:bg-emerald-500/25'
                      : 'bg-[#e3b5a1]/15 text-[#e3b5a1] border-[#e3b5a1]/30 hover:bg-[#e3b5a1]/25'
                  }`}
                >
                  {loadAllHistory ? '已載入全部歷史資料・切回近 6 個月' : '目前顯示近 6 個月資料・載入全部歷史'}
                </button>
                <button
                  type="button"
                  onClick={exportToGoogleSheets}
                  className="w-full bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500 hover:text-white font-bold py-3 rounded-xl text-[13px] flex items-center justify-center gap-2 transition-all border border-emerald-500/30"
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
            <div className="flex-1 min-w-0 bg-[#f6f5f0] relative overflow-y-auto min-h-[600px] lg:h-auto custom-scrollbar">
              {/* 商業邏輯設定 (Prices & Deposit Plans) */}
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
                    studioConfigDraft={studioConfigDraft}
                    setStudioConfigDraft={setStudioConfigDraft}
                    studioConfigSaved={studioConfigSaved}
                    isSavingStudioConfig={isSavingStudioConfig}
                    handleSaveStudioConfig={handleSaveStudioConfig}
                  />
                </Suspense>
              )}

              {/* 黑名單與團隊管理 */}
              {(adminTab === 'blacklist' || adminTab === 'team') && isBossOrAdmin && (
                <Suspense fallback={LAZY_FALLBACK}>
                  <TeamAndBlacklistView
                    mode={adminTab}
                    isBossOrAdmin={isBossOrAdmin}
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
                    handleDeleteAdvisor={handleDeleteAdvisor}
                    newAdvisor={newAdvisor}
                    setNewAdvisor={setNewAdvisor}
                    handleAddAdvisor={handleAddAdvisor}
                  />
                </Suspense>
              )}

              {/* 我的業績分潤 (全體顧問/管理員可見，僅顯示個人資料) */}
              {adminTab === 'my-performance' && currentUser && (
                <Suspense fallback={LAZY_FALLBACK}>
                  <MyPerformanceView
                    currentUser={currentUser}
                    selectedMonth={selectedMonth}
                    setSelectedMonth={setSelectedMonth}
                    availableMonths={availableMonths}
                    appointments={appointments}
                    revenueRecords={revenueRecords}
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
                  />
                </Suspense>
              )}

              {/* 預約戰情室 (Appointments) */}
              {adminTab === 'appointments' && (
                <Suspense fallback={LAZY_FALLBACK}>
                  <AppointmentsWarRoomView
                    isBossOrAdmin={isBossOrAdmin}
                    currentUser={currentUser}
                    adminViewAdvisor={adminViewAdvisor}
                    setAdminViewAdvisor={setAdminViewAdvisor}
                    teamMembers={teamMembers}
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
                    handleDeductFamilyPackage={handleDeductFamilyPackage}
                    handleOpenHistoryModal={handleOpenHistoryModal}
                    handleUpdateApptStatus={handleUpdateApptStatus}
                    handleOpenEditModal={handleOpenEditModal}
                    handleDelete={handleDelete}
                    handleOpenRebookModal={handleOpenRebookModal}
                    getAdvisorCalendarId={getAdvisorCalendarId}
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
                    currentUser={currentUser}
                    teamMembers={teamMembers}
                    appointments={appointments}
                    schedules={schedules}
                    currentTimeLine={currentTimeLine}
                    onEmptySlotClick={handleEmptySlotClick}
                    onAppointmentClick={handleOpenRebookModal}
                  />
                </Suspense>
              )}

              {/* 排班系統 */}
              {adminTab === 'schedule' && (
                <Suspense fallback={LAZY_FALLBACK}>
                  <ScheduleView
                    isBossOrAdmin={isBossOrAdmin}
                    teamMembers={teamMembers}
                    activeAdvisors={activeAdvisors}
                    handleToggleAdvisor={handleToggleAdvisor}
                    scheduleAdvisorId={scheduleAdvisorId}
                    setScheduleAdvisorId={setScheduleAdvisorId}
                    scheduleDate={scheduleDate}
                    setScheduleDate={setScheduleDate}
                    selectedSlots={selectedSlots}
                    handleSectionSelect={handleSectionSelect}
                    toggleAdminSlot={toggleAdminSlot}
                    rangeStartDate={rangeStartDate}
                    setRangeStartDate={setRangeStartDate}
                    rangeEndDate={rangeEndDate}
                    setRangeEndDate={setRangeEndDate}
                    handleBatchAddRange={handleBatchAddRange}
                    next28Days={next28Days}
                    additionalDates={additionalDates}
                    setAdditionalDates={setAdditionalDates}
                    toggleExtraDate={toggleExtraDate}
                    handleSaveSchedule={handleSaveSchedule}
                    isSavingSchedule={isSavingSchedule}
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
      {showQrModal && (
        <Suspense fallback={LAZY_FALLBACK}>
          <CheckinQrModal
            studioConfig={studioConfig}
            isBossOrAdmin={isBossOrAdmin}
            onRotateStoreKey={handleRotateStoreKey}
            isRotatingKey={isRotatingStoreKey}
            onClose={() => setShowQrModal(false)}
          />
        </Suspense>
      )}

      {/* 打烊一鍵日結與防漏核對彈窗 */}
      {showDailyClosingModal && currentUser && (
        <Suspense fallback={LAZY_FALLBACK}>
          <DailyClosingModal
            appointments={appointments}
            revenueRecords={revenueRecords}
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
            onClose={() => setShowRebookModal(false)}
            rebookCustomer={rebookCustomer}
            setRebookCustomer={setRebookCustomer}
            rebookFormData={rebookFormData}
            setRebookFormData={setRebookFormData}
            rebookAvailableSlots={rebookAvailableSlots}
            teamMembers={teamMembers}
            isRebooking={isRebooking}
            onSubmit={handleSubmitRebook}
          />
        </Suspense>
      )}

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
