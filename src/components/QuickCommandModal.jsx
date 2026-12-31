import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search, X, Calendar, Clipboard, ExternalLink, Ticket, MessageCircle,
  Clock, Users, BarChart, Settings, ShieldAlert, Radar, QrCode, ShieldCheck,
  Award, DollarSign, RotateCcw
} from 'lucide-react';
import { db } from '../config/firebase';
import { openWithSso } from '../utils/sso';
import {
  SUITE_URLS,
  normalizeContact,
  canonicalContactId,
  formatClientContactDisplay,
  getContactTypeMeta,
  buildPrimaryAdvisorByPhone,
  getLocalDateStr,
  compareSlots
} from '../utils/shared';

export default function QuickCommandModal({
  open,
  onClose,
  currentUser,
  customers = [],
  customerByNormPhone = {},
  appointments = [],
  teamMembers = [],
  isBossOrAdmin = false,
  onSelectTab,
  onOpenPos,
  onOpenPosForCustomer,
  onOpenHistoryModal,
  onOpenRebookModal,
  onOpenQrModal,
  onOpenDailyClosingModal,
  onQuickCheckout,
  onDeductPackage
}) {
  const [queryText, setQueryText] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => inputRef.current?.focus(), 30);
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const trimmed = queryText.trim().toLowerCase();
  const digits = trimmed.replace(/\D/g, '');
  const todayStr = getLocalDateStr();

  const primaryAdvisorByPhone = useMemo(
    () => buildPrimaryAdvisorByPhone(customers, appointments, teamMembers),
    [customers, appointments, teamMembers]
  );

  const mergedCustomers = useMemo(() => {
    const map = new Map();
    customers.forEach((c) => {
      const norm = canonicalContactId(c.phone || c.id || '');
      if (!norm) return;
      map.set(norm, {
        norm,
        name: c.name || '未命名客戶',
        phone: c.phone || c.id || norm,
        guardianPhone: canonicalContactId(c.guardianPhone || ''),
        guardianName: c.guardianName || '',
        primaryAdvisorName: primaryAdvisorByPhone[norm]?.name || '未指派',
        remainingSessions: Number(c.remainingSessions || 0),
        lineBound: Boolean(c.lineUserId),
        lastDate: c.lastVisitDate || ''
      });
    });
    appointments.forEach((a) => {
      const norm = canonicalContactId(a.phone || '');
      if (!norm) return;
      const existing = map.get(norm);
      if (!existing) {
        map.set(norm, {
          norm,
          name: a.name || '預約客戶',
          phone: a.phone || norm,
          guardianPhone: canonicalContactId(a.guardianPhone || ''),
          guardianName: a.guardianName || '',
          primaryAdvisorName: primaryAdvisorByPhone[norm]?.name || a.advisorName || '未指派',
          remainingSessions: 0,
          lineBound: false,
          lastDate: a.date || ''
        });
      } else if (a.date && a.date > (existing.lastDate || '')) {
        existing.lastDate = a.date;
      }
    });
    return Array.from(map.values()).sort((a, b) =>
      String(b.lastDate || '').localeCompare(String(a.lastDate || ''))
    );
  }, [customers, appointments, primaryAdvisorByPhone]);

  const matchedCustomers = useMemo(() => {
    if (!trimmed) return mergedCustomers.slice(0, 6);
    const canonQ = canonicalContactId(trimmed).toLowerCase();
    return mergedCustomers
      .filter((c) => {
        const nameMatch = c.name.toLowerCase().includes(trimmed);
        const idMatch = c.norm.toLowerCase().includes(canonQ);
        const phoneMatch = digits ? c.norm.includes(digits) : c.phone.toLowerCase().includes(trimmed);
        const guardianMatch =
          (c.guardianName && c.guardianName.toLowerCase().includes(trimmed)) ||
          (digits && c.guardianPhone && c.guardianPhone.includes(digits));
        const advMatch = (c.primaryAdvisorName || '').toLowerCase().includes(trimmed);
        return nameMatch || idMatch || phoneMatch || guardianMatch || advMatch;
      })
      .slice(0, 10);
  }, [mergedCustomers, trimmed, digits]);

  const todayPendingAppts = useMemo(() => {
    return appointments
      .filter((a) => a.date === todayStr && a.status !== '已取消')
      .filter((a) => {
        if (!trimmed) return true;
        const nameMatch = (a.name || '').toLowerCase().includes(trimmed);
        const phoneMatch = digits && normalizeContact(a.phone || '').includes(digits);
        return nameMatch || phoneMatch;
      })
      .sort((a, b) =>
        compareSlots(
          a.exactDisplayTime || a.timeSlots?.[0] || '',
          b.exactDisplayTime || b.timeSlots?.[0] || ''
        )
      )
      .slice(0, 5);
  }, [appointments, todayStr, trimmed, digits]);

  const quickNavItems = useMemo(() => {
    const items = [
      { id: 'pos', label: '開啟收銀機 POS', icon: DollarSign, action: () => onOpenPos?.() },
      { id: 'qr', label: '店內報到立牌 QR', icon: QrCode, action: () => onOpenQrModal?.() },
      { id: 'closing', label: '打烊一鍵日結核對', icon: ShieldCheck, action: () => onOpenDailyClosingModal?.() },
      { id: 'tab:appointments', label: '預約戰情室', icon: Clipboard, action: () => onSelectTab?.('appointments') },
      { id: 'tab:calendar', label: '預約行事曆', icon: Calendar, action: () => onSelectTab?.('calendar') },
      { id: 'tab:schedule', label: '排班管理', icon: Clock, action: () => onSelectTab?.('schedule') },
      { id: 'tab:crm', label: '回購追蹤雷達', icon: Radar, action: () => onSelectTab?.('crm') },
      { id: 'tab:my-performance', label: '我的個人業績', icon: Award, action: () => onSelectTab?.('my-performance') }
    ];
    if (isBossOrAdmin) {
      items.push(
        { id: 'tab:analytics', label: '營運報表與薪資核算', icon: BarChart, action: () => onSelectTab?.('analytics') },
        { id: 'tab:team', label: '團隊帳號管理', icon: Users, action: () => onSelectTab?.('team') },
        { id: 'tab:prices', label: '價目與通知設定', icon: Settings, action: () => onSelectTab?.('prices') },
        { id: 'tab:blacklist', label: '黑名單管理', icon: ShieldAlert, action: () => onSelectTab?.('blacklist') }
      );
    }
    if (!trimmed) return items.slice(0, 6);
    return items.filter((item) => item.label.toLowerCase().includes(trimmed));
  }, [isBossOrAdmin, onOpenDailyClosingModal, onOpenPos, onOpenQrModal, onSelectTab, trimmed]);

  if (!open) return null;

  const runAndClose = (fn) => {
    onClose();
    setQueryText('');
    fn();
  };

  return (
    <div
      className="fixed inset-0 z-[260] bg-[#070d18]/80 backdrop-blur-sm flex items-start justify-center pt-[8vh] sm:pt-[11vh] px-3 pb-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-2xl bg-[#faf8f5] border border-stone-200/90 rounded-3xl shadow-[0_28px_72px_-16px_rgba(11,16,29,0.7)] overflow-hidden animate-fade-up flex flex-col max-h-[82vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 搜尋輸入列 */}
        <div className="bg-[#192039] px-4 sm:px-5 py-3.5 flex items-center gap-3 border-b border-white/10">
          <Search size={19} className="text-[#e3b5a1] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="輸入客戶姓名、手機末 4 碼或功能名稱（如：收銀、日結、排班）..."
            className="flex-1 bg-transparent text-white placeholder-white/45 text-sm sm:text-base font-bold outline-none"
          />
          <kbd className="hidden sm:inline-block px-2 py-0.5 rounded-lg bg-white/10 border border-white/15 text-[10px] font-bold text-white/60">
            ESC
          </kbd>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉快速搜尋"
            className="p-1.5 rounded-lg text-white/55 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* 搜尋結果 */}
        <div className="overflow-y-auto p-4 space-y-5 custom-scrollbar">
          {/* 今日預約快取 */}
          {todayPendingAppts.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-black text-[#7e8a69] tracking-widest uppercase px-1">
                今日預約快取 ({todayPendingAppts.length})
              </p>
              <div className="space-y-1.5">
                {todayPendingAppts.map((appt) => {
                  const cust = customerByNormPhone[normalizeContact(appt.phone || '')];
                  const canDeduct = Boolean(
                    cust && Number(cust.remainingSessions || 0) > 0 && !appt.packageDeducted
                  );
                  return (
                    <div
                      key={appt.id}
                      className="bg-white border border-stone-200/80 rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-sm"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-black text-[#192039] truncate">
                            {appt.name}
                          </span>
                          <span className="text-[11px] font-bold bg-[#192039] text-[#e3b5a1] px-2 py-0.5 rounded-md tabular-nums">
                            {appt.exactDisplayTime || appt.timeSlots?.[0]}
                          </span>
                          <span className="text-[11px] font-bold text-slate-500">
                            {appt.advisorName || ''}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 font-semibold truncate">
                          {appt.serviceType || '運動恢復'} · {appt.phone}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => runAndClose(() => onQuickCheckout?.(appt))}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                        >
                          結帳
                        </button>
                        {appt.packageDeducted ? (
                          <span className="px-2.5 py-1.5 rounded-lg bg-[#eef5ec] text-[#3d6b47] border border-[#9aa486]/45 text-xs font-bold">
                            已扣堂
                          </span>
                        ) : canDeduct ? (
                          <button
                            type="button"
                            onClick={() => runAndClose(() => onDeductPackage?.(appt, cust))}
                            className="px-2.5 py-1.5 rounded-lg bg-[#f6f5f0] hover:bg-stone-200 text-[#192039] border border-stone-200 text-xs font-bold transition-colors tabular-nums"
                          >
                            扣堂 (剩 {cust.remainingSessions})
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 客戶快速操作 */}
          <div className="space-y-2">
            <p className="text-[11px] font-black text-slate-400 tracking-widest uppercase px-1">
              {trimmed ? `符合客戶 (${matchedCustomers.length})` : '近期客戶快速直達'}
            </p>
            {matchedCustomers.length === 0 ? (
              <p className="text-sm text-slate-400 font-bold text-center py-4 bg-white rounded-2xl border border-stone-200/70">
                找不到符合「{queryText}」的客戶
              </p>
            ) : (
              <div className="space-y-1.5">
                {matchedCustomers.map((c) => {
                  const typeMeta = getContactTypeMeta(c.norm);
                  const openMedical = () => openWithSso(db, { targetBaseUrl: SUITE_URLS.medical, user: currentUser, params: { phone: c.phone || c.norm } });
                  return (
                    <div
                      key={c.norm}
                      className="bg-white border border-stone-300/90 hover:border-[#e3b5a1] rounded-2xl px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors shadow-sm"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[15px] font-black text-[#192039]">{c.name}</span>
                          {typeMeta.badge && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#f2ede3] text-[#192039] border border-stone-300">
                              {typeMeta.badge}
                            </span>
                          )}
                          {c.lineBound && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-[#06C755]/15 text-[#059441] border border-[#06C755]/25 px-1.5 py-0.5 rounded-full">
                              <MessageCircle size={10} /> LINE
                            </span>
                          )}
                          {c.remainingSessions > 0 && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-[#f3ece4] text-[#7c5340] border border-[#e3b5a1]/60 px-1.5 py-0.5 rounded-full tabular-nums">
                              <Ticket size={10} /> 剩 {c.remainingSessions} 堂
                            </span>
                          )}
                        </div>
                        <div className="flex items-center flex-wrap gap-1.5">
                          <span className="text-xs text-slate-500 font-semibold tabular-nums">
                            {formatClientContactDisplay(c.phone || c.norm)}
                          </span>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#f2ede3] text-[#7c5340] border border-stone-300/80 shrink-0">
                            主顧問：{c.primaryAdvisorName || '未指派'}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => runAndClose(() => onOpenPosForCustomer?.({ name: c.name, phone: c.phone }))}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 text-xs font-bold transition-colors"
                        >
                          💰 收銀
                        </button>
                        <button
                          type="button"
                          onClick={() => runAndClose(() => onOpenHistoryModal?.(c.phone))}
                          className="px-2.5 py-1.5 rounded-lg bg-[#f6f5f0] hover:bg-stone-200 text-[#192039] border border-stone-200/80 text-xs font-bold transition-colors"
                        >
                          📋 備忘
                        </button>
                        <button
                          type="button"
                          onClick={() => runAndClose(() => onOpenRebookModal?.({ name: c.name, phone: c.phone }))}
                          className="px-2.5 py-1.5 rounded-lg bg-[#f6f5f0] hover:bg-stone-200 text-[#192039] border border-stone-200/80 text-xs font-bold transition-colors inline-flex items-center gap-1"
                        >
                          <RotateCcw size={11} /> 再約
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            openMedical();
                            onClose();
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-[#192039] hover:bg-[#242e4f] text-[#e3b5a1] text-xs font-bold transition-colors inline-flex items-center gap-1"
                        >
                          紀錄 <ExternalLink size={11} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 功能快捷跳轉 */}
          {quickNavItems.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-black text-slate-400 tracking-widest uppercase px-1">
                功能捷徑
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {quickNavItems.map((item) => {
                  const IconComp = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => runAndClose(item.action)}
                      className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-white hover:bg-[#192039] hover:text-[#e3b5a1] text-[#192039] border border-stone-200/80 text-xs font-bold transition-all text-left shadow-sm"
                    >
                      <IconComp size={14} className="shrink-0 opacity-80" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
