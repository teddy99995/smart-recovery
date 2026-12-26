import { Clipboard } from 'lucide-react';
import { TAG_OPTIONS, normalizeContact } from '../utils/shared';

export default function HistoryMemoModal({
  phone,
  onClose,
  memoInput,
  setMemoInput,
  statusInput,
  setStatusInput,
  handleSaveMemo,
  appointments,
  isBossOrAdmin = false,
  customer = null,
  onUnbindLine
}) {
  if (!phone) return null;

  const normPhone = normalizeContact(phone);
  const clientHistory = appointments
    .filter((a) => normalizeContact(a.phone) === normPhone)
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  return (
    <div className="fixed inset-0 bg-[#151b2b]/75 backdrop-blur-sm flex justify-center items-center z-[220] p-4">
      <div className="bg-[#faf9f6] rounded-2xl w-full max-w-md shadow-2xl border border-stone-200/80 relative max-h-[90vh] flex flex-col overflow-hidden">
        <div className="bg-[#192039] text-white px-6 py-4 flex items-center justify-between border-b border-[#e3b5a1]/20 shrink-0">
          <h2 className="text-lg font-bold flex items-center gap-2 tracking-tight">
            <Clipboard size={18} className="text-[#e3b5a1] shrink-0" />
            <span className="truncate">專屬備忘錄與歷史紀錄</span>
            <span className="text-xs font-semibold text-[#e3b5a1] tabular-nums shrink-0">
              ({normPhone || phone})
            </span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-[#e3b5a1] flex items-center justify-center transition-colors shrink-0 ml-2"
            aria-label="關閉"
          >
            ✕
          </button>
        </div>

        <div className="p-6 flex flex-col flex-1 overflow-hidden">
          {customer?.lineUserId && (
            <div className="flex items-center justify-between gap-2 mb-4 px-3.5 py-2.5 rounded-xl bg-emerald-50/80 border border-[#06C755]/30 shrink-0">
              <span className="text-xs font-bold text-[#057a35]">
                💚 已綁定官方 LINE（前一日自動提醒）
              </span>
              {isBossOrAdmin && onUnbindLine && (
                <button
                  type="button"
                  onClick={() => onUnbindLine(normPhone, customer.name || normPhone)}
                  className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 transition-colors shrink-0"
                >
                  🔓 解除綁定
                </button>
              )}
            </div>
          )}

          {/* 客戶調理階段切換 (密集調理期 / 常態保養期) */}
          <div className="flex gap-3 mb-4 shrink-0">
            <button
              type="button"
              onClick={() => setStatusInput('active')}
              className={`flex-1 py-2.5 rounded-xl text-sm font-bold border transition-all ${
                statusInput === 'active'
                  ? 'bg-rose-50 border-rose-300 text-rose-700 shadow-sm'
                  : 'bg-white border-stone-200/80 text-slate-500 hover:bg-[#f6f5f0]'
              }`}
            >
              🔥 密集調理期
            </button>
            <button
              type="button"
              onClick={() => setStatusInput('maintenance')}
              className={`flex-1 py-2.5 rounded-xl text-sm font-bold border transition-all ${
                statusInput === 'maintenance'
                  ? 'bg-[#9aa486]/15 border-[#9aa486] text-[#192039] shadow-sm'
                  : 'bg-white border-stone-200/80 text-slate-500 hover:bg-[#f6f5f0]'
              }`}
            >
              🌿 常態保養期
            </button>
          </div>

          <div className="bg-white p-4 rounded-xl border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] mb-4 shrink-0">
            <div className="mb-3 flex flex-wrap gap-1.5">
              {TAG_OPTIONS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() =>
                    setMemoInput((prev) => (prev.includes(tag) ? prev.replace(`${tag} `, '').replace(tag, '') : `${tag} ${prev}`))
                  }
                  className="bg-[#f6f5f0] border border-stone-200/80 text-[#192039] hover:border-[#e3b5a1] hover:bg-[#e3b5a1]/20 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors"
                >
                  + {tag}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  setMemoInput((prev) =>
                    prev.includes('【黑名單】') ? prev.replace(/【黑名單】/g, '').trim() : `【黑名單】${prev}`
                  )
                }
                className="bg-rose-50 border border-rose-200 text-rose-600 hover:bg-rose-100 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors"
              >
                🚫 設為黑名單
              </button>
            </div>
            <textarea
              value={memoInput}
              onChange={(e) => setMemoInput(e.target.value)}
              placeholder="點擊上方標籤快速加入，或手動輸入備註..."
              className="w-full bg-[#faf9f6] border border-stone-200/80 rounded-xl p-3 text-sm text-[#192039] outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039] min-h-[80px] resize-none"
            />
            <div className="flex justify-end mt-2.5">
              <button
                type="button"
                onClick={handleSaveMemo}
                className="bg-[#192039] hover:bg-[#151b2b] text-[#e3b5a1] px-4 py-2 rounded-xl text-xs font-bold transition-colors shadow-sm"
              >
                儲存備註與狀態
              </button>
            </div>
          </div>

          <h3 className="font-bold text-[#192039] text-sm mb-2.5 border-b border-stone-200/80 pb-2 shrink-0">
            過去預約紀錄
          </h3>
          <div className="overflow-y-auto pr-1 space-y-2.5 flex-1 custom-scrollbar">
            {clientHistory.map((appt, i) => (
              <div
                key={appt.id || i}
                className="border border-stone-200/80 rounded-xl p-4 bg-white shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)]"
              >
                <div className="flex justify-between items-center gap-2 mb-2">
                  <span className="font-bold text-[#192039] text-sm tabular-nums">
                    {appt.date} {appt.exactDisplayTime ? `(${appt.exactDisplayTime})` : ''}
                  </span>
                  <span className="text-xs bg-[#e3b5a1]/30 text-[#192039] border border-[#e3b5a1]/50 px-2.5 py-0.5 rounded-full font-bold shrink-0">
                    {appt.serviceType}
                  </span>
                </div>
                <p className="text-sm text-slate-600">
                  <strong className="text-[#192039]">顧問:</strong> {appt.advisorName}
                </p>
                {appt.needs && (
                  <p className="text-sm text-slate-600 mt-1">
                    <strong className="text-[#192039]">預約備註:</strong> {appt.needs}
                  </p>
                )}
              </div>
            ))}
            {clientHistory.length === 0 && (
              <p className="text-slate-400 text-center py-6 text-sm bg-white rounded-xl border border-dashed border-stone-200/80">
                尚無過去的預約紀錄
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
