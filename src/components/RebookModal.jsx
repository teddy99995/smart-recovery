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
    <div className="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-[240] p-4">
      <div className="bg-[#1E293B] text-white p-6 rounded-2xl w-full max-w-md shadow-2xl relative max-h-[92vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-white"
        >
          ✕
        </button>
        <h2 className="text-xl font-bold mb-4 border-b border-gray-600 pb-4 flex items-center gap-2">
          <CalendarPlus className="text-[#9aa486]" /> 內部代客預約
        </h2>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm mb-1.5 text-slate-300">客人姓名 *</label>
              <input
                type="text"
                className="w-full p-2.5 rounded-lg bg-gray-700 text-white outline-none focus:ring-2 focus:ring-[#9aa486] border border-gray-600"
                value={rebookCustomer.name}
                onChange={(e) => setRebookCustomer({ ...rebookCustomer, name: e.target.value })}
                placeholder="例如: 王大明"
              />
            </div>
            <div>
              <label className="block text-sm mb-1.5 text-slate-300">聯絡電話</label>
              <input
                type="text"
                className="w-full p-2.5 rounded-lg bg-gray-700 text-white outline-none focus:ring-2 focus:ring-[#9aa486] border border-gray-600"
                value={rebookCustomer.phone}
                onChange={(e) => setRebookCustomer({ ...rebookCustomer, phone: e.target.value })}
                placeholder="09XX... 或 LINE"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm mb-1.5 text-slate-300">指定顧問 (已為您帶入)</label>
            <select
              className="w-full p-2.5 rounded-lg bg-gray-700 text-white outline-none focus:ring-2 focus:ring-[#9aa486] border border-gray-600"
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
            <label className="block text-sm mb-1.5 text-slate-300">選擇日期</label>
            <input
              type="date"
              min={getLocalDateStr()}
              className="w-full p-2.5 rounded-lg bg-gray-700 text-white outline-none focus:ring-2 focus:ring-[#9aa486] border border-gray-600"
              value={rebookFormData.date}
              onChange={(e) => setRebookFormData({ ...rebookFormData, date: e.target.value, timeSlots: [] })}
            />
          </div>

          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label className="block text-sm text-slate-300">選擇時段 (可複選) *</label>
              {selectedSlots.length > 0 && (
                <span className="text-xs text-[#e3b5a1] font-bold">
                  已選 {selectedSlots.length} 節 ({selectedSlots.length * 0.5} hr): {formatTimeSlots(selectedSlots)}
                </span>
              )}
            </div>
            {!rebookFormData.date || !rebookFormData.consultant ? (
              <div className="text-[13px] text-gray-400 bg-gray-800 p-3 rounded-lg text-center border-dashed border border-gray-600">
                請先確認上方「顧問」與「日期」
              </div>
            ) : rebookAvailableSlots.length === 0 ? (
              <div className="text-[13px] text-rose-400 bg-rose-900/20 p-3 rounded-lg text-center border border-rose-900/50">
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
                      className={`py-2 text-xs rounded-lg border font-bold transition-colors ${
                        active
                          ? 'bg-[#9aa486] text-[#192039] border-[#9aa486] shadow-md'
                          : 'bg-gray-700 text-slate-300 border-gray-600 hover:bg-gray-600'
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
            <label className="block text-sm mb-1.5 text-slate-300">預約項目 (已為您帶入上次項目)</label>
            <select
              className="w-full p-2.5 rounded-lg bg-gray-700 text-white outline-none focus:ring-2 focus:ring-[#9aa486] border border-gray-600"
              value={rebookFormData.service}
              onChange={(e) => setRebookFormData({ ...rebookFormData, service: e.target.value })}
            >
              <option value="">請選擇項目</option>
              {SERVICE_TYPES.map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-8 flex justify-end space-x-3">
          <button
            type="button"
            className="px-4 py-2.5 bg-gray-700 rounded-lg hover:bg-gray-600 transition-colors text-sm font-bold"
            onClick={onClose}
          >
            取消
          </button>
          <button
            type="button"
            disabled={isRebooking}
            className="px-6 py-2.5 bg-[#9aa486] hover:bg-[#868f74] disabled:opacity-60 rounded-lg text-[#192039] font-bold transition-colors shadow-lg"
            onClick={onSubmit}
          >
            {isRebooking ? '送出中...' : '確認送出預約'}
          </button>
        </div>
      </div>
    </div>
  );
}
