import { useState, useMemo, useRef, useEffect } from 'react';
import {
  Bell, BellRing, BellOff, Activity, FileWarning, CalendarPlus,
  XCircle, ClipboardCheck, CheckCheck, Trash2, ExternalLink, MessageCircle, Check
} from 'lucide-react';
import {
  SUITE_URLS,
  normalizeContact,
  getLocalDateStr,
  copyToClipboard,
  buildTomorrowReminderText
} from '../utils/shared';

export default function NotificationBell({
  currentUser,
  isBossOrAdmin,
  appointments,
  customers,
  realtimeEvents,
  onMarkAllRead,
  onClearEvents,
  pushEnabled,
  onTogglePush,
  onToggleReminded
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [copiedReminderId, setCopiedReminderId] = useState('');
  const containerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const tomorrowStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return getLocalDateStr(d);
  }, []);

  // Persistent actionable alert 0: Tomorrow's appointments not yet reminded
  const tomorrowUnreminded = useMemo(() => {
    return (appointments || [])
      .filter((a) => {
        if (a.date !== tomorrowStr) return false;
        if (a.status === '已取消' || a.status === '已完成' || a.isReminded) return false;
        if (!isBossOrAdmin && currentUser?.id && a.advisorId !== currentUser.id) return false;
        return true;
      })
      .sort((a, b) =>
        (a.exactDisplayTime || a.timeSlots?.[0] || '').localeCompare(
          b.exactDisplayTime || b.timeSlots?.[0] || ''
        )
      );
  }, [appointments, tomorrowStr, isBossOrAdmin, currentUser]);

  // Persistent actionable alert 1: Pending walk-in/online intakes (hasNewIntake === true)
  const pendingIntakes = useMemo(() => {
    return (customers || []).filter((c) => c.hasNewIntake === true);
  }, [customers]);

  // Persistent actionable alert 2: Completed appointments missing medical records
  const missingRecords = useMemo(() => {
    return (appointments || [])
      .filter((a) => {
        if (a.status !== '已完成' || a.isRecordWritten) return false;
        if (!isBossOrAdmin && currentUser?.id && a.advisorId !== currentUser.id) return false;
        return true;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [appointments, isBossOrAdmin, currentUser]);

  const unreadRealtimeCount = useMemo(
    () => (realtimeEvents || []).filter((e) => !e.read).length,
    [realtimeEvents]
  );

  const totalBadgeCount =
    unreadRealtimeCount + tomorrowUnreminded.length + pendingIntakes.length + missingRecords.length;

  const handleCopyTomorrowFromBell = async (appt) => {
    const normPhone = normalizeContact(appt.phone || '');
    const customer = (customers || []).find(
      (c) => normalizeContact(c.id) === normPhone || normalizeContact(c.phone) === normPhone
    );
    const text = buildTomorrowReminderText(appt, customer);
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedReminderId(appt.id);
      setTimeout(() => setCopiedReminderId(''), 2000);
    }
    if (onToggleReminded) {
      await onToggleReminded(appt, true);
    }
  };

  const buildMedicalUrl = (phone, apptId = '', write = false) => {
    const normPhone = normalizeContact(phone || '');
    let url = `${SUITE_URLS.medical}/?autoLogin=${encodeURIComponent(currentUser?.id || '')}`;
    if (normPhone) url += `&phone=${encodeURIComponent(normPhone)}`;
    if (apptId) url += `&apptId=${encodeURIComponent(apptId)}`;
    if (write) url += '&write=1';
    return url;
  };

  const formatEventTime = (iso) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleTimeString('zh-TW', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      });
    } catch {
      return '';
    }
  };

  if (!currentUser) return null;

  const pushSupported = typeof window !== 'undefined' && 'Notification' in window;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`relative p-2.5 rounded-full border shadow-md transition-all active:scale-95 flex items-center justify-center ${
          isOpen
            ? 'bg-[#e3b5a1] text-[#192039] border-[#e3b5a1]'
            : 'bg-[#151b2b]/90 backdrop-blur-md text-white hover:text-[#e3b5a1] border-white/15'
        }`}
        title="即時通知中心"
        aria-label="即時通知中心"
      >
        {totalBadgeCount > 0 ? <BellRing size={20} className={unreadRealtimeCount > 0 ? 'animate-bounce' : ''} /> : <Bell size={20} />}
        {totalBadgeCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-rose-500 text-white text-[11px] font-black flex items-center justify-center shadow ring-2 ring-[#192039] tabular-nums">
            {totalBadgeCount > 99 ? '99+' : totalBadgeCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-[92vw] max-w-[390px] bg-[#faf9f6] rounded-2xl shadow-[0_12px_32px_-8px_rgba(25,32,57,0.22)] border border-stone-200/80 overflow-hidden z-[120] text-left animate-in fade-in zoom-in-95">
          {/* Header */}
          <div className="bg-[#192039] text-white px-4 py-3.5 flex items-center justify-between gap-2 border-b border-[#e3b5a1]/20">
            <div className="flex items-center gap-2">
              <Bell size={18} className="text-[#e3b5a1]" />
              <span className="font-black text-sm tracking-wide">即時跨系統通知中心</span>
              {totalBadgeCount > 0 && (
                <span className="text-[11px] bg-[#e3b5a1] text-[#192039] px-2 py-0.5 rounded-full font-black tabular-nums">
                  {totalBadgeCount}
                </span>
              )}
            </div>

            {pushSupported && (
              <button
                type="button"
                onClick={onTogglePush}
                className={`text-[11px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 border transition-colors ${
                  pushEnabled
                    ? 'bg-[#9aa486]/25 text-[#d9e2c9] border-[#9aa486]/50 hover:bg-[#9aa486]/35'
                    : 'bg-white/10 text-white/75 border-white/15 hover:bg-white/20'
                }`}
                title="開啟或關閉瀏覽器桌面推播通知"
              >
                {pushEnabled ? <BellRing size={12} /> : <BellOff size={12} />}
                {pushEnabled ? '推播已開' : '開啟推播'}
              </button>
            )}
          </div>

          <div className="max-h-[70vh] overflow-y-auto divide-y divide-stone-200/70 custom-scrollbar">
            {/* Section 0: Tomorrow's Unreminded Appointments */}
            {tomorrowUnreminded.length > 0 && (
              <div className="p-3.5 bg-[#f6f5f0]/80">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-black text-[#192039] uppercase tracking-wider flex items-center gap-1 tabular-nums">
                    🔔 明日待提醒個案 ({tomorrowUnreminded.length})
                  </span>
                  <span className="text-[10px] font-bold text-slate-400 tabular-nums">{tomorrowStr}</span>
                </div>
                <div className="space-y-1.5">
                  {tomorrowUnreminded.slice(0, 6).map((appt) => {
                    const isCopied = copiedReminderId === appt.id;
                    return (
                      <div
                        key={appt.id}
                        className="p-2.5 rounded-xl bg-white border border-stone-200/80 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-xs text-[#192039] truncate">
                            <span className="tabular-nums text-[#9b664f] mr-1">
                              {appt.exactDisplayTime || appt.timeSlots?.[0] || ''}
                            </span>
                            {appt.name}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {appt.serviceType || '一般服務'} {appt.advisorName ? `· ${appt.advisorName}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyTomorrowFromBell(appt)}
                          className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors ${
                            isCopied
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#192039] hover:bg-[#242e52] text-[#e3b5a1]'
                          }`}
                        >
                          {isCopied ? <Check size={12} /> : <MessageCircle size={12} />}
                          {isCopied ? '已複製' : '複製提醒'}
                        </button>
                      </div>
                    );
                  })}
                  {tomorrowUnreminded.length > 6 && (
                    <p className="text-[11px] text-center text-slate-400 font-bold pt-1">
                      還有 {tomorrowUnreminded.length - 6} 位待提醒，請見預約戰情室上方卡片
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Section 1: Real-time Events */}
            <div className="p-3.5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-black text-[#192039] uppercase tracking-wider tabular-nums">
                  ⚡ 即時動態 ({(realtimeEvents || []).length})
                </span>
                {(realtimeEvents || []).length > 0 && (
                  <div className="flex items-center gap-2">
                    {unreadRealtimeCount > 0 && (
                      <button
                        type="button"
                        onClick={onMarkAllRead}
                        className="text-[11px] font-bold text-[#192039] hover:text-[#9aa486] hover:underline flex items-center gap-0.5 transition-colors"
                      >
                        <CheckCheck size={12} /> 全部已讀
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onClearEvents}
                      className="text-[11px] font-bold text-slate-400 hover:text-rose-500 flex items-center gap-0.5 transition-colors"
                    >
                      <Trash2 size={11} /> 清空
                    </button>
                  </div>
                )}
              </div>

              {(!realtimeEvents || realtimeEvents.length === 0) ? (
                <p className="text-xs text-slate-400 py-3 text-center bg-white rounded-xl border border-stone-200/80">
                  目前無新即時事件（有新預約、取消或首次報到填寫時將自動提醒）
                </p>
              ) : (
                <div className="space-y-2">
                  {realtimeEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className={`p-3 rounded-xl border text-xs transition-colors ${
                        ev.read
                          ? 'bg-white border-stone-200/80 text-slate-600'
                          : 'bg-[#f6f5f0] border-[#e3b5a1]/70 text-[#192039] shadow-[0_2px_10px_-4px_rgba(25,32,57,0.08)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-bold">
                          {ev.type === 'new_appt' && <CalendarPlus size={14} className="text-[#9aa486] shrink-0" />}
                          {ev.type === 'cancel_appt' && <XCircle size={14} className="text-rose-500 shrink-0" />}
                          {ev.type === 'new_intake' && <ClipboardCheck size={14} className="text-[#b87b62] shrink-0" />}
                          <span>{ev.title}</span>
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                          {formatEventTime(ev.createdAt)}
                        </span>
                      </div>
                      {ev.body && <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{ev.body}</p>}
                      {ev.phone && (
                        <div className="mt-2">
                          <a
                            href={buildMedicalUrl(ev.phone, ev.apptId || '', ev.type === 'new_intake')}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#192039] bg-white border border-stone-200/80 hover:border-[#192039] px-2.5 py-1 rounded-lg transition-colors"
                          >
                            <Activity size={11} /> 開啟調理紀錄 <ExternalLink size={10} />
                          </a>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Section 2: Persistent Pending Intakes */}
            <div className="p-3.5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-black text-[#9b664f] uppercase tracking-wider flex items-center gap-1 tabular-nums">
                  📝 待處理首次報到表單 ({pendingIntakes.length})
                </span>
              </div>

              {pendingIntakes.length === 0 ? (
                <p className="text-xs text-slate-400 py-2.5 text-center bg-white rounded-xl border border-stone-200/80">
                  目前沒有未檢視的新首次報到表單
                </p>
              ) : (
                <div className="space-y-2">
                  {pendingIntakes.slice(0, 8).map((c) => {
                    const phone = normalizeContact(c.phone || c.id || '');
                    return (
                      <div
                        key={c.id}
                        className="p-2.5 rounded-xl bg-white border border-[#e3b5a1]/60 shadow-[0_2px_10px_-4px_rgba(25,32,57,0.06)] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-xs text-[#192039] truncate">
                            {c.name || '首次報到客戶'}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono truncate tabular-nums">{phone}</div>
                        </div>
                        <a
                          href={buildMedicalUrl(phone)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 text-[11px] font-bold bg-[#192039] text-[#e3b5a1] hover:bg-[#151b2b] px-2.5 py-1.5 rounded-lg flex items-center gap-1 transition-colors"
                        >
                          <Activity size={12} /> 查看服務紀錄
                        </a>
                      </div>
                    );
                  })}
                  {pendingIntakes.length > 8 && (
                    <p className="text-[11px] text-center text-[#9b664f] font-bold tabular-nums">
                      還有 {pendingIntakes.length - 8} 筆待處理首次報到...
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Section 3: Persistent Missing Medical Records */}
            <div className="p-3.5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-black text-rose-600 uppercase tracking-wider flex items-center gap-1 tabular-nums">
                  <FileWarning size={13} /> 已完成待補服務紀錄 ({missingRecords.length})
                </span>
              </div>

              {missingRecords.length === 0 ? (
                <p className="text-xs text-slate-400 py-2.5 text-center bg-white rounded-xl border border-stone-200/80">
                  太棒了！所有已完成預約皆已撰寫服務紀錄 ✨
                </p>
              ) : (
                <div className="space-y-2">
                  {missingRecords.slice(0, 8).map((appt) => (
                    <div
                      key={appt.id}
                      className="p-2.5 rounded-xl bg-white border border-rose-200/80 shadow-[0_2px_10px_-4px_rgba(25,32,57,0.06)] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-[#192039] truncate">
                          {appt.name}
                          <span className="ml-1.5 text-[10px] font-normal text-slate-500">
                            ({appt.advisorName || '顧問'})
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate tabular-nums">
                          {appt.date} {appt.exactDisplayTime || ''} ・ {appt.serviceType || ''}
                        </div>
                      </div>
                      <a
                        href={buildMedicalUrl(appt.phone, appt.id, true)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 text-[11px] font-bold bg-rose-600 hover:bg-rose-700 text-white px-2.5 py-1.5 rounded-lg flex items-center gap-1 transition-colors"
                      >
                        <Activity size={12} /> 補寫服務紀錄
                      </a>
                    </div>
                  ))}
                  {missingRecords.length > 8 && (
                    <p className="text-[11px] text-center text-rose-600 font-bold tabular-nums">
                      還有 {missingRecords.length - 8} 筆待補服務紀錄...
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
