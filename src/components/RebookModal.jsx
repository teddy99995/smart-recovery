import { CalendarPlus } from 'lucide-react';
import { SERVICE_TYPES, formatTimeSlots, getLocalDateStr } from '../utils/shared';

export default function RebookModal({
  isOpen,
  onClose,
  rebookCustomer,
  setRebookCustomer,
  rebookFormData,
  setRebookFormData,
  rebookAvailableSlots,
  teamMembers,
  isRebooking,
  onSubmit
}) {
  if (!isOpen) return null;

  const selectedSlots = Array.isArray(rebookFormData.timeSlots) ? rebookFormData.timeSlots : [];

  const handleToggleSlot = (slot) => {
    setRebookFormData((prev) => {
      const current = Array.isArray(prev.timeSlots) ? prev.timeSlots : [];
      const next = current.includes(slot)
        ? current.filter((s) => s !== slot)
        : [...current, slot].sort();
      return { ...prev, timeSlots: next };
    });
  };

  return (
    <div className="fixed inset-0 bg-[#151b2b]/75 backdrop-blur-sm flex justify-center items-center z-[240] p-4">
      <div className="bg-[#f6f5f0] text-[#192039] rounded-2xl w-full max-w-md shadow-2xl border border-stone-200/80 relative max-h-[92vh] flex flex-col overflow-hidden">
        <div className="bg-[#192039] text-white px-6 py-4 flex items-center justify-between border-b border-[#e3b5a1]/20 shrink-0">
          <h2 className="text-lg font-bold flex items-center gap-2 tracking-tight">
            <CalendarPlus size={18} className="text-[#e3b5a1]" /> 內部代客預約
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-[#e3b5a1] flex items-center justify-center transition-colors"
            aria-label="關閉"
          >
            ✕
          </button>
        </div>

        <div className="p-6 overflow-y-auto custom-scrollbar space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1.5 text-[#192039]">客人姓名 *</label>
              <input
                type="text"
                className="w-full p-2.5 rounded-xl bg-white text-[#192039] text-sm font-semibold outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039] border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.06)]"
                value={rebookCustomer.name}
                onChange={(e) => setRebookCustomer({ ...rebookCustomer, name: e.target.value })}
                placeholder="例如: 王大明"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1.5 text-[#192039]">聯絡電話</label>
              <input
                type="text"
                className="w-full p-2.5 rounded-xl bg-white text-[#192039] text-sm font-semibold outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039] border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.06)] tabular-nums"
                value={rebookCustomer.phone}
                onChange={(e) => setRebookCustomer({ ...rebookCustomer, phone: e.target.value })}
                placeholder="09XX... 或 LINE"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5 text-[#192039]">指定顧問 (已為您帶入)</label>
            <select
              className="w-full p-2.5 rounded-xl bg-white text-[#192039] text-sm font-semibold outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039] border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.06)]"
              value={rebookFormData.consultant}
              onChange={(e) => setRebookFormData({ ...rebookFormData, consultant: e.target.value, timeSlots: [] })}
            >
              <option value="">請選擇顧問</option>
              {teamMembers.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5 text-[#192039]">選擇日期</label>
            <input
              type="date"
              min={getLocalDateStr()}
              className="w-full p-2.5 rounded-xl bg-white text-[#192039] text-sm font-semibold outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039] border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.06)] tabular-nums"
              value={rebookFormData.date}
              onChange={(e) => setRebookFormData({ ...rebookFormData, date: e.target.value, timeSlots: [] })}
            />
          </div>

          <div>
            <div className="flex justify-between items-center mb-1.5 gap-2">
              <label className="block text-xs font-bold text-[#192039]">選擇時段 (可複選) *</label>
              {selectedSlots.length > 0 && (
                <span className="text-[11px] bg-[#192039] text-[#e3b5a1] px-2 py-0.5 rounded-full font-bold tabular-nums">
                  已選 {selectedSlots.length} 節 ({selectedSlots.length * 0.5} hr): {formatTimeSlots(selectedSlots)}
                </span>
              )}
            </div>
            {!rebookFormData.date || !rebookFormData.consultant ? (
              <div className="text-[13px] text-slate-400 bg-white p-3.5 rounded-xl text-center border border-dashed border-stone-200/80">
                請先確認上方「顧問」與「日期」
              </div>
            ) : rebookAvailableSlots.length === 0 ? (
              <div className="text-[13px] text-rose-600 bg-rose-50 p-3.5 rounded-xl text-center border border-rose-200 font-semibold">
                該顧問此日無空檔或未排班
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 max-h-[170px] overflow-y-auto custom-scrollbar pr-1">
                {rebookAvailableSlots.map((slot) => {
                  const active = selectedSlots.includes(slot);
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => handleToggleSlot(slot)}
                      className={`py-2 text-xs rounded-xl border font-bold transition-all tabular-nums ${
                        active
                          ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] shadow-sm'
                          : 'bg-white text-slate-600 border-stone-200/80 hover:border-[#e3b5a1] hover:bg-[#faf9f6]'
                      }`}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5 text-[#192039]">預約項目 (已為您帶入上次項目)</label>
            <select
              className="w-full p-2.5 rounded-xl bg-white text-[#192039] text-sm font-semibold outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039] border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.06)]"
              value={rebookFormData.service}
              onChange={(e) => setRebookFormData({ ...rebookFormData, service: e.target.value })}
            >
              <option value="">請選擇項目</option>
              {rebookFormData.service && !SERVICE_TYPES.includes(rebookFormData.service) && (
                <option value={rebookFormData.service}>{rebookFormData.service}</option>
              )}
              {SERVICE_TYPES.map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </div>

          <div className="pt-4 border-t border-stone-200/80 flex justify-end gap-3">
            <button
              type="button"
              className="px-4 py-2.5 bg-white border border-stone-200/80 text-slate-600 rounded-xl hover:bg-stone-100 transition-colors text-sm font-bold"
              onClick={onClose}
            >
              取消
            </button>
            <button
              type="button"
              disabled={isRebooking}
              className="px-6 py-2.5 bg-[#192039] hover:bg-[#151b2b] disabled:opacity-60 rounded-xl text-[#e3b5a1] font-bold text-sm transition-colors shadow-md border border-[#e3b5a1]/25"
              onClick={onSubmit}
            >
              {isRebooking ? '送出中...' : '確認送出預約'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
