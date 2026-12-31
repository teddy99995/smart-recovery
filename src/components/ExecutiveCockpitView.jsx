import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Award,
  BarChart,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clipboard,
  Clock,
  DollarSign,
  Globe,
  Package,
  QrCode,
  Radar,
  Settings,
  Share2,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  Wallet
} from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';
import {
  SUITE_URLS,
  compareSlots,
  extractRecordDateStr,
  formatTimeSlots,
  normalizeContact
} from '../utils/shared';
import { openWithSso } from '../utils/sso';

const ExecutiveBriefingCardModal = lazy(() => import('./ExecutiveBriefingCardModal'));

const WEEKDAYS_ZH = ['日', '一', '二', '三', '四', '五', '六'];

const formatMoney = (val) => `NT$ ${Math.round(Number(val) || 0).toLocaleString('en-US')}`;

const formatTaipeiClockParts = (ms) => {
  const dt = new Date(ms);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(dt);

  const pick = (type) => parts.find((p) => p.type === type)?.value || '00';
  const y = Number(pick('year'));
  const m = Number(pick('month'));
  const d = Number(pick('day'));
  let h = Number(pick('hour'));
  if (h === 24) h = 0;
  const min = pick('minute');

  const todayStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const currentMonth = `${y}-${String(m).padStart(2, '0')}`;

  const tomDt = new Date(Date.UTC(y, m - 1, d + 1));
  const tomorrowStr = `${tomDt.getUTCFullYear()}-${String(tomDt.getUTCMonth() + 1).padStart(2, '0')}-${String(tomDt.getUTCDate()).padStart(2, '0')}`;

  const prevMoDt = new Date(Date.UTC(y, m - 2, 1));
  const prevMonth = `${prevMoDt.getUTCFullYear()}-${String(prevMoDt.getUTCMonth() + 1).padStart(2, '0')}`;

  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const taipeiDateLabel = `${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')} 週${WEEKDAYS_ZH[dow]}`;
  const taipeiTimeLabel = `${String(h).padStart(2, '0')}:${min}`;

  return {
    todayStr,
    tomorrowStr,
    currentMonth,
    prevMonth,
    taipeiHour: h,
    taipeiDateLabel,
    taipeiTimeLabel
  };
};

const formatClosedTime = (isoStr) => {
  if (!isoStr) return '';
  try {
    const dt = new Date(isoStr);
    if (Number.isNaN(dt.getTime())) return '';
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Taipei',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(dt);
  } catch {
    return '';
  }
};

