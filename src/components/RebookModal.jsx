import { CalendarPlus, Clock } from 'lucide-react';
import { getLocalDateStr } from '../utils/shared';
import {
  REBOOK_PLAN_LIST,
  getBookingPlanByKey,
  getRequiredSlotsForBooking,
  formatBookingTimeRange
} from '../utils/bookingSlots';

const getContiguousRunFrom = (startSlot, availableSlots, count) => {
  const sortedAvail = [...new Set(availableSlots || [])].sort();
  const startIdx = sortedAvail.indexOf(startSlot);
  if (startIdx === -1) return null;
  const candidate = sortedAvail.slice(startIdx, startIdx + count);
  if (candidate.length < count) return null;
  for (let i = 0; i < candidate.length - 1; i += 1) {
    const endA = String(candidate[i]).split('-')[1];
    const startB = String(candidate[i + 1]).split('-')[0];
    if (!endA || endA !== startB) return null;
  }
  return candidate;
};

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

  const selectedSlots = Array.isArray(rebookFormData.timeSlots)
    ? [...rebookFormData.timeSlots].sort()
    : [];
  const activePlan =
    getBookingPlanByKey(rebookFormData.planKey) ||
    REBOOK_PLAN_LIST.find(
      (p) =>
        p.isFirstTime === (rebookFormData.isFirstTime === 'yes' ? 'yes' : 'no') &&
        p.durationMinutes === Number(rebookFormData.durationMinutes)
    ) ||
    null;

  const isFirstTime = rebookFormData.isFirstTime === 'yes';
  const durationMinutes =
    Number(rebookFormData.durationMinutes) ||
    activePlan?.durationMinutes ||
    (isFirstTime ? 40 : Math.max(1, selectedSlots.length || 1) * 30);
  const requiredSlots = getRequiredSlotsForBooking(isFirstTime ? 'yes' : 'no', durationMinutes);

  const returnPlans = REBOOK_PLAN_LIST.filter((p) => p.isFirstTime === 'no');
  const firstTimePlans = REBOOK_PLAN_LIST.filter((p) => p.isFirstTime === 'yes');

  const handleSelectPlan = (plan) => {
    setRebookFormData((prev) => {
      const prevSlots = Array.isArray(prev.timeSlots) ? [...prev.timeSlots].sort() : [];
      let nextSlots = [];
      if (prevSlots.length > 0) {
        const autoRun = getContiguousRunFrom(
          prevSlots[0],
          rebookAvailableSlots,
          plan.requiredSlots
        );
        nextSlots = autoRun || [];
      }
      return {
        ...prev,
        planKey: plan.key,
        isFirstTime: plan.isFirstTime,
        durationMinutes: plan.durationMinutes,
        service: plan.serviceType,
        timeSlots: nextSlots
      };
    });
  };

  const handleToggleSlot = (slot) => {
    setRebookFormData((prev) => {
      const current = Array.isArray(prev.timeSlots) ? [...prev.timeSlots].sort() : [];
      if (current.length === 0) {
        const autoRun = getContiguousRunFrom(slot, rebookAvailableSlots, requiredSlots);
        return {
          ...prev,
          timeSlots: autoRun || [slot]
        };
      }
      const next = current.includes(slot)
        ? current.filter((s) => s !== slot)
        : [...current, slot].sort();
      return { ...prev, timeSlots: next };
    });
  };

  const displayRange =
    selectedSlots.length > 0
      ? formatBookingTimeRange(selectedSlots, durationMinutes)
      : '';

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

          {/* Plan Selection (synced with 30/40/60/70/90 booking plans) */}
          <div className="space-y-2.5 bg-white p-3.5 rounded-2xl border border-stone-200/80">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-bold text-[#192039]">
                選擇方案與時長 *
              </label>
              <span className="text-[11px] font-black text-[#5c674c] bg-[#f4f7f0] border border-[#9aa486]/35 px-2 py-0.5 rounded-full tabular-nums inline-flex items-center gap-1">
                <Clock size={11} /> 佔 {requiredSlots} 節
              </span>
            </div>

            <div>
              <span className="block text-[10px] font-bold text-slate-400 mb-1.5">
                舊客回訪
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {returnPlans.map((plan) => {
                  const active = activePlan?.key === plan.key;
                  const shortText =
                    plan.durationMinutes === 90
                      ? '90分 (+30)'
                      : `${plan.durationMinutes} 分鐘`;
                  const subText =
                    plan.durationMinutes === 90
                      ? '加時・3節'
                      : `${plan.requiredSlots} 節`;
                  return (
                    <button
                      key={plan.key}
                      type="button"
                      onClick={() => handleSelectPlan(plan)}
                      className={`py-2 px-1.5 rounded-xl border-2 text-center transition-all tabular-nums ${
                        active
                          ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] shadow-sm'
                          : 'bg-[#faf9f6] text-[#192039] border-stone-200/80 hover:border-[#9aa486]'
                      }`}
                    >
                      <div className="text-xs font-black leading-tight">{shortText}</div>
                      <div
                        className={`text-[10px] font-bold mt-0.5 ${
                          active ? 'text-white/75' : 'text-slate-400'
                        }`}
                      >
                        {subText}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-[10px] font-bold text-slate-400 mb-1.5">
                首次來店（含評估＋調理）
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {firstTimePlans.map((plan) => {
                  const active = activePlan?.key === plan.key;
                  const shortText =
                    plan.durationMinutes === 70 ? '首次 70分 (+30)' : '首次 40 分鐘';
                  const subText =
                    plan.durationMinutes === 70 ? '含加時・佔 3 節' : '標準・佔 2 節';
                  return (
                    <button
                      key={plan.key}
                      type="button"
                      onClick={() => handleSelectPlan(plan)}
                      className={`py-2 px-2 rounded-xl border-2 text-center transition-all tabular-nums ${
                        active
                          ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] shadow-sm'
                          : 'bg-[#faf9f6] text-[#192039] border-stone-200/80 hover:border-[#e3b5a1]'
                      }`}
                    >
                      <div className="text-xs font-black leading-tight">{shortText}</div>
                      <div
                        className={`text-[10px] font-bold mt-0.5 ${
                          active ? 'text-white/75' : 'text-slate-400'
                        }`}
                      >
                        {subText}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1.5 text-[#192039]">指定顧問</label>
              <select
                className="w-full p-2.5 rounded-xl bg-white text-[#192039] text-sm font-semibold outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039] border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.06)]"
                value={rebookFormData.consultant}
                onChange={(e) =>
                  setRebookFormData({ ...rebookFormData, consultant: e.target.value, timeSlots: [] })
                }
              >
                <option value="">請選擇顧問</option>
                {teamMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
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
                onChange={(e) =>
                  setRebookFormData({ ...rebookFormData, date: e.target.value, timeSlots: [] })
                }
              />
            </div>
          </div>

          <div>
            <div className="flex flex-wrap justify-between items-center mb-1.5 gap-2">
              <label className="block text-xs font-bold text-[#192039]">
                選擇時段 (點起始節自動連選) *
              </label>
              {selectedSlots.length > 0 && (
                <span className="text-[11px] bg-[#192039] text-[#e3b5a1] px-2.5 py-0.5 rounded-full font-bold tabular-nums">
                  {durationMinutes} 分鐘：{displayRange}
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
            {selectedSlots.length > 0 && selectedSlots.length !== requiredSlots && (
              <p className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-2">
                💡 此方案建議連續選擇 {requiredSlots} 節時段（目前選了 {selectedSlots.length} 節）。
              </p>
            )}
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
