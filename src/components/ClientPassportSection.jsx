import { showToast, confirmDialog } from '../utils/uiFeedback';
import { useState, useEffect } from 'react';
import {
  Calendar,
  CalendarPlus,
  Ticket,
  Sparkles,
  CheckCircle2,
  ExternalLink,
  Clock,
  MapPin,
  Download,
  RefreshCw,
  XCircle,
  SearchX,
  Users,
  Lock
} from 'lucide-react';
import {
  doc,
  getDoc,
  collection,
  query,
  where,
  getDocs,
  updateDoc,
  deleteField
} from 'firebase/firestore';
import { signInAnonymously } from 'firebase/auth';
import { db, auth } from '../config/firebase';
import {
  normalizeContact,
  getLocalDateStr,
  generateGoogleCalendarLink,
  exportSingleClientApptToIcs,
  getHoursUntilAppt
} from '../utils/shared';
import { buildIntakeUrl, getAppointmentDurationMinutes } from '../utils/bookingSlots';
import { sendWebhook } from '../utils/webhook';
import { logAuditEvent } from '../utils/audit';
import {
  maskClientPhone,
  maskClientName,
  isPassportNameMatch
} from '../utils/deviceRegistry';
import LineBindCard from './LineBindCard';
import ClientRescheduleModal from './ClientRescheduleModal';
import PwaInstallPrompt from './PwaInstallPrompt';

const maskPhone = maskClientPhone;

const resolveValidClientName = (candidates, normPhone) => {
  for (const candidate of candidates) {
    const clean = String(candidate || '').trim();
    if (!clean) continue;
    const normCand = normalizeContact(clean);
    if (normCand && (normCand === normPhone || /^0?9\d{8}$/.test(normCand) || /^\d{7,}$/.test(normCand))) {
      continue;
    }
    return clean;
  }
  return '';
};

