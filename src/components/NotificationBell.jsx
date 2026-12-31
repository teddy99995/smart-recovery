import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell, BellRing, BellOff, Activity, FileWarning, CalendarPlus,
  XCircle, ClipboardCheck, CheckCheck, Trash2, ExternalLink, MessageCircle, Check, X
} from 'lucide-react';
import {
  SUITE_URLS,
  normalizeContact,
  getLocalDateStr,
  copyToClipboard,
  buildTomorrowReminderText,
  compareSlots
} from '../utils/shared';
import { db } from '../config/firebase';
import { openWithSso } from '../utils/sso';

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

  useEffect(() => {
    if (!isOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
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
        compareSlots(
          a.exactDisplayTime || a.timeSlots?.[0] || '',
          b.exactDisplayTime || b.timeSlots?.[0] || ''
        )
      );
  }, [appointments, tomorrowStr, isBossOrAdmin, currentUser]);

  // Persistent actionable alert 1: Pending walk-in/online intakes (hasNewIntake === true)
  const pendingIntakes = useMemo(() => {
    return (customers || []).filter((c) => c.hasNewIntake === true);
  }, [customers]);

  // Persistent actionable alert 2: Completed appointments missing service records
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

  const openMedicalRecord = (phone, apptId = '', write = false) => {
    setIsOpen(false);
    const normPhone = normalizeContact(phone || '');
    openWithSso(db, {
      targetBaseUrl: SUITE_URLS.medical,
      user: currentUser,
      params: { phone: normPhone, apptId, write: write ? '1' : '' }
    });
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
    <div className="relative">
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
        aria-expanded={isOpen}
      >
        {totalBadgeCount > 0 ? <BellRing size={20} className={unreadRealtimeCount > 0 ? 'animate-bounce' : ''} /> : <Bell size={20} />}
        {totalBadgeCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-rose-500 text-white text-[11px] font-black flex items-center justify-center shadow ring-2 ring-[#192039] tabular-nums">
            {totalBadgeCount > 99 ? '99+' : totalBadgeCount}
          </span>
        )}
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="即時跨系統通知中心"
            className="fixed inset-0 z-[260] bg-[#070d18]/85 backdrop-blur-md flex justify-end animate-fade-up"
            onClick={() => setIsOpen(false)}
          >
            <div
              className="w-full sm:max-w-md h-[100dvh] bg-[#e6e0d4] flex flex-col overflow-hidden sm:border-l sm:border-[#e3b5a1]/25 shadow-[-24px_0_60px_rgba(0,0,0,0.55)] text-left"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Full-Screen Notification Center Header */}
              <div className="brand-card-surface text-white px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-4 border-b border-[#e3b5a1]/25 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[#e3b5a1]/15 border border-[#e3b5a1]/35 flex items-center justify-center shrink-0">
                      <Bell size={18} className="text-[#e3b5a1]" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-black text-base tracking-wide truncate">
                          即時跨系統通知中心
                        </span>
                        {totalBadgeCount > 0 && (
                          <span className="text-xs bg-rose-500 text-white px-2 py-0.5 rounded-full font-black tabular-nums shrink-0">
                            {totalBadgeCount}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#e3b5a1]/80 font-semibold mt-0.5">
                        同步彙整明日提醒、即時動態、報到與待補紀錄
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {pushSupported && (
                      <button
                        type="button"
                        onClick={onTogglePush}
                        className={`text-[11px] font-bold px-2.5 py-1.5 rounded-xl flex items-center gap-1 border transition-colors ${
                          pushEnabled
                            ? 'bg-[#9aa486]/25 text-[#d9e2c9] border-[#9aa486]/50 hover:bg-[#9aa486]/35'
                            : 'bg-white/10 text-white/80 border-white/15 hover:bg-white/20'
                        }`}
                        title="開啟或關閉瀏覽器桌面推播通知"
                      >
                        {pushEnabled ? <BellRing size={12} /> : <BellOff size={12} />}
                        <span>{pushEnabled ? '推播開' : '開啟推播'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsOpen(false)}
                      aria-label="關閉通知中心"
                      className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white/85 hover:text-white transition-colors"
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>

                {/* Quick Summary Strip */}
                <div className="grid grid-cols-4 gap-1.5 mt-3.5 pt-3 border-t border-white/10 text-center tabular-nums">
                  <div className="rounded-xl bg-white/[0.06] border border-white/10 py-1.5 px-1">
                    <div className="text-[10px] text-white/60 font-bold">明日提醒</div>
                    <div className="text-sm font-black text-[#e3b5a1]">{tomorrowUnreminded.length}</div>
                  </div>
                  <div className="rounded-xl bg-white/[0.06] border border-white/10 py-1.5 px-1">
                    <div className="text-[10px] text-white/60 font-bold">即時動態</div>
                    <div className="text-sm font-black text-white">{unreadRealtimeCount}</div>
                  </div>
                  <div className="rounded-xl bg-white/[0.06] border border-white/10 py-1.5 px-1">
                    <div className="text-[10px] text-white/60 font-bold">待檢報到</div>
                    <div className="text-sm font-black text-[#dce7c9]">{pendingIntakes.length}</div>
                  </div>
                  <div className="rounded-xl bg-white/[0.06] border border-white/10 py-1.5 px-1">
                    <div className="text-[10px] text-white/60 font-bold">待補紀錄</div>
                    <div className={`text-sm font-black ${missingRecords.length > 0 ? 'text-rose-300' : 'text-white'}`}>
                      {missingRecords.length}
                    </div>
                  </div>
                </div>
              </div>

              {/* Scrollable Notification Feed */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar">
                {/* Section 0: Tomorrow's Unreminded Appointments */}
                {tomorrowUnreminded.length > 0 && (
                  <section className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-xs font-black text-[#192039] tracking-wide flex items-center gap-1.5 tabular-nums">
                        🔔 明日待提醒個案 ({tomorrowUnreminded.length})
                      </span>
                      <span className="text-[11px] font-bold text-slate-500 tabular-nums">{tomorrowStr}</span>
                    </div>
                    <div className="space-y-2">
                      {tomorrowUnreminded.slice(0, 8).map((appt) => {
                        const isCopied = copiedReminderId === appt.id;
                        return (
                          <div
                            key={appt.id}
                            className="p-3.5 rounded-2xl bg-white border border-stone-300/90 shadow-[0_2px_10px_-4px_rgba(11,22,40,0.1)] flex items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0">
                              <div className="font-black text-sm text-[#192039] truncate">
                                <span className="tabular-nums text-[#8e5b46] mr-1.5">
                                  {appt.exactDisplayTime || appt.timeSlots?.[0] || ''}
                                </span>
                                {appt.name}
                              </div>
                              <div className="text-xs text-slate-500 truncate mt-0.5">
                                {appt.serviceType || '一般服務'} {appt.advisorName ? `· ${appt.advisorName}` : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopyTomorrowFromBell(appt)}
                              className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors ${
                                isCopied
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-[#0b1628] hover:bg-[#192039] text-[#e3b5a1]'
                              }`}
                            >
                              {isCopied ? <Check size={13} /> : <MessageCircle size={13} />}
                              {isCopied ? '已複製' : '複製提醒'}
                            </button>
                          </div>
                        );
                      })}
                      {tomorrowUnreminded.length > 8 && (
                        <p className="text-xs text-center text-slate-500 font-bold pt-1">
                          還有 {tomorrowUnreminded.length - 8} 位待提醒，請見預約戰情室上方卡片
                        </p>
                      )}
                    </div>
                  </section>
                )}

                {/* Section 1: Real-time Events */}
                <section className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-black text-[#192039] tracking-wide tabular-nums">
                      ⚡ 即時動態 ({(realtimeEvents || []).length})
                    </span>
                    {(realtimeEvents || []).length > 0 && (
                      <div className="flex items-center gap-2.5">
                        {unreadRealtimeCount > 0 && (
                          <button
                            type="button"
                            onClick={onMarkAllRead}
                            className="text-xs font-bold text-[#192039] hover:text-[#6b7857] flex items-center gap-1 transition-colors"
                          >
                            <CheckCheck size={13} /> 全部已讀
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={onClearEvents}
                          className="text-xs font-bold text-slate-500 hover:text-rose-600 flex items-center gap-1 transition-colors"
                        >
                          <Trash2 size={12} /> 清空
                        </button>
                      </div>
                    )}
                  </div>

                  {(!realtimeEvents || realtimeEvents.length === 0) ? (
                    <div className="text-xs text-slate-500 py-4 px-4 text-center bg-white rounded-2xl border border-stone-200/80">
                      目前無新即時事件（有新預約、取消或首次報到填寫時將自動提醒）
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {realtimeEvents.map((ev) => (
                        <div
                          key={ev.id}
                          className={`p-3.5 rounded-2xl border text-xs transition-colors shadow-[0_2px_10px_-4px_rgba(11,22,40,0.08)] ${
                            ev.read
                              ? 'bg-white border-stone-300/90 text-slate-600'
                              : 'bg-white border-l-4 border-l-[#e3b5a1] border-stone-300/90 text-[#192039]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5 font-black text-sm">
                              {ev.type === 'new_appt' && <CalendarPlus size={15} className="text-[#9aa486] shrink-0" />}
                              {ev.type === 'cancel_appt' && <XCircle size={15} className="text-rose-500 shrink-0" />}
                              {ev.type === 'new_intake' && <ClipboardCheck size={15} className="text-[#b87b62] shrink-0" />}
                              <span>{ev.title}</span>
                            </div>
                            <span className="text-[11px] text-slate-400 shrink-0 tabular-nums font-semibold">
                              {formatEventTime(ev.createdAt)}
                            </span>
                          </div>
                          {ev.body && <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{ev.body}</p>}
                          {ev.phone && (
                            <div className="mt-2.5">
                              <button
                                type="button"
                                onClick={() => openMedicalRecord(ev.phone, ev.apptId || '', ev.type === 'new_intake')}
                                className="inline-flex items-center gap-1 text-xs font-bold text-[#192039] bg-[#f6f5f0] border border-stone-200 hover:border-[#192039] px-3 py-1.5 rounded-xl transition-colors"
                              >
                                <Activity size={12} /> 開啟服務紀錄 <ExternalLink size={11} />
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Section 2: Persistent Pending Intakes */}
                <section className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-black text-[#8e5b46] tracking-wide flex items-center gap-1.5 tabular-nums">
                      📝 待處理首次報到表單 ({pendingIntakes.length})
                    </span>
                  </div>

                  {pendingIntakes.length === 0 ? (
                    <div className="text-xs text-slate-500 py-3.5 px-4 text-center bg-white rounded-2xl border border-stone-200/80">
                      目前沒有未檢視的新首次報到表單
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {pendingIntakes.slice(0, 10).map((c) => {
                        const phone = normalizeContact(c.phone || c.id || '');
                        return (
                          <div
                            key={c.id}
                            className="p-3.5 rounded-2xl bg-white border border-[#e3b5a1]/75 shadow-[0_2px_10px_-4px_rgba(11,22,40,0.08)] flex items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0">
                              <div className="font-black text-sm text-[#192039] truncate">
                                {c.name || '首次報到客戶'}
                              </div>
                              <div className="text-xs text-slate-500 font-mono truncate tabular-nums mt-0.5">
                                {phone}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => openMedicalRecord(phone)}
                              className="shrink-0 text-xs font-bold bg-[#0b1628] text-[#e3b5a1] hover:bg-[#192039] px-3 py-2 rounded-xl flex items-center gap-1 transition-colors"
                            >
                              <Activity size={13} /> 查看服務紀錄
                            </button>
                          </div>
                        );
                      })}
                      {pendingIntakes.length > 10 && (
                        <p className="text-xs text-center text-[#8e5b46] font-bold tabular-nums">
                          還有 {pendingIntakes.length - 10} 筆待處理首次報到...
                        </p>
                      )}
                    </div>
                  )}
                </section>

                {/* Section 3: Persistent Missing Service Records */}
                <section className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-black text-rose-700 tracking-wide flex items-center gap-1.5 tabular-nums">
                      <FileWarning size={14} /> 已完成待補服務紀錄 ({missingRecords.length})
                    </span>
                  </div>

                  {missingRecords.length === 0 ? (
                    <div className="text-xs text-slate-500 py-3.5 px-4 text-center bg-white rounded-2xl border border-stone-200/80">
                      所有已完成預約皆已撰寫服務紀錄
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {missingRecords.slice(0, 10).map((appt) => (
                        <div
                          key={appt.id}
                          className="p-3.5 rounded-2xl bg-white border border-rose-200/90 shadow-[0_2px_10px_-4px_rgba(11,22,40,0.08)] flex items-center justify-between gap-2.5"
                        >
                          <div className="min-w-0">
                            <div className="font-black text-sm text-[#192039] truncate">
                              {appt.name}
                              <span className="ml-1.5 text-xs font-semibold text-slate-500">
                                ({appt.advisorName || '顧問'})
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 truncate tabular-nums mt-0.5">
                              {appt.date} {appt.exactDisplayTime || ''} ・ {appt.serviceType || ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => openMedicalRecord(appt.phone, appt.id, true)}
                            className="shrink-0 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white px-3 py-2 rounded-xl flex items-center gap-1 transition-colors"
                          >
                            <Activity size={13} /> 補寫紀錄
                          </button>
                        </div>
                      ))}
                      {missingRecords.length > 10 && (
                        <p className="text-xs text-center text-rose-600 font-bold tabular-nums">
                          還有 {missingRecords.length - 10} 筆待補服務紀錄...
                        </p>
                      )}
                    </div>
                  )}
                </section>
              </div>

              {/* Bottom Dismiss Bar (thumb-friendly on mobile) */}
              <div className="px-4 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] bg-white border-t border-stone-300/90 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="w-full py-3 rounded-2xl bg-[#0b1628] hover:bg-[#192039] text-[#e3b5a1] font-black text-sm tracking-wide transition-colors"
                >
                  關閉通知中心
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
