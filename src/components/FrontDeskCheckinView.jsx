import { useMemo, useState } from 'react';
import {
  UserCheck,
  Search,
  Calendar,
  CalendarPlus,
  Clock,
  Edit2,
  Trash,
  QrCode,
  FileText,
  RotateCcw,
  CheckCircle2,
  Phone,
  Ticket,
  Link2,
  X,
  Sparkles
} from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { confirmDialog, showToast } from '../utils/uiFeedback';
import {
  getLocalDateStr,
  getDayLabel,
  normalizeContact,
  formatClientContactDisplay,
  getContactTypeMeta,
  isMemberCodeId,
  copyToClipboard,
  compareSlots,
  CONCIERGE_TAG_OPTIONS,
  toggleConciergeTagList,
  resolveConciergeTagLabels
} from '../utils/shared';
import {
  getAppointmentDurationMinutes,
  isAppointmentExtraTime,
  buildIntakeUrl
} from '../utils/bookingSlots';
import { maskClientPhone } from '../utils/deviceRegistry';
import { isTestClientRecord } from '../utils/testClients';

const getOffsetDateStr = (baseMs, offsetDays) => {
  const d = new Date(baseMs);
  d.setDate(d.getDate() + offsetDays);
  return getLocalDateStr(d);
};

export default function FrontDeskCheckinView({
  currentUser = null,
  canOperateAllStore = false,
  maskPhone = false,
  appointments = [],
  teamMembers = [],
  customerByNormPhone = {},
  isUpdatingStatus = false,
  handleUpdateApptStatus,
  handleOpenEditModal,
  handleOpenHistoryModal,
  onOpenQrModal,
  onOpenNewBooking
}) {
  const [nowMs] = useState(() => Date.now());
  const todayStr = useMemo(() => getLocalDateStr(new Date(nowMs)), [nowMs]);
  const tomorrowStr = useMemo(() => getOffsetDateStr(nowMs, 1), [nowMs]);
  const plus7Str = useMemo(() => getOffsetDateStr(nowMs, 7), [nowMs]);

  const [searchQuery, setSearchQuery] = useState('');
  const [dateRange, setDateRange] = useState('today'); // 'today' | 'tomorrow' | 'week' | 'upcoming' | 'custom'
  const [customDate, setCustomDate] = useState(todayStr);
  const [selectedAdvisor, setSelectedAdvisor] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'pending' | 'checked_in' | 'done'
  const [expandedConciergeApptId, setExpandedConciergeApptId] = useState(null);
  const [conciergeDraft, setConciergeDraft] = useState({ tags: [], note: '' });
  const [isSavingConcierge, setIsSavingConcierge] = useState(false);

  const handleToggleConciergeEditor = (appt, cust) => {
    if (expandedConciergeApptId === appt.id) {
      setExpandedConciergeApptId(null);
      return;
    }
    setConciergeDraft({
      tags: Array.isArray(cust?.conciergeTags) ? [...cust.conciergeTags] : [],
      note: cust?.conciergeNote || ''
    });
    setExpandedConciergeApptId(appt.id);
  };

  const handleSaveConcierge = async (appt, cust, normPhone) => {
    if (!normPhone || isSavingConcierge) return;
    setIsSavingConcierge(true);
    try {
      const targetId = cust?.id || normPhone;
      await setDoc(
        doc(db, 'customers', targetId),
        {
          name: cust?.name || appt.name || '',
          phone: normPhone,
          conciergeTags: Array.isArray(conciergeDraft.tags) ? conciergeDraft.tags : [],
          conciergeNote: (conciergeDraft.note || '').trim(),
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );
      setExpandedConciergeApptId(null);
      showToast('✨ 已同步儲存貴賓禮賓偏好', 'success');
    } catch (err) {
      showToast('儲存禮賓偏好失敗：' + err.message, 'error');
    } finally {
      setIsSavingConcierge(false);
    }
  };

  const bookableAdvisors = useMemo(
    () => teamMembers.filter((m) => m.role !== 'staff'),
    [teamMembers]
  );

  // Scope appointments by permission: CEO/admin/staff see all-store; regular advisor sees own clients only
  const scopedAppointments = useMemo(() => {
    if (canOperateAllStore) return appointments;
    if (!currentUser?.id) return [];
    return appointments.filter((a) => a.advisorId === currentUser.id);
  }, [appointments, canOperateAllStore, currentUser]);

  // Today's summary stats
  const todayStats = useMemo(() => {
    const todayActive = scopedAppointments.filter(
      (a) => a.date === todayStr && a.status !== '已取消'
    );
    const pending = todayActive.filter(
      (a) => a.status !== '已報到' && a.status !== '已完成'
    ).length;
    const checkedIn = todayActive.filter((a) => a.status === '已報到').length;
    const done = todayActive.filter((a) => a.status === '已完成').length;
    return {
      total: todayActive.length,
      pending,
      checkedIn,
      done
    };
  }, [scopedAppointments, todayStr]);

  // Filtered & sorted appointments
  const filteredAppointments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const normQ = normalizeContact(q);

    return scopedAppointments
      .filter((appt) => {
        if (!appt.date || appt.status === '已取消') return false;

        if (canOperateAllStore && selectedAdvisor !== 'all' && appt.advisorId !== selectedAdvisor) {
          return false;
        }

        if (statusFilter === 'pending') {
          if (appt.status === '已報到' || appt.status === '已完成') return false;
        } else if (statusFilter === 'checked_in') {
          if (appt.status !== '已報到') return false;
        } else if (statusFilter === 'done') {
          if (appt.status !== '已完成') return false;
        }

        if (q) {
          // When searching by name/phone/advisor, search today + all upcoming dates automatically
          // (or custom date if user explicitly chose custom)
          if (dateRange === 'custom') {
            if (appt.date !== customDate) return false;
          } else if (appt.date < todayStr) {
            return false;
          }
          const nameHit = (appt.name || '').toLowerCase().includes(q);
          const phoneHit =
            (appt.phone || '').toLowerCase().includes(q) ||
            (normQ && normalizeContact(appt.phone || '').includes(normQ));
          const advisorHit = (appt.advisorName || '').toLowerCase().includes(q);
          const serviceHit = (appt.serviceType || '').toLowerCase().includes(q);
          return nameHit || phoneHit || advisorHit || serviceHit;
        }

        if (dateRange === 'today') return appt.date === todayStr;
        if (dateRange === 'tomorrow') return appt.date === tomorrowStr;
        if (dateRange === 'week') return appt.date >= todayStr && appt.date <= plus7Str;
        if (dateRange === 'upcoming') return appt.date >= todayStr;
        if (dateRange === 'custom') return appt.date === customDate;
        return true;
      })
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        const timeA = a.timeSlots?.[0] || a.exactDisplayTime || '';
        const timeB = b.timeSlots?.[0] || b.exactDisplayTime || '';
        return compareSlots(timeA, timeB);
      });
  }, [
    scopedAppointments,
    canOperateAllStore,
    searchQuery,
    dateRange,
    customDate,
    selectedAdvisor,
    statusFilter,
    todayStr,
    tomorrowStr,
    plus7Str
  ]);

  const showDateBadge = Boolean(searchQuery.trim()) || dateRange === 'week' || dateRange === 'upcoming';

  return (
    <div className="space-y-5 p-4 sm:p-6 animate-fade-up">
      {/* Header & Quick Stats */}
      <div className="brand-card-surface text-white rounded-2xl p-5 border border-[#e3b5a1]/25 shadow-[0_14px_36px_-12px_rgba(11,22,40,0.55)] relative overflow-hidden">
        <img
          src="/logo.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none absolute -right-8 -bottom-10 w-44 h-44 object-contain opacity-[0.06]"
        />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4">
          <div>
            <p className="text-[11px] font-bold tracking-[0.2em] text-[#e3b5a1]/85 uppercase">
              {canOperateAllStore ? 'Front Desk · 全店櫃檯協作' : 'My Clients · 個人個案接待'}
            </p>
            <h3 className="text-lg sm:text-xl font-black tracking-tight flex items-center gap-2 mt-0.5">
              <UserCheck size={20} className="text-[#e3b5a1]" />
              {canOperateAllStore ? '全店個案報到／修改預約時間' : '我的個案報到／修改預約時間'}
            </h3>
            <p className="text-xs text-slate-300/85 mt-1">
              {canOperateAllStore
                ? '可即時搜尋全店所有顧問的個案，一鍵代客報到、調整預約時間或改派顧問。'
                : '快速搜尋您名下的今日與未來個案，一鍵幫客戶報到、調整預約時間或補傳行前評估連結。'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-center">
            {onOpenNewBooking && (
              <button
                type="button"
                onClick={onOpenNewBooking}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#e3b5a1] hover:bg-[#d9a690] text-[#0b1628] text-xs font-black shadow-sm transition-colors"
              >
                <CalendarPlus size={15} />
                + 內部代客預約
              </button>
            )}
            {onOpenQrModal && (
              <button
                type="button"
                onClick={onOpenQrModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-[#e3b5a1]/35 text-[#e3b5a1] text-xs font-bold transition-colors"
              >
                <QrCode size={15} />
                店內報到 QR 立牌
              </button>
            )}
          </div>
        </div>
        <div className="brand-hairline w-full relative z-10 opacity-85" />

        <div className="relative z-10 grid grid-cols-3 gap-2.5 sm:gap-3 pt-4">
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setDateRange('today');
              setStatusFilter('pending');
            }}
            className="text-left bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 rounded-xl px-3.5 py-2.5 transition-colors"
          >
            <div className="text-[11px] font-bold text-amber-200/90">今日待報到</div>
            <div className="text-xl sm:text-2xl font-black text-white tabular-nums mt-0.5">
              {todayStats.pending}
              <span className="text-xs font-bold text-slate-400 ml-1">位</span>
            </div>
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setDateRange('today');
              setStatusFilter('checked_in');
            }}
            className="text-left bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 rounded-xl px-3.5 py-2.5 transition-colors"
          >
            <div className="text-[11px] font-bold text-sky-200/90">今日已報到</div>
            <div className="text-xl sm:text-2xl font-black text-white tabular-nums mt-0.5">
              {todayStats.checkedIn}
              <span className="text-xs font-bold text-slate-400 ml-1">位</span>
            </div>
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setDateRange('today');
              setStatusFilter('all');
            }}
            className="text-left bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 rounded-xl px-3.5 py-2.5 transition-colors"
          >
            <div className="text-[11px] font-bold text-[#e3b5a1]/90">今日總預約</div>
            <div className="text-xl sm:text-2xl font-black text-white tabular-nums mt-0.5">
              {todayStats.total}
              <span className="text-xs font-bold text-slate-400 ml-1">筆</span>
            </div>
          </button>
        </div>
      </div>

      {/* Search & Filter Controls */}
      <div className="bg-white rounded-2xl border border-stone-200/80 p-4 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.06)] space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                canOperateAllStore
                  ? '輸入客戶姓名、手機號碼或顧問姓名，即時搜尋全店今日與未來預約...'
                  : '輸入客戶姓名或手機號碼，即時搜尋您名下的今日與未來預約...'
              }
              className="w-full pl-10 pr-9 py-2.5 bg-[#f6f5f0] border border-stone-200/80 rounded-xl text-sm font-bold text-[#192039] placeholder:font-normal placeholder:text-slate-400 outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-[#192039] hover:bg-stone-200/60"
                title="清除搜尋"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {canOperateAllStore && (
            <select
              value={selectedAdvisor}
              onChange={(e) => setSelectedAdvisor(e.target.value)}
              className="px-3.5 py-2.5 bg-[#f6f5f0] border border-stone-200/80 rounded-xl text-sm font-bold text-[#192039] outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1] sm:w-44"
            >
              <option value="all">👥 全部顧問</option>
              {bookableAdvisors.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
          {/* Date Range Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'today', label: '今日' },
              { id: 'tomorrow', label: '明日' },
              { id: 'week', label: '未來 7 天' },
              { id: 'upcoming', label: '全部未來' }
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setDateRange(item.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  dateRange === item.id
                    ? 'bg-[#192039] text-[#e3b5a1] shadow-sm'
                    : 'bg-[#f6f5f0] text-slate-600 hover:bg-stone-200/70'
                }`}
              >
                {item.label}
              </button>
            ))}
            <label
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer border transition-all ${
                dateRange === 'custom'
                  ? 'bg-[#192039] text-[#e3b5a1] border-[#192039]'
                  : 'bg-[#f6f5f0] text-slate-600 border-stone-200/80 hover:border-[#e3b5a1]'
              }`}
            >
              <Calendar size={13} />
              <input
                type="date"
                value={customDate}
                onChange={(e) => {
                  setCustomDate(e.target.value);
                  setDateRange('custom');
                }}
                className="bg-transparent outline-none text-xs font-bold tabular-nums cursor-pointer"
                aria-label="指定查詢日期"
              />
            </label>
          </div>

          {/* Status Filter Pills */}
          <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-xl border border-stone-200/70">
            {[
              { id: 'all', label: '全部狀態' },
              { id: 'pending', label: '待報到' },
              { id: 'checked_in', label: '已報到' },
              { id: 'done', label: '已完成' }
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                  statusFilter === st.id
                    ? 'bg-white text-[#192039] shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {searchQuery.trim() && (
          <p className="text-[11px] font-bold text-[#5c674c] bg-[#f4f7f0] border border-[#9aa486]/35 rounded-xl px-3 py-1.5">
            🔎 關鍵字搜尋中：自動比對「今日起所有未來預約」，共找到 {filteredAppointments.length} 筆符合項目。
          </p>
        )}
      </div>

      {/* Appointment List */}
      {filteredAppointments.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-stone-300 p-10 text-center space-y-2">
          <p className="text-sm font-bold text-slate-600">
            目前條件下沒有符合的預約資料
          </p>
          <p className="text-xs text-slate-400">
            可切換上方日期範圍，或直接輸入客戶姓名／手機搜尋未來預約進行改期。
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredAppointments.map((appt) => {
            const normPhone = normalizeContact(appt.phone || '');
            const cust = customerByNormPhone[normPhone];
            const remainingSessions = Number(cust?.remainingSessions) || 0;
            const isLineBound = Boolean(cust?.lineUserId);
            const conciergeItems = resolveConciergeTagLabels(cust?.conciergeTags);
            const conciergeNote = (cust?.conciergeNote || '').trim();
            const isConciergeExpanded = expandedConciergeApptId === appt.id;
            const dur = getAppointmentDurationMinutes(appt);
            const hasExtra = isAppointmentExtraTime(appt);
            const isCheckedIn = appt.status === '已報到';
            const isDone = appt.status === '已完成';
            const isFirstTimePendingIntake =
              (appt.isFirstTime === 'yes' || appt.customerType === '首次評估') &&
              !appt.intakeCompleted &&
              !isDone;
            const dayInfo = getDayLabel(appt.date);

            const statusBadge = isDone
              ? { text: '✓ 已完成', cls: 'bg-[#eef2e8] text-[#4a5738] border-[#9aa486]/45' }
              : isCheckedIn
                ? { text: '📍 已到店報到', cls: 'bg-blue-50 text-blue-700 border-blue-200/90' }
                : { text: '⏳ 待報到', cls: 'bg-amber-50 text-amber-800 border-amber-200/90' };

            return (
              <div
                key={appt.id}
                className={`bg-white rounded-2xl border p-4 transition-all shadow-[0_4px_16px_-6px_rgba(11,22,40,0.14)] ${
                  isCheckedIn
                    ? 'border-blue-300 bg-gradient-to-r from-blue-50/40 to-white'
                    : isDone
                      ? 'border-stone-300/80 opacity-80'
                      : 'border-stone-300/90 hover:border-[#e3b5a1]'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
                  {/* Left: Time + Client Info */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0">
                    {/* Time Block */}
                    <div className="shrink-0 sm:w-36 px-3 py-2 rounded-xl bg-[#f6f5f0] border border-stone-200/80 text-center">
                      {showDateBadge && (
                        <div className="text-[11px] font-black text-[#6f7b5b] tabular-nums mb-0.5">
                          {dayInfo.date} (週{dayInfo.weekday})
                        </div>
                      )}
                      <div className="text-sm font-black text-[#192039] tabular-nums flex items-center justify-center gap-1">
                        <Clock size={13} className="text-[#9aa486] shrink-0" />
                        <span>{appt.exactDisplayTime || appt.timeSlots?.[0] || '未指定'}</span>
                      </div>
                      <div className="text-[11px] font-bold text-slate-500 tabular-nums mt-0.5">
                        {dur} 分鐘{hasExtra ? '・含加時' : ''}
                      </div>
                    </div>

                    {/* Client Details */}
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-black text-[#192039]">
                          {appt.name || '未命名客戶'}
                        </span>
                        {isTestClientRecord(appt) && (
                          <span className="bg-amber-100 text-amber-900 border border-amber-300/80 text-[10px] font-black px-1.5 py-0.5 rounded">
                            測試
                          </span>
                        )}
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${statusBadge.cls}`}
                        >
                          {statusBadge.text}
                        </span>
                        {(appt.isNewClient ||
                          appt.isFirstTime === 'yes' ||
                          appt.customerType === '首次評估') && (
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#faf2ed] text-[#8e5b46] border border-[#e3b5a1]">
                            ✨ 新客
                          </span>
                        )}
                        {(() => {
                          const meta = getContactTypeMeta(appt.phone);
                          const badgeText = appt.noPhone && !meta.badge ? '🪪 無手機會員號' : meta.badge;
                          if (!badgeText) return null;
                          return (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#f2ede3] text-[#192039] border border-stone-300">
                              {badgeText}
                            </span>
                          );
                        })()}
                        {isFirstTimePendingIntake && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300/80">
                            未填行前表
                          </span>
                        )}
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#192039]/5 text-[#192039] border border-stone-200/80">
                          顧問：{appt.advisorName || appt.advisorId || '未指定'}
                        </span>
                        {remainingSessions > 0 && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200/80 inline-flex items-center gap-1 tabular-nums">
                            <Ticket size={11} /> 剩 {remainingSessions} 堂
                          </span>
                        )}
                        {isLineBound && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-[#057a35] border border-[#06C755]/30">
                            LINE 已綁定
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        {appt.phone && (
                          isMemberCodeId(appt.phone) ? (
                            <span className="inline-flex items-center gap-1 font-bold text-[#192039] tabular-nums">
                              {formatClientContactDisplay(appt.phone)}
                            </span>
                          ) : (
                            <a
                              href={`tel:${normPhone || appt.phone}`}
                              className="inline-flex items-center gap-1 font-bold text-slate-700 hover:text-[#192039] tabular-nums"
                            >
                              <Phone size={12} className="text-[#9aa486]" />
                              {maskPhone
                                ? maskClientPhone(appt.phone)
                                : formatClientContactDisplay(appt.phone)}
                            </a>
                          )
                        )}
                        {appt.guardianPhone && (
                          <a
                            href={`tel:${appt.guardianPhone}`}
                            className="inline-flex items-center gap-1 font-bold text-[#7c5340] hover:text-[#192039] tabular-nums"
                          >
                            家屬{appt.guardianName ? `（${appt.guardianName}）` : ''}：
                            {maskPhone
                              ? maskClientPhone(appt.guardianPhone)
                              : formatClientContactDisplay(appt.guardianPhone)}
                          </a>
                        )}
                        <span className="font-bold text-slate-500">
                          {appt.serviceType || '運動恢復調理'}
                        </span>
                        {Array.isArray(appt.bodyParts) && appt.bodyParts.length > 0 && (
                          <span className="text-[#5c674c] font-bold">
                            部位：{appt.bodyParts.join('、')}
                          </span>
                        )}
                      </div>

                      {(conciergeItems.length > 0 || conciergeNote) && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="inline-flex items-center gap-1 text-[11px] font-black text-[#8e5b46]">
                            <Sparkles size={11} className="text-[#c58e75]" />
                            禮賓款待：
                          </span>
                          {conciergeItems.map((item) => (
                            <span
                              key={item.id}
                              className="px-2 py-0.5 rounded-full bg-[#0b1628] text-[#e3b5a1] text-[10px] font-bold"
                            >
                              {item.shortLabel || item.label}
                            </span>
                          ))}
                          {conciergeNote && (
                            <span className="text-[11px] text-stone-600 font-semibold">
                              {conciergeNote}
                            </span>
                          )}
                        </div>
                      )}

                      {appt.needs && (
                        <p className="text-xs text-slate-500 line-clamp-2 whitespace-pre-line">
                          備註：{appt.needs}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right: Front-Desk Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-stone-100">
                    {!isCheckedIn && !isDone && (
                      <button
                        type="button"
                        disabled={isUpdatingStatus}
                        onClick={() => handleUpdateApptStatus(appt, '已報到')}
                        className="px-4 py-2 rounded-xl bg-[#0b1628] hover:bg-[#192039] text-[#e3b5a1] disabled:opacity-50 text-xs font-black inline-flex items-center gap-1.5 shadow-sm transition-all active:scale-[0.98]"
                      >
                        📍 代客報到
                      </button>
                    )}

                    {normPhone && (
                      <button
                        type="button"
                        onClick={() => handleToggleConciergeEditor(appt, cust)}
                        className={`px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1 transition-all ${
                          isConciergeExpanded
                            ? 'bg-[#0b1628] text-[#e3b5a1] border-[#0b1628]'
                            : 'bg-[#faf8f4] hover:bg-[#f3ece4] text-[#8e5b46] border-[#e3b5a1]/55'
                        }`}
                        title="快速設定此貴賓的力道、加毯、飲水等接待偏好"
                      >
                        <Sparkles size={12} /> 禮賓偏好
                      </button>
                    )}

                    {isFirstTimePendingIntake && (
                      <button
                        type="button"
                        onClick={async () => {
                          const url = buildIntakeUrl({
                            name: appt.name || '',
                            phone: normPhone || appt.phone || '',
                            bodyParts: appt.bodyParts,
                            painLevel: appt.painLevel,
                            needs: appt.needs
                          });
                          const ok = await copyToClipboard(url);
                          if (ok) {
                            showToast('已複製專屬行前評估連結，可直接貼到 LINE 傳給客戶！', 'success');
                          }
                        }}
                        className="px-3 py-2 rounded-xl bg-[#f4f7f0] hover:bg-[#e8eee0] text-[#4a5738] border border-[#9aa486]/45 text-xs font-bold inline-flex items-center gap-1 transition-all"
                        title="複製已預填姓名與手機的行前評估連結"
                      >
                        <Link2 size={13} /> 複製行前連結
                      </button>
                    )}

                    {isCheckedIn && (
                      <>
                        <button
                          type="button"
                          disabled={isUpdatingStatus}
                          onClick={() => handleUpdateApptStatus(appt, '已完成')}
                          className="px-3.5 py-2 rounded-xl bg-[#9aa486] hover:bg-[#879273] text-white disabled:opacity-50 text-xs font-black inline-flex items-center gap-1 shadow-sm transition-all"
                        >
                          <CheckCircle2 size={13} /> 標記完成
                        </button>
                        <button
                          type="button"
                          disabled={isUpdatingStatus}
                          onClick={() => handleUpdateApptStatus(appt, '已預約')}
                          className="px-2.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-slate-600 disabled:opacity-50 text-xs font-bold inline-flex items-center gap-1 transition-all"
                          title="不小心誤按報到時，可恢復為待報到狀態"
                        >
                          <RotateCcw size={12} /> 復原報到
                        </button>
                      </>
                    )}

                    {!isDone && (
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(appt)}
                        className="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-500 text-amber-800 hover:text-white border border-amber-200/90 text-xs font-black inline-flex items-center gap-1.5 shadow-sm transition-all"
                      >
                        <Edit2 size={13} /> 修改預約時間
                      </button>
                    )}

                    {handleOpenHistoryModal && appt.phone && (
                      <button
                        type="button"
                        onClick={() => handleOpenHistoryModal(appt.phone)}
                        className="px-3 py-2 rounded-xl bg-[#f6f5f0] hover:bg-stone-200/70 text-slate-700 border border-stone-200/80 text-xs font-bold inline-flex items-center gap-1 transition-all"
                        title="查看與編輯客戶備註"
                      >
                        <FileText size={13} /> 備註
                      </button>
                    )}

                    {!isDone && (
                      <button
                        type="button"
                        disabled={isUpdatingStatus}
                        onClick={async () => {
                          if (
                            await confirmDialog(
                              `確定要取消 ${appt.name} (${appt.date} ${appt.exactDisplayTime || ''}) 的預約嗎？`
                            )
                          ) {
                            handleUpdateApptStatus(appt, '已取消');
                          }
                        }}
                        className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-500 text-rose-600 hover:text-white border border-rose-200/80 disabled:opacity-50 text-xs font-bold inline-flex items-center gap-1 transition-all"
                      >
                        <Trash size={12} /> 取消
                      </button>
                    )}
                  </div>
                </div>

                {isConciergeExpanded && normPhone && (
                  <div className="mt-3 pt-3 border-t border-[#e3b5a1]/35 bg-[#faf8f4]/80 -mx-4 -mb-4 px-4 pb-4 rounded-b-2xl space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {CONCIERGE_TAG_OPTIONS.map((opt) => {
                        const active = conciergeDraft.tags.includes(opt.id);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={isSavingConcierge}
                            onClick={() =>
                              setConciergeDraft((prev) => ({
                                ...prev,
                                tags: toggleConciergeTagList(prev.tags, opt.id)
                              }))
                            }
                            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all ${
                              active
                                ? 'bg-[#0b1628] text-[#e3b5a1] border-[#0b1628]'
                                : 'bg-white text-stone-600 border-stone-200/90 hover:border-[#e3b5a1]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        maxLength={120}
                        disabled={isSavingConcierge}
                        value={conciergeDraft.note}
                        onChange={(e) =>
                          setConciergeDraft((prev) => ({ ...prev, note: e.target.value }))
                        }
                        placeholder="選填席位與款待細節（例如：偏好靠內側、結束後溫水）"
                        className="flex-1 px-3 py-2 bg-white border border-stone-200/90 rounded-xl text-xs font-medium text-[#192039] outline-none focus:ring-2 focus:ring-[#e3b5a1]"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setExpandedConciergeApptId(null)}
                          className="px-3 py-2 rounded-xl bg-white border border-stone-200 text-xs font-bold text-slate-600 hover:bg-stone-100"
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          disabled={isSavingConcierge}
                          onClick={() => handleSaveConcierge(appt, cust, normPhone)}
                          className="px-4 py-2 rounded-xl bg-[#0b1628] hover:bg-[#192039] text-[#e3b5a1] text-xs font-black disabled:opacity-50 transition-colors"
                        >
                          {isSavingConcierge ? '儲存中...' : '儲存偏好'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