export default function ClientPassportSection({
  searchPhone,
  verifyName = '',
  clientAppts = [],
  onClientApptsChange,
  schedules = [],
  appointments = [],
  next28Days = [],
  studioConfig,
  customerByNormPhone,
  isBoundOverride,
  onRebookNow,
  onGoToBooking
}) {
  const [activeTab, setActiveTab] = useState('appts');
  const [logScope, setLogScope] = useState('shared'); // 'shared' | 'self'
  const [isUnbindingLine, setIsUnbindingLine] = useState(false);
  const [passportData, setPassportData] = useState({
    phone: '',
    customer: null,
    sharedHolder: null,
    familyMembers: [],
    homeworks: [],
    recordsCount: 0,
    loading: false
  });
  const [confirmingId, setConfirmingId] = useState('');
  const [cancellingId, setCancellingId] = useState('');
  const [reschedulingAppt, setReschedulingAppt] = useState(null);
  const [localConfirmedIds, setLocalConfirmedIds] = useState({});

  const normPhone = normalizeContact(searchPhone || clientAppts?.[0]?.phone || '');
  const todayStr = getLocalDateStr();

  useEffect(() => {
    if (!normPhone) return undefined;
    let cancelled = false;

    const loadPassport = async () => {
      setPassportData((prev) => ({ ...prev, loading: true }));
      try {
        if (!auth.currentUser) {
          await signInAnonymously(auth);
        }

        const [custSnap, recSnap, familySnap] = await Promise.all([
          getDoc(doc(db, 'customers', normPhone)),
          getDocs(query(collection(db, 'medical_records'), where('phone', '==', normPhone))),
          getDocs(
            query(collection(db, 'customers'), where('sharedPackageHolderPhone', '==', normPhone))
          )
        ]);

        if (cancelled) return;

        const cust = custSnap.exists() ? { id: custSnap.id, ...custSnap.data() } : null;
        const familyList = familySnap.docs
          .filter((d) => d.id !== normPhone)
          .map((d) => {
            const fd = d.data() || {};
            return {
              id: d.id,
              name: fd.name || '家人'
            };
          });

        let holder = null;
        const holderPhone = normalizeContact(cust?.sharedPackageHolderPhone || '');
        if (holderPhone && holderPhone !== normPhone) {
          try {
            const hSnap = await getDoc(doc(db, 'customers', holderPhone));
            if (hSnap.exists()) {
              holder = { id: hSnap.id, ...hSnap.data() };
            }
          } catch {
            // ignore shared holder error
          }
        }

        const hwList = recSnap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((r) => r.homework && String(r.homework).trim() !== '')
          .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
          .map((r) => ({
            id: r.id,
            date: r.date || '',
            advisorName: r.advisorName || '專屬顧問',
            homework: String(r.homework).trim()
          }));

        if (!cancelled) {
          setPassportData({
            phone: normPhone,
            customer: cust,
            sharedHolder: holder,
            familyMembers: familyList,
            homeworks: hwList,
            recordsCount: recSnap.size,
            loading: false
          });
        }
      } catch {
        if (!cancelled) {
          setPassportData((prev) => ({
            ...prev,
            phone: normPhone,
            customer: null,
            sharedHolder: null,
            familyMembers: [],
            homeworks: [],
            recordsCount: 0,
            loading: false
          }));
        }
      }
    };

    loadPassport();
    return () => {
      cancelled = true;
    };
  }, [normPhone]);

  const handleConfirmAttendanceWeb = async (appt) => {
    if (!appt?.id || confirmingId) return;
    setConfirmingId(appt.id);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      await updateDoc(doc(db, 'appointments', appt.id), {
        clientConfirmed: true,
        clientConfirmedAt: new Date().toISOString()
      });
      setLocalConfirmedIds((prev) => ({ ...prev, [appt.id]: true }));
    } catch (err) {
      showToast('確認出席失敗，請稍後再試：' + err.message);
    } finally {
      setConfirmingId('');
    }
  };

  const handleClientRescheduled = (apptId, patch) => {
    onClientApptsChange?.((prev) =>
      prev.map((a) => (a.id === apptId ? { ...a, ...patch } : a))
    );
  };

  const handleClientCancelAppt = async (appt) => {
    if (!appt?.id || cancellingId) return;
    const ok = await confirmDialog(
      `確定要取消 ${appt.date} ${appt.exactDisplayTime || ''} 的「${appt.serviceType || '預約'}」嗎？\n取消後時段將立即釋出給其他貴賓。`
    );
    if (!ok) return;

    setCancellingId(appt.id);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      const nowIso = new Date().toISOString();
      await updateDoc(doc(db, 'appointments', appt.id), {
        status: '已取消',
        cancelledBy: 'client_self',
        cancelledAt: nowIso
      });
      sendWebhook({
        action: 'cancel',
        cancelledBy: 'client_self',
        appointmentId: appt.id,
        advisorId: appt.advisorId || '',
        advisorName: appt.advisorName || '',
        calendarId: '',
        name: appt.name,
        date: appt.date,
        time: appt.gasTime || appt.exactDisplayTime || '',
        service: appt.serviceType || ''
      });
      onClientApptsChange?.((prev) =>
        prev.map((a) => (a.id === appt.id ? { ...a, status: '已取消' } : a))
      );
      showToast('✅ 已完成自助取消，時段已釋出。', 'success');
    } catch (err) {
      showToast('取消失敗，請稍後再試或聯繫官方 LINE：' + err.message, 'error');
    } finally {
      setCancellingId('');
    }
  };

  const isCurrentPhoneLoaded = passportData.phone === normPhone && !passportData.loading;
  const cust =
    passportData.phone === normPhone
      ? passportData.customer
      : customerByNormPhone?.[normPhone] || null;
  const holder = passportData.phone === normPhone ? passportData.sharedHolder : null;
  const familyMembers = passportData.phone === normPhone ? passportData.familyMembers : [];
  const homeworks = passportData.phone === normPhone ? passportData.homeworks : [];

  const ownRemaining = Number(cust?.remainingSessions || 0);
  const ownTotal = Number(cust?.totalSessions || 0);
  const holderRemaining = Number(holder?.remainingSessions || 0);
  const holderTotal = Number(holder?.totalSessions || 0);

  const ownPackageLogs = Array.isArray(cust?.packageLogs)
    ? [...cust.packageLogs].reverse()
    : [];
  const holderPackageLogs = Array.isArray(holder?.packageLogs)
    ? [...holder.packageLogs].reverse()
    : [];
  const effectiveLogScope = holder ? logScope : 'self';
  const displayedPackageLogs =
    holder && effectiveLogScope === 'shared' ? holderPackageLogs : ownPackageLogs;

  const upcomingFirstTimeAppt = clientAppts.find(
    (a) =>
      a.date >= todayStr &&
      a.status === 'confirmed' &&
      !a.intakeCompleted &&
      !cust?.signature &&
      (a.isFirstTime === 'yes' || a.customerType === '首次評估')
  );
  const trackingIntakeUrl = upcomingFirstTimeAppt
    ? buildIntakeUrl({
        name: upcomingFirstTimeAppt.name || cust?.name || '',
        phone: normPhone,
        bodyParts: upcomingFirstTimeAppt.bodyParts,
        painLevel: upcomingFirstTimeAppt.painLevel,
        needs: upcomingFirstTimeAppt.needs
      })
    : '';

  const latestValidAppt =
    clientAppts.find((a) => a.status !== '已取消') || null;
  const validOwnerName = resolveValidClientName(
    [cust?.name, clientAppts?.[0]?.name, latestValidAppt?.name],
    normPhone
  );
  const triggerRebookNow = () => {
    if (!onRebookNow) return;
    onRebookNow({
      name: validOwnerName,
      phone: normPhone,
      lastDuration: latestValidAppt ? getAppointmentDurationMinutes(latestValidAppt) : 60,
      lastBodyParts: Array.isArray(latestValidAppt?.bodyParts) ? latestValidAppt.bodyParts : []
    });
  };

  const getLogTypeLabel = (type) => {
    if (type === 'deposit' || type === 'deposit_add') {
      return { text: '儲值入帳', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    }
    if (type === 'service_checkout') {
      return { text: '現場結帳', cls: 'bg-teal-50 text-teal-700 border-teal-200' };
    }
    if (type === 'family_deduct') {
      return { text: '家人共用扣堂', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    }
    if (type === 'refund_deduct') {
      return { text: '取消回沖', cls: 'bg-blue-50 text-blue-700 border-blue-200' };
    }
    return { text: '服務核銷', cls: 'bg-[#f6f5f0] text-[#192039] border-stone-200' };
  };

  if (!isCurrentPhoneLoaded) {
    return (
      <div className="bg-[#faf9f6] border border-stone-200/80 rounded-2xl p-8 text-center space-y-2 animate-pulse">
        <p className="text-sm font-black text-[#192039]">正在查詢您的預約與運動恢復護照...</p>
        <p className="text-xs text-slate-400 tabular-nums">門號：{normPhone}</p>
      </div>
    );
  }

  const hasAnyRecord = Boolean(
    cust ||
      clientAppts.length > 0 ||
      passportData.recordsCount > 0 ||
      familyMembers.length > 0
  );

  const handleClientUnbindLine = async () => {
    if (!normPhone || isUnbindingLine) return;
    const ok = await confirmDialog(
      '確定要解除此門號的官方 LINE 預約提醒綁定嗎？\n解除後將停止預約前一日 13:30 的 LINE 自動提醒，您日後仍可隨時重新傳送「綁定 + 手機號碼」再次啟用。'
    );
    if (!ok) return;
    setIsUnbindingLine(true);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      await updateDoc(doc(db, 'customers', normPhone), {
        lineUserId: deleteField(),
        lineBoundAt: deleteField()
      });
      setPassportData((prev) => ({
        ...prev,
        customer: prev.customer ? { ...prev.customer, lineUserId: '', lineBoundAt: '' } : prev.customer
      }));
      logAuditEvent(db, {
        actorId: 'client_self',
        actorName: validOwnerName || maskPhone(normPhone),
        action: 'client_unbind_line_oa',
        target: maskPhone(normPhone),
        detail: `客戶自助於護照解除官方 LINE 綁定 (${maskPhone(normPhone)})`
      });
      showToast('🔓 已解除此門號的官方 LINE 預約提醒綁定！', 'success');
    } catch (err) {
      showToast('解除綁定失敗，請稍後再試或聯繫官方 LINE：' + err.message, 'error');
    } finally {
      setIsUnbindingLine(false);
    }
  };

  if (!hasAnyRecord) {
    return (
      <div className="bg-[#faf9f6] border border-stone-200/90 rounded-2xl p-7 sm:p-8 text-center space-y-4 animate-fade-up">
        <div className="w-12 h-12 rounded-2xl bg-[#192039]/8 border border-stone-200/80 text-[#192039] flex items-center justify-center mx-auto">
          <SearchX size={24} className="text-[#9aa486]" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-base sm:text-lg font-black text-[#192039]">
            查無此門號的預約或會員紀錄
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
            資料庫中找不到門號{' '}
            <span className="font-black text-[#192039] tabular-nums">{maskPhone(normPhone)}</span>{' '}
            的預約或套票紀錄。請確認手機號碼是否輸入正確；若您是第一次來訪，歡迎立即線上預約！
          </p>
        </div>
        {onGoToBooking && (
          <div className="pt-1">
            <button
              type="button"
              onClick={onGoToBooking}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#192039] hover:bg-[#232d48] text-[#e3b5a1] text-sm font-black shadow-sm transition-colors"
            >
              <CalendarPlus size={16} /> 前往線上預約
            </button>
          </div>
        )}
      </div>
    );
  }

  const needsNameVerification = Boolean(
    studioConfig?.requirePassportNameVerify !== false && validOwnerName
  );
  const isVerified = !needsNameVerification || isPassportNameMatch(verifyName, validOwnerName);

  if (!isVerified) {
    return (
      <div className="bg-[#faf9f6] border border-[#e3b5a1]/70 rounded-2xl p-6 sm:p-8 text-center space-y-3.5 animate-fade-up">
        <div className="w-12 h-12 rounded-2xl bg-[#192039] text-[#e3b5a1] flex items-center justify-center mx-auto shadow-sm">
          <Lock size={22} />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-base sm:text-lg font-black text-[#192039]">
            個資保護驗證
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
            為保護您的個人資料與預約隱私，請於上方同時輸入與預約相符的{' '}
            <strong className="text-[#192039]">姓名（或姓氏）</strong>
            再點擊「開啟護照」。
          </p>
          {verifyName.trim() !== '' && (
            <p className="text-xs font-bold text-rose-600 pt-1">
              輸入的姓名與此門號紀錄不相符，請重新確認後再試。
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* 數位護照精品標頭卡（名片黑金波紋＋Logo 浮水印） */}
      <div className="relative overflow-hidden brand-card-surface text-white rounded-[26px] p-5 sm:p-6 shadow-[0_20px_48px_-14px_rgba(11,22,40,0.65)] border border-[#e3b5a1]/35">
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute -right-8 -top-6 w-44 h-44 sm:w-52 sm:h-52 rounded-full bg-white/[0.025] border border-[#e3b5a1]/10 flex items-center justify-center"
        >
          <img
            src="/logo.png"
            alt=""
            className="w-32 h-32 sm:w-36 sm:h-36 object-contain opacity-[0.09]"
          />
        </div>

        <div className="relative space-y-1.5">
          <p className="text-[10px] sm:text-[11px] font-bold tracking-[0.26em] text-[#e3b5a1]/90 uppercase">
            Smart Recovery Passport
          </p>
          <h3 className="text-2xl sm:text-[26px] font-black tracking-tight text-white leading-snug">
            {validOwnerName ? `Hi，${validOwnerName}` : 'Hi，智理夥伴'}
          </h3>
          <div className="brand-hairline w-36 my-2" />
          <p className="text-xs text-white/65 font-medium tabular-nums">
            {validOwnerName ? '您的專屬運動恢復護照' : '專屬運動恢復護照'} · {maskPhone(normPhone)}
          </p>
          {!validOwnerName && (
            <p className="text-[11px] text-[#e3b5a1]/80 font-medium pt-0.5">
              🔒 完成首次預約建立姓名後，查詢護照將同步啟用姓名核對保護。
            </p>
          )}
          {(holder || familyMembers.length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
              {holder && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#e3b5a1]/20 border border-[#e3b5a1]/45 text-[#e3b5a1] text-[11px] font-bold">
                  <Users size={11} /> 家人共用卡・主卡：{holder.name ? maskClientName(holder.name) : maskPhone(holder.id)}
                </span>
              )}
              {familyMembers.length > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#9aa486]/25 border border-[#9aa486]/50 text-[#d7e2c5] text-[11px] font-bold">
                  <Users size={11} /> 家人共用主卡・已連動 {familyMembers.length} 位家人
                </span>
              )}
            </div>
          )}
        </div>

        {/* 對稱雙欄：套票狀態 + 預約下一次 */}
        <div
          className={`relative mt-4 grid gap-2.5 items-stretch ${
            onRebookNow ? 'grid-cols-2' : 'grid-cols-1'
          }`}
        >
          <div className="bg-white/[0.07] border border-white/12 rounded-2xl px-3.5 py-2.5 flex flex-col justify-center text-left min-w-0">
            <span className="block text-[10px] font-bold text-[#e3b5a1]/90 tracking-wider truncate">
              {ownTotal > 0 || ownRemaining > 0
                ? '可用套票堂數'
                : holder
                  ? `家人共用主卡 (${holder.name ? maskClientName(holder.name) : maskPhone(holder.id)})`
                  : '目前方案'}
            </span>
            <span className="text-base sm:text-lg font-black text-white tabular-nums mt-0.5 leading-tight">
              {ownTotal > 0 || ownRemaining > 0
                ? `${ownRemaining} / ${ownTotal} 堂`
                : holder
                  ? holderTotal > 0
                    ? `剩 ${holderRemaining} / ${holderTotal} 堂`
                    : `剩 ${holderRemaining} 堂`
                  : '單次預約'}
            </span>
          </div>

          {onRebookNow && (
            <button
              type="button"
              onClick={triggerRebookNow}
              className="rounded-2xl px-3.5 py-2.5 bg-gradient-to-br from-[#e3b5a1] to-[#d6a28c] hover:brightness-105 text-[#192039] font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-[0_8px_20px_-8px_rgba(227,181,161,0.5)] transition-all active:scale-[0.98] whitespace-nowrap"
            >
              <CalendarPlus size={15} className="shrink-0" />
              <span>預約下一次</span>
            </button>
          )}
        </div>

        {/* 3-Tab 護照分頁切換（手機單行不折行） */}
        <div className="relative grid grid-cols-3 gap-1 bg-black/30 p-1 rounded-2xl mt-4 border border-white/[0.08]">
          <button
            type="button"
            onClick={() => setActiveTab('appts')}
            className={`py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap transition-all ${
              activeTab === 'appts'
                ? 'bg-[#e3b5a1] text-[#192039] shadow-sm'
                : 'text-white/70 hover:text-white'
            }`}
          >
            <Calendar size={13} className="shrink-0" />
            <span>預約</span>
            <span className="tabular-nums opacity-80">{clientAppts.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('package')}
            className={`py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap transition-all ${
              activeTab === 'package'
                ? 'bg-[#e3b5a1] text-[#192039] shadow-sm'
                : 'text-white/70 hover:text-white'
            }`}
          >
            <Ticket size={13} className="shrink-0" />
            <span>堂數存摺</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('homework')}
            className={`py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap transition-all ${
              activeTab === 'homework'
                ? 'bg-[#e3b5a1] text-[#192039] shadow-sm'
                : 'text-white/70 hover:text-white'
            }`}
          >
            <Sparkles size={13} className="shrink-0" />
            <span>
              <span className="hidden sm:inline">課後</span>建議
            </span>
            <span className="tabular-nums opacity-80">{homeworks.length}</span>
          </button>
        </div>
      </div>

      <PwaInstallPrompt
        variant="inline"
        appName="智理運動恢復"
        subtitle="加到手機主畫面，一鍵開啟您的專屬堂數護照"
        storageKey="sr_passport_pwa_dismiss_v1"
      />

      {/* 首次行前預填提示 + LINE 選填提醒綁定 */}
      {upcomingFirstTimeAppt && trackingIntakeUrl && (
        <div className="bg-gradient-to-br from-[#faf6f1] via-[#fdf8f3] to-[#f4f7f0] border border-[#e3b5a1] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div className="min-w-0">
            <span className="inline-block text-[11px] font-black bg-[#e3b5a1]/30 text-[#192039] px-2 py-0.5 rounded-full mb-1">
              首次來訪行前預填
            </span>
            <p className="text-sm font-black text-[#192039]">
              到店前可先線上完成行前評估與服務同意書，現場免等待！
            </p>
          </div>
          <a
            href={trackingIntakeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 bg-[#192039] hover:bg-[#232d48] text-[#e3b5a1] px-4 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors"
          >
            <span>📝 預填行前評估表</span>
            <ExternalLink size={15} />
          </a>
        </div>
      )}

      <LineBindCard
        phone={normPhone}
        studioConfig={studioConfig}
        customerByNormPhone={customerByNormPhone}
        isBoundOverride={cust ? Boolean(cust.lineUserId) : isBoundOverride}
        compact
        inStoreNote="📍 預約當日請於抵達店內現場後掃描櫃檯立牌完成 3 秒報到"
        onUnbind={handleClientUnbindLine}
        isUnbinding={isUnbindingLine}
      />

      {/* Tab 1: 預約行程 */}
      {activeTab === 'appts' && (
        <div className="space-y-3.5">
          {clientAppts.length === 0 ? (
            <p className="text-center text-slate-400 py-10 text-sm font-bold">
              目前尚無預約行程紀錄
            </p>
          ) : (
            clientAppts.map((appt, idx) => {
              const isConfirmedAttend = Boolean(appt.clientConfirmed || localConfirmedIds[appt.id]);
              const isUpcoming = appt.date >= todayStr && appt.status === 'confirmed';
              return (
                <div
                  key={appt.id || idx}
                  className="bg-white border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-[#192039] text-lg tabular-nums">
                        {appt.date}
                      </span>
                      <span
                        className={`text-xs px-2.5 py-0.5 rounded-lg font-bold ${
                          appt.status === 'confirmed'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200/70'
                            : appt.status === '已報到'
                              ? 'bg-[#eef5ec] text-[#3d6b47] border border-[#9aa486]/50'
                              : appt.status === '已完成'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                                : 'bg-rose-50 text-rose-700 border border-rose-200/70'
                        }`}
                      >
                        {appt.status === 'confirmed' ? '保留中' : appt.status}
                      </span>
                      {isConfirmedAttend && (
                        <span className="text-xs px-2.5 py-0.5 rounded-lg font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          💚 已確認出席
                        </span>
                      )}
                    </div>
                    <p className="text-base text-slate-700 font-bold tabular-nums">
                      {appt.exactDisplayTime} | {appt.serviceType}
                    </p>
                    <p className="text-xs text-slate-500 font-semibold">
                      負責顧問：{appt.advisorName}
                    </p>
                  </div>

                  {isUpcoming && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {!isConfirmedAttend && (
                        <button
                          type="button"
                          disabled={confirmingId === appt.id}
                          onClick={() => handleConfirmAttendanceWeb(appt)}
                          className="text-xs sm:text-sm bg-[#192039] hover:bg-[#232d48] text-[#e3b5a1] px-3.5 py-2.5 rounded-xl font-bold transition-colors flex items-center gap-1.5 shadow-sm disabled:opacity-60"
                        >
                          <CheckCircle2 size={15} />
                          <span>{confirmingId === appt.id ? '確認中...' : '確認準時出席'}</span>
                        </button>
                      )}
                      <a
                        href={generateGoogleCalendarLink(
                          appt.date,
                          appt.exactDisplayTime,
                          appt.serviceType,
                          appt.advisorName
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs sm:text-sm bg-[#f6f5f0] border border-stone-200/80 text-[#192039] px-3 py-2.5 rounded-xl font-bold hover:bg-stone-200/70 transition-colors"
                      >
                        + Google 行事曆
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          const mapsUrl = (studioConfig?.studioMapsUrl || '').trim() || 'https://www.google.com/maps/search/?api=1&query=智理運動恢復';
                          const ok = exportSingleClientApptToIcs({
                            name: appt.name,
                            date: appt.date,
                            time: appt.exactDisplayTime,
                            service: appt.serviceType,
                            advisor: appt.advisorName,
                            mapsUrl
                          });
                          if (ok) {
                            showToast('✅ 已下載 .ics 行事曆檔，點擊即可加入 iPhone 行事曆！', 'success');
                          }
                        }}
                        className="text-xs sm:text-sm bg-[#f6f5f0] border border-stone-200/80 text-[#192039] px-3 py-2.5 rounded-xl font-bold hover:bg-stone-200/70 transition-colors inline-flex items-center gap-1"
                      >
                        <Download size={14} /> .ics
                      </button>
                      <a
                        href={(studioConfig?.studioMapsUrl || '').trim() || 'https://www.google.com/maps/search/?api=1&query=智理運動恢復'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs sm:text-sm bg-[#eef5ec] border border-[#9aa486]/50 text-[#3d6b47] px-3 py-2.5 rounded-xl font-bold hover:bg-[#e1eedd] transition-colors inline-flex items-center gap-1"
                      >
                        <MapPin size={14} /> 路線導航
                      </a>
                      {studioConfig?.allowClientSelfReschedule !== false &&
                      getHoursUntilAppt(appt) > (Number(studioConfig?.selfRescheduleMinHours) || 24) ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setReschedulingAppt(appt)}
                            className="text-xs sm:text-sm bg-[#faf6f1] border border-[#e3b5a1] text-[#7c5340] px-3 py-2.5 rounded-xl font-bold hover:bg-[#e3b5a1]/25 transition-colors inline-flex items-center gap-1"
                          >
                            <RefreshCw size={14} /> 自助改期
                          </button>
                          <button
                            type="button"
                            disabled={cancellingId === appt.id}
                            onClick={() => handleClientCancelAppt(appt)}
                            className="text-xs sm:text-sm bg-rose-50 border border-rose-200 text-rose-600 px-3 py-2.5 rounded-xl font-bold hover:bg-rose-100 transition-colors inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <XCircle size={14} /> {cancellingId === appt.id ? '取消中...' : '自助取消'}
                          </button>
                        </>
                      ) : (
                        <a
                          href={studioConfig?.lineOaInviteUrl || 'https://lin.ee/SaYoB3y'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2 rounded-xl font-bold hover:bg-amber-100 transition-colors inline-flex items-center gap-1"
                        >
                          {studioConfig?.allowClientSelfReschedule === false
                            ? '改期／取消請洽官方 LINE'
                            : `${Number(studioConfig?.selfRescheduleMinHours) || 24} 小時內改期／取消請洽官方 LINE`}
                        </a>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Tab 2: 套票堂數存摺 */}
      {activeTab === 'package' && (
        <div className="bg-[#faf9f6] border border-stone-200/80 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200/80 pb-3.5">
            <div>
              <h4 className="font-black text-[#192039] text-base">套票堂數核銷與儲值紀錄</h4>
              <p className="text-xs text-slate-500 mt-0.5">
                公開透明呈現每一次儲值與家人共用核銷明細
              </p>
            </div>
            {holder && (
              <div className="inline-flex bg-stone-200/75 p-1 rounded-xl border border-stone-200/80">
                <button
                  type="button"
                  onClick={() => setLogScope('shared')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    effectiveLogScope === 'shared'
                      ? 'bg-[#192039] text-[#e3b5a1] shadow-xs'
                      : 'text-slate-600 hover:text-[#192039]'
                  }`}
                >
                  共用主卡明細 ({holderPackageLogs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLogScope('self')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    effectiveLogScope === 'self'
                      ? 'bg-[#192039] text-[#e3b5a1] shadow-xs'
                      : 'text-slate-600 hover:text-[#192039]'
                  }`}
                >
                  個人紀錄 ({ownPackageLogs.length})
                </button>
              </div>
            )}
          </div>

          {/* 家人共用套票總覽卡（主卡／副卡皆可見） */}
          {(holder || familyMembers.length > 0) && (
            <div className="bg-gradient-to-br from-[#faf6f1] via-white to-[#f4f7f0] border border-[#e3b5a1]/70 rounded-xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-black text-[#192039]">
                  <Users size={14} className="text-[#9aa486]" />
                  {holder ? '家人共用套票（副卡視角）' : '家人共用套票（主卡視角）'}
                </span>
                {holder && (
                  <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-[#192039] text-[#e3b5a1] tabular-nums">
                    主卡剩餘 {holderRemaining} / {holderTotal} 堂
                  </span>
                )}
              </div>

              {holder && (
                <p className="text-xs text-slate-600 leading-relaxed">
                  您目前與主卡 <strong className="text-[#192039]">{holder.name ? maskClientName(holder.name) : maskPhone(holder.id)}</strong>（{maskPhone(holder.id)}）共用套票堂數；下方可即時查閱主卡儲值與全家人共同核銷紀錄。
                </p>
              )}

              {familyMembers.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs text-slate-600">
                    以下 <strong className="text-[#192039]">{familyMembers.length} 位家人</strong> 已綁定共用您的套票堂數：
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {familyMembers.map((fm) => (
                      <span
                        key={fm.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-stone-200/90 text-xs font-bold text-[#192039] tabular-nums"
                      >
                        👤 {maskClientName(fm.name) || '家人'}（{maskPhone(fm.id)}）
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {displayedPackageLogs.length === 0 ? (
            <p className="text-center text-slate-400 py-8 text-sm font-bold">
              目前尚無套票儲值或扣堂明細
            </p>
          ) : (
            <div className="space-y-2.5">
              {displayedPackageLogs.map((log, i) => {
                const badge = getLogTypeLabel(log.type);
                const showUserBadge = Boolean(
                  log.targetName &&
                    (log.type === 'family_deduct' ||
                      holder ||
                      familyMembers.length > 0)
                );
                return (
                  <div
                    key={`${log.date}-${log.time}-${i}`}
                    className="bg-white border border-stone-200/80 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${badge.cls}`}>
                          {badge.text}
                        </span>
                        {showUserBadge && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#f4f7f0] text-[#4a5738] border border-[#9aa486]/40">
                            使用人：{log.targetName}
                          </span>
                        )}
                        <span className="text-xs font-bold text-[#192039] tabular-nums">
                          {log.date} {log.time || ''}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 font-semibold">
                        {log.serviceType || '運動恢復調理'}
                        {log.advisorName ? ` · 顧問 ${log.advisorName}` : ''}
                        {log.type === 'family_deduct' && log.holderName
                          ? `（主卡：${log.holderName}）`
                          : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-black text-[#192039] bg-[#f6f5f0] px-2.5 py-1 rounded-lg border border-stone-200/80 tabular-nums">
                        結餘 {log.remainingAfter ?? '-'} 堂
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: 課後居家建議小卡 */}
      {activeTab === 'homework' && (
        <div className="space-y-3.5">
          {passportData.loading ? (
            <p className="text-center text-slate-400 py-8 text-sm font-bold">載入課後建議中...</p>
          ) : homeworks.length === 0 ? (
            <div className="bg-[#faf9f6] border border-dashed border-stone-300/80 rounded-2xl p-8 text-center">
              <p className="text-sm font-bold text-slate-500">目前尚無課後居家建議小卡</p>
              <p className="text-xs text-slate-400 mt-1">
                每次完成運動恢復服務後，顧問為您設計的日常動作與保養建議將自動顯示於此！
              </p>
            </div>
          ) : (
            <>
              {homeworks.map((hw) => (
                <div
                  key={hw.id}
                  className="bg-white border border-stone-200/80 rounded-2xl p-5 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] space-y-2.5 relative overflow-hidden"
                >
                  <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#9aa486]" />
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 text-xs font-black bg-[#192039] text-[#e3b5a1] px-3 py-1 rounded-lg tabular-nums">
                      <Clock size={12} /> {hw.date}
                    </span>
                    <span className="text-xs font-bold text-slate-500 bg-[#f6f5f0] px-2.5 py-1 rounded-lg border border-stone-200/80">
                      顧問：{hw.advisorName}
                    </span>
                  </div>
                  <p className="text-sm text-[#192039] leading-relaxed whitespace-pre-line font-medium pt-1">
                    {hw.homework}
                  </p>
                </div>
              ))}
              {onRebookNow && (
                <button
                  type="button"
                  onClick={triggerRebookNow}
                  className="w-full py-3.5 px-4 rounded-2xl bg-[#192039] hover:bg-[#232d48] text-[#e3b5a1] text-sm font-black flex items-center justify-center gap-2 shadow-sm transition-colors"
                >
                  <CalendarPlus size={16} /> 依課後建議預約下次保養
                </button>
              )}
            </>
          )}
        </div>
      )}
      <div className="rounded-xl bg-[#f6f5f0] border border-stone-200/80 px-3.5 py-2.5 text-[11px] font-medium text-slate-500 text-center leading-relaxed">
        🔒 智理運動恢復依《個人資料保護法》保護您的預約與服務紀錄，僅供預約聯繫與恢復服務使用。
      </div>
      {reschedulingAppt && (
        <ClientRescheduleModal
          appt={reschedulingAppt}
          schedules={schedules}
          appointments={appointments}
          next28Days={next28Days}
          onClose={() => setReschedulingAppt(null)}
          onRescheduled={handleClientRescheduled}
        />
      )}
    </div>
  );
}