export default function ExecutiveCockpitView({
  currentUser,
  teamMembers = [],
  activeAdvisors = [],
  appointments = [],
  schedules = [],
  revenueRecords = [],
  customers = [],
  waitlist = [],
  clientFeedbacks = [],
  studioConfig = {},
  selectedMonth = '',
  onNavigateTab,
  onOpenPos,
  onOpenDailyClosing,
  onOpenQrModal
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [todayClosing, setTodayClosing] = useState({ date: '', loaded: false, data: null });

  // 全部可折疊面板皆預設收合
  const [isAlertsOpen, setIsAlertsOpen] = useState(false);
  const [isTeamOpen, setIsTeamOpen] = useState(false);
  const [isTimelineOpen, setIsTimelineOpen] = useState(false);
  const [isModulesOpen, setIsModulesOpen] = useState(false);
  const [showBriefingCard, setShowBriefingCard] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  const clock = useMemo(() => formatTaipeiClockParts(nowMs), [nowMs]);
  const { todayStr, tomorrowStr, currentMonth, prevMonth, taipeiHour, taipeiDateLabel, taipeiTimeLabel } = clock;

  useEffect(() => {
    if (!todayStr) return undefined;
    const unsub = onSnapshot(
      doc(db, 'daily_closings', todayStr),
      (snap) => {
        setTodayClosing({
          date: todayStr,
          loaded: true,
          data: snap.exists() ? snap.data() : null
        });
      },
      () => {
        setTodayClosing({ date: todayStr, loaded: true, data: null });
      }
    );
    return () => unsub();
  }, [todayStr]);

  const metrics = useMemo(() => {
    // 1. 今日與本月／上月營收統計
    let todayRevenue = 0;
    let todayRevCount = 0;
    let todayCash = 0;
    let todayTransfer = 0;
    let monthRevenue = 0;
    let monthRevCount = 0;
    let prevMonthRevenue = 0;

    const paidApptIds = new Set();
    const unlinkedPaidPhones = new Set();

    (revenueRecords || []).forEach((r) => {
      const recDate = extractRecordDateStr(r);
      const amt = Number(r.finalAmount ?? r.amount ?? 0);
      if (!Number.isFinite(amt)) return;

      if (recDate === todayStr) {
        todayRevenue += amt;
        todayRevCount += 1;
        const pm = String(r.paymentMethod || '');
        if (pm.includes('現金')) todayCash += amt;
        else if (pm.includes('轉帳') || pm.includes('匯款')) todayTransfer += amt;

        const linkedId = r.appointmentId || r.apptId || '';
        if (linkedId && !r.isPackageDeduction) {
          paidApptIds.add(linkedId);
        } else if (!linkedId && !r.isPackageDeduction) {
          const normP = normalizeContact(r.customerPhone || '');
          if (normP) unlinkedPaidPhones.add(normP);
        }
      }

      if (recDate.startsWith(currentMonth)) {
        monthRevenue += amt;
        monthRevCount += 1;
      } else if (recDate.startsWith(prevMonth)) {
        prevMonthRevenue += amt;
      }
    });

    const monthDeltaPct =
      prevMonthRevenue > 0
        ? Math.round(((monthRevenue - prevMonthRevenue) / prevMonthRevenue) * 100)
        : null;

    // 2. 今日行程與排班產能
    const todayActiveAppts = (appointments || [])
      .filter((a) => a.date === todayStr && a.status !== '已取消')
      .sort((a, b) =>
        compareSlots(
          a.exactDisplayTime || a.timeSlots?.[0] || '',
          b.exactDisplayTime || b.timeSlots?.[0] || ''
        )
      );

    const todayCancelledCount = (appointments || []).filter(
      (a) => a.date === todayStr && a.status === '已取消'
    ).length;

    let checkedInCount = 0;
    let completedCount = 0;
    let pendingCheckinCount = 0;
    let missingBillingCount = 0;
    let missingRecordCount = 0;
    let totalBookedSlots = 0;

    todayActiveAppts.forEach((appt) => {
      if (appt.status === '已完成') completedCount += 1;
      else if (appt.status === '已報到') checkedInCount += 1;
      else pendingCheckinCount += 1;

      const normP = normalizeContact(appt.phone || '');
      const hasPkg = Boolean(appt.packageDeducted);
      const hasPos =
        paidApptIds.has(appt.id) || Boolean(!hasPkg && normP && unlinkedPaidPhones.has(normP));
      if (!hasPkg && !hasPos) missingBillingCount += 1;
      if (!appt.isRecordWritten) missingRecordCount += 1;

      totalBookedSlots += Array.isArray(appt.timeSlots) ? appt.timeSlots.length : 0;
    });

    const todaySchedules = (schedules || []).filter(
      (s) => s.date === todayStr && Array.isArray(s.slots) && s.slots.length > 0
    );
    const totalScheduledSlots = todaySchedules.reduce((sum, s) => sum + s.slots.length, 0);
    const utilizationPct =
      totalScheduledSlots > 0
        ? Math.min(100, Math.round((totalBookedSlots / totalScheduledSlots) * 100))
        : 0;

    const scheduledAdvisorIds = new Set(todaySchedules.map((s) => s.advisorId));
    const isStudioOpenNow = (taipeiHour >= 9 || taipeiHour < 2) && scheduledAdvisorIds.size > 0;

    // 明日預約與排班產能預告
    const tomorrowActiveAppts = (appointments || []).filter(
      (a) => a.date === tomorrowStr && a.status !== '已取消'
    );
    const tomorrowSchedules = (schedules || []).filter(
      (s) => s.date === tomorrowStr && Array.isArray(s.slots) && s.slots.length > 0
    );
    const tomorrowBookedSlots = tomorrowActiveAppts.reduce(
      (sum, a) => sum + (Array.isArray(a.timeSlots) ? a.timeSlots.length : 0),
      0
    );
    const tomorrowTotalSlots = tomorrowSchedules.reduce((sum, s) => sum + s.slots.length, 0);
    const tomorrowUtilizationPct =
      tomorrowTotalSlots > 0
        ? Math.min(100, Math.round((tomorrowBookedSlots / tomorrowTotalSlots) * 100))
        : 0;

    // 3. 異常與待辦雷達
    const lowFeedbackCount = (clientFeedbacks || []).filter(
      (f) => Number(f.rating) <= 3 && f.followUpStatus !== 'resolved'
    ).length;

    const tomorrowUnremindedCount = (appointments || []).filter(
      (a) =>
        a.date === tomorrowStr &&
        a.status !== '已取消' &&
        a.status !== '已完成' &&
        !a.isReminded
    ).length;

    const activeWaitlistCount = (waitlist || []).filter(
      (w) =>
        w.status !== 'resolved' &&
        w.status !== 'cancelled' &&
        (!w.date || w.date >= todayStr)
    ).length;

    const pendingIntakeCount = (customers || []).filter((c) => c.hasNewIntake === true).length;

    const totalAlertCount =
      lowFeedbackCount +
      missingBillingCount +
      missingRecordCount +
      tomorrowUnremindedCount +
      activeWaitlistCount +
      pendingIntakeCount;

    // 4. 顧問當班與本月業績戰況
    const bookableMembers = (teamMembers || []).filter((m) => m.role !== 'staff');
    const teamBoard = bookableMembers.map((m) => {
      const sched = todaySchedules.find((s) => s.advisorId === m.id);
      const advAppts = todayActiveAppts.filter((a) => a.advisorId === m.id);
      const advDoneOrArrived = advAppts.filter(
        (a) => a.status === '已報到' || a.status === '已完成'
      ).length;
      const advMonthRev = (revenueRecords || []).reduce((sum, r) => {
        if (!extractRecordDateStr(r).startsWith(currentMonth)) return sum;
        const matchId = r.advisorId && r.advisorId === m.id;
        const matchName = !r.advisorId && r.advisorName && r.advisorName === m.name;
        if (matchId || matchName) {
          return sum + (Number(r.finalAmount ?? r.amount ?? 0) || 0);
        }
        return sum;
      }, 0);

      return {
        id: m.id,
        name: m.name,
        isOnDuty: Boolean(sched),
        shiftText: sched ? formatTimeSlots(sched.slots) : '休假',
        todayCount: advAppts.length,
        todayArrived: advDoneOrArrived,
        monthRev: advMonthRev
      };
    });

    const nextUpcomingAppt = todayActiveAppts.find((a) => a.status !== '已完成') || null;
    const progressPct =
      todayActiveAppts.length > 0
        ? Math.round(((checkedInCount + completedCount) / todayActiveAppts.length) * 100)
        : 0;

    return {
      todayRevenue,
      todayRevCount,
      todayCash,
      todayTransfer,
      monthRevenue,
      monthRevCount,
      prevMonthRevenue,
      monthDeltaPct,
      todayActiveAppts,
      todayCancelledCount,
      checkedInCount,
      completedCount,
      pendingCheckinCount,
      missingBillingCount,
      missingRecordCount,
      utilizationPct,
      scheduledAdvisorCount: scheduledAdvisorIds.size,
      isStudioOpenNow,
      tomorrowApptsCount: tomorrowActiveAppts.length,
      tomorrowTotalSlots,
      tomorrowUtilizationPct,
      lowFeedbackCount,
      tomorrowUnremindedCount,
      activeWaitlistCount,
      pendingIntakeCount,
      totalAlertCount,
      teamBoard,
      nextUpcomingAppt,
      progressPct
    };
  }, [
    appointments,
    clientFeedbacks,
    currentMonth,
    customers,
    prevMonth,
    revenueRecords,
    schedules,
    taipeiHour,
    teamMembers,
    todayStr,
    tomorrowStr,
    waitlist
  ]);

  const activeAdvisorCount = useMemo(
    () => (teamMembers || []).filter((m) => activeAdvisors.includes(m.id)).length,
    [teamMembers, activeAdvisors]
  );

  const boundKioskCount = Array.isArray(studioConfig?.boundKioskDevices)
    ? studioConfig.boundKioskDevices.length
    : 0;

  const closingData = todayClosing.date === todayStr ? todayClosing.data : null;

  const openMedicalSuite = () => {
    openWithSso(db, {
      targetBaseUrl: SUITE_URLS.medical,
      user: currentUser
    });
  };

  const openLedgerSuite = () => {
    openWithSso(db, {
      targetBaseUrl: SUITE_URLS.ledger,
      user: currentUser,
      params: selectedMonth ? { month: selectedMonth } : {}
    });
  };

  const alertRows = [
    {
      id: 'feedback',
      label: '低分滿意度回饋（≤ 3 星待追蹤）',
      count: metrics.lowFeedbackCount,
      tone: 'rose',
      actionLabel: '前往處理',
      onClick: () => onNavigateTab?.('analytics')
    },
    {
      id: 'billing',
      label: '今日預約尚未收銀／核銷堂數',
      count: metrics.missingBillingCount,
      tone: 'amber',
      actionLabel: '開啟日結',
      onClick: () => onOpenDailyClosing?.()
    },
    {
      id: 'record',
      label: '今日預約尚待補寫服務紀錄',
      count: metrics.missingRecordCount,
      tone: 'amber',
      actionLabel: '開啟日結',
      onClick: () => onOpenDailyClosing?.()
    },
    {
      id: 'intake',
      label: '新報到／行前評估表待顧問閱覽',
      count: metrics.pendingIntakeCount,
      tone: 'champagne',
      actionLabel: '開啟紀錄庫',
      onClick: openMedicalSuite
    },
    {
      id: 'tomorrow',
      label: '明日預約尚未發送行前提醒',
      count: metrics.tomorrowUnremindedCount,
      tone: 'sage',
      actionLabel: '查看戰情室',
      onClick: () => onNavigateTab?.('appointments')
    },
    {
      id: 'waitlist',
      label: '有效候補登記等待通知／安排',
      count: metrics.activeWaitlistCount,
      tone: 'sage',
      actionLabel: '查看候補',
      onClick: () => onNavigateTab?.('appointments')
    }
  ];

  const moduleShortcuts = [
    { id: 'frontdesk', label: '全店報到／改期', icon: UserCheck, onClick: () => onNavigateTab?.('frontdesk') },
    { id: 'appointments', label: '預約戰情室', icon: Clipboard, onClick: () => onNavigateTab?.('appointments') },
    { id: 'calendar', label: '日曆檢視', icon: Calendar, onClick: () => onNavigateTab?.('calendar') },
    { id: 'schedule', label: '排班月曆', icon: Clock, onClick: () => onNavigateTab?.('schedule') },
    { id: 'crm', label: '留存雷達', icon: Radar, onClick: () => onNavigateTab?.('crm') },
    { id: 'analytics', label: '營業營收', icon: BarChart, onClick: () => onNavigateTab?.('analytics') },
    { id: 'my-performance', label: '我的業績分潤', icon: Award, onClick: () => onNavigateTab?.('my-performance') },
    { id: 'team', label: '團隊管理', icon: UserPlus, onClick: () => onNavigateTab?.('team') },
    { id: 'prices', label: '價目與套票', icon: Package, onClick: () => onNavigateTab?.('prices') },
    { id: 'settings', label: '系統設定中心', icon: Settings, onClick: () => onNavigateTab?.('settings') },
    { id: 'blacklist', label: '黑名單管理', icon: ShieldAlert, onClick: () => onNavigateTab?.('blacklist') },
    { id: 'qr', label: '報到立牌 QR', icon: QrCode, onClick: () => onOpenQrModal?.() }
  ];

  return (
    <div className="p-4 sm:p-6 space-y-4 sm:space-y-5 animate-fade-up">
      {/* 1. 名片風格黑金主視覺 Banner（海外即時台北時鐘＋穿透三系統捷徑） */}
      <section className="brand-card-surface rounded-3xl p-5 sm:p-7 border border-[#e3b5a1]/25 shadow-[0_20px_50px_-20px_rgba(11,22,40,0.65)] text-white relative overflow-hidden">
        {/* 名片同款右下角柔和弧形與 Logo 浮水印 */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute -right-10 -bottom-12 w-56 h-56 sm:w-72 sm:h-72 rounded-full bg-white/[0.03] border border-[#e3b5a1]/10 flex items-center justify-center"
        >
          <img
            src="/logo.png"
            alt=""
            className="w-40 h-40 sm:w-52 sm:h-52 object-contain opacity-[0.09]"
          />
        </div>

        <div className="relative z-10 space-y-5">
          {/* Top bar: Taipei live pulse + quick cross-suite actions */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.07] border border-white/15 text-[11px] font-bold tracking-wide">
                <span
                  className={`w-2 h-2 rounded-full ${
                    metrics.isStudioOpenNow
                      ? 'bg-[#9aa486] shadow-[0_0_8px_rgba(154,164,134,0.85)]'
                      : 'bg-slate-400'
                  }`}
                />
                <span className={metrics.isStudioOpenNow ? 'text-[#d9e5c5]' : 'text-slate-300'}>
                  {metrics.isStudioOpenNow ? '台北門市營業中' : '非營業時段'}
                </span>
              </span>

              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#e3b5a1]/15 border border-[#e3b5a1]/30 text-[11px] font-bold text-[#e3b5a1] tabular-nums">
                <Globe size={12} />
                <span>
                  台北 {taipeiDateLabel} {taipeiTimeLabel}
                </span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={openLedgerSuite}
                className="h-8 px-3 rounded-full bg-gradient-to-r from-[#e3b5a1] to-[#d9a690] hover:brightness-105 text-[#0b1628] text-xs font-black inline-flex items-center gap-1 transition-all active:scale-[0.98]"
              >
                <DollarSign size={13} /> 財務大腦
              </button>
              <button
                type="button"
                onClick={openMedicalSuite}
                className="h-8 px-3 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-[#e3b5a1]/30 text-[#e3b5a1] text-xs font-bold inline-flex items-center gap-1 transition-colors"
              >
                <Activity size={13} /> 服務紀錄庫
              </button>
              <button
                type="button"
                onClick={() => onOpenDailyClosing?.()}
                className="h-8 px-3 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-white/90 text-xs font-bold inline-flex items-center gap-1 transition-colors"
              >
                <ShieldCheck size={13} className="text-[#9aa486]" /> 日結核對
              </button>
              <button
                type="button"
                onClick={() => setShowBriefingCard(true)}
                className="h-8 px-3 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-[#e3b5a1]/35 text-[#e3b5a1] text-xs font-bold inline-flex items-center gap-1 transition-colors"
              >
                <Share2 size={13} /> 戰報圖卡
              </button>
              <button
                type="button"
                onClick={() => onOpenPos?.()}
                className="h-8 px-3 rounded-full bg-[#9aa486]/20 hover:bg-[#9aa486]/30 border border-[#9aa486]/45 text-[#dce7c9] text-xs font-bold inline-flex items-center gap-1 transition-colors"
              >
                <Wallet size={13} /> 收銀機
              </button>
            </div>
          </div>

          {/* Headline matching business card typography */}
          <div className="space-y-2.5 max-w-2xl">
            <p className="text-[10px] sm:text-[11px] font-bold tracking-[0.26em] text-[#e3b5a1]/85 uppercase">
              Smart Recovery · Movement &amp; Recovery
            </p>
            <h1 className="text-xl sm:text-2xl font-black tracking-[0.06em] text-white">
              {currentUser?.name || '執行長'} — 遠端營運指揮艙
            </h1>
            <div className="brand-hairline w-48 sm:w-64" />
            <p className="text-xs sm:text-sm font-medium text-white/70 tabular-nums leading-relaxed">
              今日當班 <span className="text-white font-bold">{metrics.scheduledAdvisorCount}</span> 位顧問 · 排班產能{' '}
              <span className="text-[#e3b5a1] font-bold">{metrics.utilizationPct}%</span> · 有效預約{' '}
              <span className="text-white font-bold">{metrics.todayActiveAppts.length}</span> 筆
              {metrics.todayCancelledCount > 0 ? `（取消 ${metrics.todayCancelledCount} 筆）` : ''}
            </p>
          </div>
        </div>
      </section>

      {/* 2. 四張核心 KPI 精品卡 */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* KPI 1: 今日實收營收 */}
        <button
          type="button"
          onClick={() => onNavigateTab?.('analytics')}
          className="text-left bg-white rounded-2xl p-4 sm:p-5 border border-stone-200/80 hover:border-[#e3b5a1] shadow-[0_6px_22px_-12px_rgba(11,22,40,0.16)] transition-all group flex flex-col justify-between gap-2"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-[11px] font-bold tracking-wider text-slate-500">今日實收營收</span>
            <Wallet size={15} className="text-[#8e5b46] shrink-0" />
          </div>
          <div className="text-lg sm:text-2xl font-black text-[#192039] tabular-nums tracking-tight">
            {formatMoney(metrics.todayRevenue)}
          </div>
          <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-bold text-slate-400 tabular-nums">
            <span className="truncate">
              現金 ${metrics.todayCash.toLocaleString()} · 轉帳 ${metrics.todayTransfer.toLocaleString()}
            </span>
            <ArrowUpRight size={13} className="text-slate-300 group-hover:text-[#8e5b46] shrink-0 transition-colors" />
          </div>
        </button>

        {/* KPI 2: 本月累計營收 */}
        <button
          type="button"
          onClick={() => onNavigateTab?.('analytics')}
          className="text-left bg-white rounded-2xl p-4 sm:p-5 border border-stone-200/80 hover:border-[#e3b5a1] shadow-[0_6px_22px_-12px_rgba(11,22,40,0.16)] transition-all group flex flex-col justify-between gap-2"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-[11px] font-bold tracking-wider text-slate-500">本月累計營收</span>
            <BarChart size={15} className="text-[#9aa486] shrink-0" />
          </div>
          <div className="text-lg sm:text-2xl font-black text-[#192039] tabular-nums tracking-tight">
            {formatMoney(metrics.monthRevenue)}
          </div>
          <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-bold tabular-nums">
            {metrics.monthDeltaPct !== null ? (
              <span
                className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full ${
                  metrics.monthDeltaPct >= 0
                    ? 'bg-[#9aa486]/20 text-[#475437]'
                    : 'bg-rose-50 text-rose-600'
                }`}
              >
                {metrics.monthDeltaPct >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                較上月 {metrics.monthDeltaPct >= 0 ? '+' : ''}
                {metrics.monthDeltaPct}%
              </span>
            ) : (
              <span className="text-slate-400">本月共 {metrics.monthRevCount} 筆收款</span>
            )}
            <ArrowUpRight size={13} className="text-slate-300 group-hover:text-[#8e5b46] shrink-0 transition-colors" />
          </div>
        </button>

        {/* KPI 3: 今日門市進度 */}
        <button
          type="button"
          onClick={() => onNavigateTab?.('frontdesk')}
          className="text-left bg-white rounded-2xl p-4 sm:p-5 border border-stone-200/80 hover:border-[#e3b5a1] shadow-[0_6px_22px_-12px_rgba(11,22,40,0.16)] transition-all group flex flex-col justify-between gap-2"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-[11px] font-bold tracking-wider text-slate-500">今日門市進度</span>
            <UserCheck size={15} className="text-[#192039] shrink-0" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-lg sm:text-2xl font-black text-[#192039] tabular-nums tracking-tight">
              {metrics.todayActiveAppts.length}
            </span>
            <span className="text-xs font-bold text-slate-400">筆預約</span>
          </div>
          <div className="space-y-1.5 w-full">
            <div className="h-1.5 rounded-full bg-stone-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#9aa486] to-[#e3b5a1] transition-all duration-500"
                style={{ width: `${metrics.progressPct}%` }}
              />
            </div>
            <div className="text-[10px] sm:text-[11px] font-bold text-slate-400 tabular-nums truncate">
              報到 {metrics.checkedInCount} · 待到 {metrics.pendingCheckinCount} · 完成 {metrics.completedCount}
            </div>
          </div>
        </button>

        {/* KPI 4: 今日日結狀態 */}
        <button
          type="button"
          onClick={() => onOpenDailyClosing?.()}
          className="text-left bg-white rounded-2xl p-4 sm:p-5 border border-stone-200/80 hover:border-[#e3b5a1] shadow-[0_6px_22px_-12px_rgba(11,22,40,0.16)] transition-all group flex flex-col justify-between gap-2"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-[11px] font-bold tracking-wider text-slate-500">今日日結狀態</span>
            <ShieldCheck
              size={15}
              className={closingData ? 'text-[#9aa486] shrink-0' : 'text-[#8e5b46] shrink-0'}
            />
          </div>
          <div className="flex items-center gap-2">
            {!todayClosing.loaded ? (
              <span className="text-base sm:text-lg font-black text-slate-300">同步中...</span>
            ) : closingData ? (
              <span className="text-lg sm:text-2xl font-black text-[#475437] tracking-tight">
                已封存
              </span>
            ) : (
              <span className="text-lg sm:text-2xl font-black text-[#8e5b46] tracking-tight">
                尚未日結
              </span>
            )}
          </div>
          <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-bold text-slate-400 tabular-nums">
            {closingData ? (
              <span className="truncate">
                {closingData.closedBy || '管理員'} · {formatClosedTime(closingData.closedAt)}
              </span>
            ) : (
              <span className="truncate">
                待帳 {metrics.missingBillingCount} · 待紀錄 {metrics.missingRecordCount}
              </span>
            )}
            <ArrowUpRight size={13} className="text-slate-300 group-hover:text-[#8e5b46] shrink-0 transition-colors" />
          </div>
        </button>
      </section>

      {/* 3. 四組預設收合的鑽取面板（乾淨克制、需要細節一點即開） */}
      <section className="space-y-3">
        {/* Panel A: 營運異常與待辦雷達 */}
        <div className="bg-white rounded-2xl border border-stone-200/80 shadow-[0_4px_18px_-12px_rgba(11,22,40,0.12)] overflow-hidden">
          <button
            type="button"
            onClick={() => setIsAlertsOpen((prev) => !prev)}
            aria-expanded={isAlertsOpen}
            className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#faf9f6] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center border shrink-0 ${
                  metrics.totalAlertCount > 0
                    ? 'bg-[#faf2ed] border-[#e3b5a1]/60 text-[#8e5b46]'
                    : 'bg-[#f4f6f1] border-[#9aa486]/40 text-[#556045]'
                }`}
              >
                {metrics.totalAlertCount > 0 ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-black text-[#192039]">營運異常與待辦雷達</div>
                <div className="text-[11px] font-semibold text-slate-500 tabular-nums">
                  {metrics.totalAlertCount > 0
                    ? `共 ${metrics.totalAlertCount} 項建議留意（回饋、帳務、提醒與候補）`
                    : '所有關鍵指標目前皆為正常狀態'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-black tabular-nums ${
                  metrics.totalAlertCount > 0
                    ? metrics.lowFeedbackCount > 0
                      ? 'bg-rose-500 text-white'
                      : 'bg-[#192039] text-[#e3b5a1]'
                    : 'bg-[#9aa486]/20 text-[#475437]'
                }`}
              >
                {metrics.totalAlertCount > 0 ? `${metrics.totalAlertCount} 項` : '全數正常'}
              </span>
              <ChevronDown
                size={16}
                className={`text-slate-400 transition-transform duration-200 ${
                  isAlertsOpen ? 'rotate-180 text-[#192039]' : ''
                }`}
              />
            </div>
          </button>

          {isAlertsOpen && (
            <div className="px-4 sm:px-5 pb-4 pt-2 border-t border-stone-200/70 divide-y divide-stone-100">
              {alertRows.map((row) => {
                const active = row.count > 0;
                const badgeCls = !active
                  ? 'bg-stone-100 text-slate-400'
                  : row.tone === 'rose'
                    ? 'bg-rose-500 text-white'
                    : row.tone === 'amber'
                      ? 'bg-amber-100 text-amber-800 border border-amber-200'
                      : row.tone === 'champagne'
                        ? 'bg-[#e3b5a1]/35 text-[#7c5340]'
                        : 'bg-[#9aa486]/20 text-[#475437]';
                return (
                  <div key={row.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-black tabular-nums shrink-0 ${badgeCls}`}>
                        {row.count}
                      </span>
                      <span className={`text-xs sm:text-sm font-bold truncate ${active ? 'text-[#192039]' : 'text-slate-400'}`}>
                        {row.label}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={row.onClick}
                      className="shrink-0 px-3 py-1.5 rounded-lg bg-[#faf9f6] hover:bg-[#e3b5a1]/25 border border-stone-200/80 text-[11px] font-bold text-[#192039] transition-colors"
                    >
                      {row.actionLabel}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Panel B: 顧問當班與本月戰況 */}
        <div className="bg-white rounded-2xl border border-stone-200/80 shadow-[0_4px_18px_-12px_rgba(11,22,40,0.12)] overflow-hidden">
          <button
            type="button"
            onClick={() => setIsTeamOpen((prev) => !prev)}
            aria-expanded={isTeamOpen}
            className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#faf9f6] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#faf9f6] border border-stone-200/80 flex items-center justify-center shrink-0">
                <Users size={16} className="text-[#192039]" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-black text-[#192039]">顧問當班與本月戰況</div>
                <div className="text-[11px] font-semibold text-slate-500 tabular-nums">
                  今日當班 {metrics.scheduledAdvisorCount} 位 · 排班產能 {metrics.utilizationPct}%
                </div>
              </div>
            </div>
            <ChevronDown
              size={16}
              className={`text-slate-400 shrink-0 transition-transform duration-200 ${
                isTeamOpen ? 'rotate-180 text-[#192039]' : ''
              }`}
            />
          </button>

          {isTeamOpen && (
            <div className="px-4 sm:px-5 pb-4 pt-3 border-t border-stone-200/70 grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {metrics.teamBoard.length === 0 ? (
                <p className="text-xs font-bold text-slate-400 py-4 text-center md:col-span-2">
                  尚無顧問團隊資料
                </p>
              ) : (
                metrics.teamBoard.map((adv) => (
                  <div
                    key={adv.id}
                    className="rounded-xl border border-stone-200/80 bg-[#faf9f6] px-3.5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            adv.isOnDuty ? 'bg-[#9aa486]' : 'bg-stone-300'
                          }`}
                        />
                        <span className="text-xs sm:text-sm font-black text-[#192039] truncate">
                          {adv.name}
                        </span>
                      </div>
                      <div className="text-[11px] font-semibold text-slate-500 tabular-nums truncate pl-4">
                        {adv.isOnDuty ? `當班：${adv.shiftText}` : '今日休假'}
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <div className="text-xs font-black text-[#192039]">
                        今日 {adv.todayArrived}/{adv.todayCount} 筆
                      </div>
                      <div className="text-[11px] font-bold text-[#8e5b46]">
                        本月 {formatMoney(adv.monthRev)}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Panel C: 今日預約行程時間軸 */}
        <div className="bg-white rounded-2xl border border-stone-200/80 shadow-[0_4px_18px_-12px_rgba(11,22,40,0.12)] overflow-hidden">
          <button
            type="button"
            onClick={() => setIsTimelineOpen((prev) => !prev)}
            aria-expanded={isTimelineOpen}
            className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#faf9f6] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#faf9f6] border border-stone-200/80 flex items-center justify-center shrink-0">
                <Clock size={16} className="text-[#8e5b46]" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-black text-[#192039]">今日預約行程時間軸</div>
                <div className="text-[11px] font-semibold text-slate-500 tabular-nums truncate">
                  {metrics.nextUpcomingAppt
                    ? `共 ${metrics.todayActiveAppts.length} 筆 · 下一位 ${metrics.nextUpcomingAppt.exactDisplayTime || metrics.nextUpcomingAppt.timeSlots?.[0] || ''} ${metrics.nextUpcomingAppt.name}`
                    : metrics.todayActiveAppts.length > 0
                      ? `共 ${metrics.todayActiveAppts.length} 筆（今日預約已全數完成）`
                      : '今日尚無有效預約'}
                </div>
              </div>
            </div>
            <ChevronDown
              size={16}
              className={`text-slate-400 shrink-0 transition-transform duration-200 ${
                isTimelineOpen ? 'rotate-180 text-[#192039]' : ''
              }`}
            />
          </button>

          {isTimelineOpen && (
            <div className="px-4 sm:px-5 pb-4 pt-2 border-t border-stone-200/70 space-y-2 max-h-80 overflow-y-auto custom-scrollbar">
              {metrics.todayActiveAppts.length === 0 ? (
                <p className="text-xs font-bold text-slate-400 py-6 text-center">
                  今日暫無安排預約行程
                </p>
              ) : (
                metrics.todayActiveAppts.map((appt) => {
                  const statusTone =
                    appt.status === '已完成'
                      ? 'bg-[#9aa486]/20 text-[#475437]'
                      : appt.status === '已報到'
                        ? 'bg-[#e3b5a1]/35 text-[#7c5340]'
                        : 'bg-stone-100 text-slate-600';
                  const statusLabel =
                    appt.status === '已完成'
                      ? '已完成'
                      : appt.status === '已報到'
                        ? '已報到'
                        : '待到店';
                  return (
                    <div
                      key={appt.id}
                      className="rounded-xl border border-stone-200/75 bg-[#faf9f6] px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-black text-[#192039] tabular-nums">
                            {appt.exactDisplayTime || appt.timeSlots?.[0] || '未定'}
                          </span>
                          <span className="text-xs sm:text-sm font-bold text-[#192039] truncate">
                            {appt.name}
                          </span>
                          <span className="text-[11px] font-semibold text-slate-400 truncate">
                            {appt.advisorName}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {appt.serviceType || '運動恢復服務'}
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${statusTone}`}>
                        {statusLabel}
                      </span>
                    </div>
                  );
                })
              )}
              <button
                type="button"
                onClick={() => onNavigateTab?.('frontdesk')}
                className="w-full mt-2 py-2 rounded-xl bg-[#192039] hover:bg-[#12182b] text-[#e3b5a1] text-xs font-black transition-colors"
              >
                前往全店報到／改期管理
              </button>
            </div>
          )}
        </div>

        {/* Panel D: 全站管理捷徑與安全摘要 */}
        <div className="bg-white rounded-2xl border border-stone-200/80 shadow-[0_4px_18px_-12px_rgba(11,22,40,0.12)] overflow-hidden">
          <button
            type="button"
            onClick={() => setIsModulesOpen((prev) => !prev)}
            aria-expanded={isModulesOpen}
            className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#faf9f6] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#faf9f6] border border-stone-200/80 flex items-center justify-center shrink-0">
                <Settings size={16} className="text-[#192039]" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-black text-[#192039]">全站管理捷徑與安全摘要</div>
                <div className="text-[11px] font-semibold text-slate-500 tabular-nums">
                  前台開放顧問 {activeAdvisorCount}/{teamMembers.length} 位 · 已綁定報到平板 {boundKioskCount} 台
                </div>
              </div>
            </div>
            <ChevronDown
              size={16}
              className={`text-slate-400 shrink-0 transition-transform duration-200 ${
                isModulesOpen ? 'rotate-180 text-[#192039]' : ''
              }`}
            />
          </button>

          {isModulesOpen && (
            <div className="px-4 sm:px-5 pb-4 pt-3 border-t border-stone-200/70 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {moduleShortcuts.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.onClick}
                    className="p-3 rounded-xl bg-[#faf9f6] hover:bg-[#192039] border border-stone-200/80 hover:border-[#192039] text-[#192039] hover:text-[#e3b5a1] transition-all flex items-center gap-2 text-left group"
                  >
                    <Icon size={15} className="text-[#8e5b46] group-hover:text-[#e3b5a1] shrink-0 transition-colors" />
                    <span className="text-xs font-bold truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {showBriefingCard && (
        <Suspense fallback={null}>
          <ExecutiveBriefingCardModal
            open={showBriefingCard}
            onClose={() => setShowBriefingCard(false)}
            clock={clock}
            metrics={metrics}
            closingData={closingData}
            currentUser={currentUser}
          />
        </Suspense>
      )}
    </div>
  );
}
