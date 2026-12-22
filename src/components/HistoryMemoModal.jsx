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
  appointments
}) {
  if (!phone) return null;

  const normPhone = normalizeContact(phone);
  const clientHistory = appointments
    .filter((a) => normalizeContact(a.phone) === normPhone)
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  return (
    <div className="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-[220] p-4">
      <div className="bg-white p-6 rounded-2xl w-full max-w-md shadow-2xl relative max-h-[90vh] flex flex-col">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-600"
        >
          ✕
        </button>
        <h2 className="text-xl font-bold mb-4 border-b border-slate-200 pb-4 flex items-center gap-2">
          <Clipboard className="text-[#9aa486]" /> 專屬備忘錄與歷史紀錄 ({normPhone || phone})
        </h2>

        {/* 客戶療程狀態切換 (急性治療期 / 常態保養期) */}
        <div className="flex gap-3 mb-3 shrink-0">
          <button
            type="button"
            onClick={() => setStatusInput('active')}
            className={`flex-1 py-2 rounded-lg text-sm font-bold border transition-all ${
              statusInput === 'active'
                ? 'bg-rose-50 border-rose-300 text-rose-600 shadow-sm'
                : 'bg-white border-slate-200 text-slate-400 hover:bg-slate-50'
            }`}
          >
            🔥 急性治療期
          </button>
          <button
            type="button"
            onClick={() => setStatusInput('maintenance')}
            className={`flex-1 py-2 rounded-lg text-sm font-bold border transition-all ${
              statusInput === 'maintenance'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-600 shadow-sm'
                : 'bg-white border-slate-200 text-slate-400 hover:bg-slate-50'
            }`}
          >
            🌿 常態保養期
          </button>
        </div>

        <div className="bg-amber-50 p-4 rounded-xl border border-amber-200 mb-4 shrink-0">
          <div className="mb-3 flex flex-wrap gap-2">
            {TAG_OPTIONS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() =>
                  setMemoInput((prev) => (prev.includes(tag) ? prev.replace(`${tag} `, '').replace(tag, '') : `${tag} ${prev}`))
                }
                className="bg-white border border-slate-300 text-slate-600 hover:bg-slate-100 px-2 py-1 rounded text-xs font-bold shadow-sm"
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
              className="bg-rose-50 border border-rose-300 text-rose-600 hover:bg-rose-100 px-2 py-1 rounded text-xs font-bold shadow-sm"
            >
              🚫 設為黑名單
            </button>
          </div>
          <textarea
            value={memoInput}
            onChange={(e) => setMemoInput(e.target.value)}
            placeholder="點擊上方標籤快速加入，或手動輸入備註..."
            className="w-full bg-white border border-amber-300 rounded-lg p-3 text-sm outline-none focus:ring-2 focus:ring-amber-400 min-h-[80px] resize-none"
          />
          <div className="flex justify-end mt-2">
            <button
              type="button"
              onClick={handleSaveMemo}
              className="bg-amber-500 hover:bg-amber-600 text-white px-4 py-1.5 rounded-lg text-xs font-bold transition-colors shadow-sm"
            >
              儲存備註與狀態
            </button>
          </div>
        </div>

        <h3 className="font-bold text-slate-700 mb-2 border-b pb-2 shrink-0">過去預約紀錄</h3>
        <div className="overflow-y-auto pr-2 space-y-3 flex-1">
          {clientHistory.map((appt, i) => (
            <div key={appt.id || i} className="border border-slate-200 rounded-xl p-4 bg-slate-50">
              <div className="flex justify-between items-center mb-2">
                <span className="font-bold text-[#192039]">
                  {appt.date} {appt.exactDisplayTime ? `(${appt.exactDisplayTime})` : ''}
                </span>
                <span className="text-xs bg-[#e3b5a1] text-[#192039] px-2 py-1 rounded font-bold">
                  {appt.serviceType}
                </span>
              </div>
              <p className="text-sm text-slate-600">
                <strong>顧問:</strong> {appt.advisorName}
              </p>
              {appt.needs && (
                <p className="text-sm text-slate-600 mt-1">
                  <strong>預約備註:</strong> {appt.needs}
                </p>
              )}
            </div>
          ))}
          {clientHistory.length === 0 && (
            <p className="text-slate-400 text-center py-6 text-sm">尚無過去的預約紀錄</p>
          )}
        </div>
      </div>
    </div>
  );
}
