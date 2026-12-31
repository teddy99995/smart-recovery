import { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Search, Users, X, Phone, Ticket } from 'lucide-react';
import {
  canonicalContactId,
  formatClientContactDisplay,
  getContactTypeMeta,
  buildPrimaryAdvisorByPhone
} from '../utils/shared';

export default function FamilyPackageDeductModal({
  appt,
  customers = [],
  customerByNormPhone = {},
  appointments = [],
  teamMembers = [],
  isProcessing = false,
  onClose,
  onSelectHolder,
}) {
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 60);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !isProcessing) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(timer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, isProcessing]);

  const primaryAdvisorByPhone = useMemo(
    () => buildPrimaryAdvisorByPhone(customers, appointments, teamMembers),
    [customers, appointments, teamMembers]
  );

  const apptNormPhone = canonicalContactId(appt?.phone || '');
  const targetCust = apptNormPhone ? customerByNormPhone[apptNormPhone] : null;
  const linkedHolderPhone = canonicalContactId(targetCust?.sharedPackageHolderPhone || '');
  const linkedHolder = linkedHolderPhone ? customerByNormPhone[linkedHolderPhone] : null;

  const searchResults = useMemo(() => {
    const q = query.trim();
    const lowerQ = q.toLowerCase();
    const canonQ = canonicalContactId(q).toLowerCase();
    const digitsQ = q.replace(/\D/g, '');

    if (!q) {
      return customers
        .filter((c) => {
          const cPhone = canonicalContactId(c.phone || c.id || '');
          if (!cPhone || cPhone === apptNormPhone) return false;
          if (linkedHolderPhone && cPhone === linkedHolderPhone) return false;
          return (Number(c.remainingSessions) || 0) > 0;
        })
        .sort((a, b) => (Number(b.remainingSessions) || 0) - (Number(a.remainingSessions) || 0))
        .slice(0, 8);
    }

    return customers
      .filter((c) => {
        const cPhone = canonicalContactId(c.phone || c.id || '');
        if (!cPhone || cPhone === apptNormPhone) return false;
        const nameMatch = (c.name || '').toLowerCase().includes(lowerQ);
        const idMatch = cPhone.toLowerCase().includes(canonQ);
        const phoneMatch = digitsQ.length > 0 && cPhone.includes(digitsQ);
        const guardianMatch =
          (c.guardianName || '').toLowerCase().includes(lowerQ) ||
          (digitsQ.length > 0 && canonicalContactId(c.guardianPhone || '').includes(digitsQ));
        const advMatch = (primaryAdvisorByPhone[cPhone]?.name || '').toLowerCase().includes(lowerQ);
        return nameMatch || idMatch || phoneMatch || guardianMatch || advMatch;
      })
      .sort((a, b) => {
        const aHas = (Number(a.remainingSessions) || 0) > 0 ? 0 : 1;
        const bHas = (Number(b.remainingSessions) || 0) > 0 ? 0 : 1;
        if (aHas !== bHas) return aHas - bHas;
        const aName = (a.name || '').toLowerCase();
        const bName = (b.name || '').toLowerCase();
        const aStarts = aName.startsWith(lowerQ) ? 0 : 1;
        const bStarts = bName.startsWith(lowerQ) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return aName.localeCompare(bName, 'zh-Hant');
      })
      .slice(0, 20);
  }, [customers, query, apptNormPhone, linkedHolderPhone, primaryAdvisorByPhone]);

  if (!appt || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="親友代扣套票"
      onClick={() => !isProcessing && onClose()}
      className="fixed inset-0 z-[250] bg-[#070d18]/85 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4 animate-fade-up"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[90dvh] bg-[#e6e0d4] text-[#192039] rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col border border-[#e3b5a1]/30 shadow-[0_24px_60px_rgba(0,0,0,0.55)] font-sans"
      >
        {/* Header */}
        <div className="brand-card-surface text-white px-5 py-4 border-b border-[#e3b5a1]/25 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#e3b5a1]/15 border border-[#e3b5a1]/35 flex items-center justify-center shrink-0">
              <Users size={17} className="text-[#e3b5a1]" />
            </span>
            <div className="min-w-0">
              <h3 className="font-black text-base tracking-wide truncate">
                親友代扣套票
              </h3>
              <p className="text-[11px] text-white/70 truncate tabular-nums">
                本次服務：{appt.name || '未命名客戶'} · {appt.date} {appt.exactDisplayTime || appt.gasTime || appt.time || ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isProcessing}
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 flex items-center justify-center transition-colors shrink-0 disabled:opacity-50"
            title="關閉"
            aria-label="關閉"
          >
            <X size={18} />
          </button>
        </div>

        {/* Search Input */}
        <div className="p-4 bg-white border-b border-stone-300/80 shrink-0">
          <div className="relative">
            <Search
              size={17}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none"
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="輸入持票親友姓名、手機、市話或 SR-0001"
              className="w-full pl-10 pr-9 py-3 rounded-xl bg-[#f6f5f0] border border-stone-300 focus:border-[#192039] focus:bg-white focus:outline-none text-sm font-bold text-[#192039] placeholder:text-stone-400 placeholder:font-medium transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-stone-400 hover:text-[#192039] hover:bg-stone-200/60"
                title="清除搜尋"
              >
                <X size={15} />
              </button>
            )}
          </div>
          <p className="text-[11px] text-slate-500 mt-1.5 px-0.5">
            輸入姓氏、姓名、手機末碼、會員編號或主顧問即時篩選，點選持票親友即可確認核銷 1 堂。
          </p>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
          {linkedHolder && (
            <div className="bg-white rounded-2xl border-2 border-[#9aa486] shadow-sm overflow-hidden">
              <div className="px-4 py-2 bg-[#f3f5ee] border-b border-[#9aa486]/35 flex items-center justify-between">
                <span className="text-xs font-black text-[#3f4c30] flex items-center gap-1.5">
                  <Ticket size={14} className="text-[#6f7e58]" />
                  已綁定共用主卡人
                </span>
                <span className="text-[11px] font-black text-[#3f4c30] tabular-nums">
                  剩 {Number(linkedHolder.remainingSessions) || 0} 堂
                </span>
              </div>
              <button
                type="button"
                disabled={isProcessing || (Number(linkedHolder.remainingSessions) || 0) <= 0}
                onClick={() => onSelectHolder?.(linkedHolder)}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#faf8f4] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-[15px] font-black text-[#192039] truncate">
                    {linkedHolder.name || '未命名主卡'}
                  </div>
                  <div className="flex items-center flex-wrap gap-1.5 mt-0.5">
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 tabular-nums">
                      <Phone size={10} className="text-slate-400 shrink-0" />
                      {formatClientContactDisplay(linkedHolder.phone || linkedHolder.id)}
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#f2ede3] text-[#7c5340] border border-stone-300/80">
                      主顧問：{primaryAdvisorByPhone[linkedHolderPhone]?.name || '未指派'}
                    </span>
                  </div>
                </div>
                <span className="px-3.5 py-2 rounded-xl bg-[#0b1628] text-[#e3b5a1] text-xs font-black shrink-0">
                  {(Number(linkedHolder.remainingSessions) || 0) > 0 ? '扣抵 1 堂' : '無餘額'}
                </span>
              </button>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-black text-slate-600">
                {query.trim() ? '搜尋結果（點擊選擇持票親友）' : '目前持有可用套票的客檔'}
              </span>
              <span className="text-[11px] font-black text-[#192039] tabular-nums">
                {searchResults.length} 筆
              </span>
            </div>

            {searchResults.length === 0 ? (
              <div className="bg-white rounded-2xl border border-stone-300/90 p-6 text-center space-y-1.5 shadow-sm">
                <p className="text-sm font-black text-[#192039]">
                  {query.trim() ? `找不到符合「${query.trim()}」的客檔` : '目前沒有其他可用套票的客檔'}
                </p>
                <p className="text-xs text-slate-500">
                  請確認姓氏、完整姓名、手機號碼或會員編號是否正確。
                </p>
              </div>
            ) : (
              searchResults.map((cust) => {
                const cPhone = canonicalContactId(cust.phone || cust.id || '');
                const typeMeta = getContactTypeMeta(cPhone);
                const advName = primaryAdvisorByPhone[cPhone]?.name || '未指派';
                const remaining = Number(cust.remainingSessions) || 0;
                const disabled = isProcessing || remaining <= 0;
                return (
                  <button
                    key={cust.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => onSelectHolder?.(cust)}
                    className={`w-full text-left px-4 py-3 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                      disabled
                        ? 'bg-stone-100 border-stone-300/80 opacity-65 cursor-not-allowed'
                        : 'bg-white hover:bg-[#faf4ee] border-stone-300/90 hover:border-[#e3b5a1] shadow-sm cursor-pointer'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[15px] font-black text-[#192039] truncate">
                          {cust.name || '未命名客戶'}
                        </span>
                        {typeMeta.badge && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#f2ede3] text-[#192039] border border-stone-300">
                            {typeMeta.badge}
                          </span>
                        )}
                        <span
                          className={`text-[11px] font-black px-2 py-0.5 rounded-full tabular-nums ${
                            remaining > 0
                              ? 'bg-amber-50 text-amber-800 border border-amber-300/80'
                              : 'bg-stone-200 text-slate-500'
                          }`}
                        >
                          剩 {remaining} 堂
                        </span>
                      </div>
                      <div className="flex items-center flex-wrap gap-1.5">
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 tabular-nums">
                          <Phone size={10} className="text-slate-400 shrink-0" />
                          {formatClientContactDisplay(cPhone)}
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#f2ede3] text-[#7c5340] border border-stone-300/80 shrink-0">
                          主顧問：{advName}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`px-3 py-1.5 rounded-xl text-xs font-black shrink-0 ${
                        remaining > 0
                          ? 'bg-[#192039] text-[#e3b5a1]'
                          : 'bg-stone-200 text-slate-500'
                      }`}
                    >
                      {remaining > 0 ? '選擇' : '無餘額'}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 pt-2.5 pb-[max(0.85rem,env(safe-area-inset-bottom))] bg-white border-t border-stone-300/90 shrink-0">
          <button
            type="button"
            disabled={isProcessing}
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-[#f2efe8] hover:bg-stone-200/80 text-[#192039] border border-stone-300/80 text-xs font-black transition-colors disabled:opacity-50"
          >
            關閉
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
