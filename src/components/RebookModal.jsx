import { useState } from 'react';
import { CalendarPlus, Clock, Copy, Check, MessageCircle, Link2 } from 'lucide-react';
import { getLocalDateStr, getDayLabel, copyToClipboard, sortTimeSlots } from '../utils/shared';
import { showToast } from '../utils/uiFeedback';
import {
  REBOOK_PLAN_LIST,
  getBookingPlanByKey,
  getRequiredSlotsForBooking,
  formatBookingTimeRange
} from '../utils/bookingSlots';

const getContiguousRunFrom = (startSlot, availableSlots, count) => {
  const sortedAvail = sortTimeSlots([...new Set(availableSlots || [])]);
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
  onSubmit,
  rebookSuccessInfo = null,
  onClearSuccess
}) {
  const [copiedType, setCopiedType] = useState('');
  if (!isOpen) return null;

  const bookableAdvisors = (teamMembers || []).filter((m) => m.role !== 'staff');

  const handleCopyText = async (text, type, toastMsg) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedType(type);
      showToast(toastMsg, 'success');
      setTimeout(() => setCopiedType(''), 2500);
    }
  };

  if (rebookSuccessInfo) {
    const dayInfo = getDayLabel(rebookSuccessInfo.date);
    const dateLabel = dayInfo?.date
      ? `${rebookSuccessInfo.date} (週${dayInfo.weekday})`
      : rebookSuccessInfo.date;
    const isFirst = rebookSuccessInfo.isFirstTime === 'yes';
    const messageLines = [
      `${rebookSuccessInfo.name} 您好！已為您完成預約安排 ✨`,
      '',
      `📅 預約日期：${dateLabel}`,
      `⏰ 預約時段：${rebookSuccessInfo.exactDisplayTime}（${rebookSuccessInfo.durationMinutes} 分鐘）`,
      `🧑‍💼 負責顧問：${rebookSuccessInfo.advisorName}`,
      `📋 預約項目：${rebookSuccessInfo.service}`,
    ];
    if (isFirst && rebookSuccessInfo.intakeUrl) {
      messageLines.push(
        '',
        '📝 首次來店行前評估（約 1 分鐘）：',
        '為節省現場等待時間，請點擊下方專屬連結填寫主要不適部位、緊繃程度並完成線上簽署（已為您自動帶入基本資料）：',
        rebookSuccessInfo.intakeUrl
      );
    }
    messageLines.push(
      '',
      '🌿 小叮嚀：建議提早 5～10 分鐘抵達；如需改期或取消請於 24 小時前通知我們，期待與您見面！'
    );
    const lineConfirmMessage = messageLines.join('\n');

    return (
      <div
        className="fixed inset-0 bg-[#070d18]/75 backdrop-blur-sm flex justify-center items-end sm:items-center z-[240] p-0 sm:p-4"
        onClick={onClose}
      >
        <div
          className="bg-[#faf9f6] text-[#192039] rounded-t-[28px] sm:rounded-3xl w-full sm:max-w-md shadow-[0_-20px_50px_rgba(0,0,0,0.6)] sm:shadow-2xl border-t sm:border border-[#e3b5a1]/35 relative max-h-[92dvh] flex flex-col overflow-hidden animate-sheet-up sm:animate-fade-up"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="brand-card-surface text-white px-5 sm:px-6 pt-3 pb-4 border-b border-[#e3b5a1]/20 shrink-0">
            <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-black flex items-center gap-2 tracking-tight">
                <Check size={18} className="text-emerald-400" /> 代客預約成功
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-[#e3b5a1] flex items-center justify-center transition-colors"
                aria-label="關閉"
              >
                ✕
              </button>
            </div>
            <div className="brand-hairline w-full mt-3 opacity-80" />
          </div>

          <div className="p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 overflow-y-auto custom-scrollbar space-y-4">
            <div className="bg-emerald-50 border border-emerald-200/90 rounded-2xl p-3.5 space-y-1">
              <p className="text-sm font-black text-emerald-900">
                ✅ 已寫入戰情室與日曆提醒
              </p>
              <p className="text-xs font-bold text-emerald-800/85 tabular-nums">
                {rebookSuccessInfo.name}・{dateLabel} {rebookSuccessInfo.exactDisplayTime}（{rebookSuccessInfo.advisorName}）
              </p>
              {isFirst && rebookSuccessInfo.intakeUrl && (
                <p className="text-[11px] font-bold text-emerald-700 pt-0.5">
                  已自動附上預填基本資料的專屬行前評估連結，客戶填完即自動建檔！
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#192039]">
                LINE 確認訊息預覽
              </label>
              <pre className="whitespace-pre-wrap font-sans text-xs bg-white border border-stone-200/80 rounded-xl p-3.5 text-slate-700 leading-relaxed max-h-56 overflow-y-auto custom-scrollbar">
                {lineConfirmMessage}
              </pre>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() =>
                  handleCopyText(
                    lineConfirmMessage,
                    'message',
                    '已複製 LINE 確認訊息，直接貼回 LINE 傳給客戶即可！'
                  )
                }
                className="w-full py-3 px-4 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white text-sm font-black inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
              >
                {copiedType === 'message' ? <Check size={16} /> : <MessageCircle size={16} />}
                {copiedType === 'message' ? '已複製 LINE 確認訊息！' : '一鍵複製 LINE 確認訊息'}
              </button>

              {rebookSuccessInfo.intakeUrl && (
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(
                      rebookSuccessInfo.intakeUrl,
                      'link',
                      '已複製專屬行前評估連結，可直接貼到 LINE 傳給客戶！'
                    )
                  }
                  className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-[#faf9f6] border border-stone-200/90 text-[#192039] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  {copiedType === 'link' ? <Check size={14} className="text-emerald-600" /> : <Link2 size={14} className="text-[#9aa486]" />}
                  {copiedType === 'link' ? '已複製專屬行前評估連結' : '僅複製專屬行前評估連結'}
                </button>
              )}
            </div>

            <div className="pt-3 border-t border-stone-200/80 flex justify-between items-center gap-3">
              {onClearSuccess ? (
                <button
                  type="button"
                  onClick={() => {
                    setCopiedType('');
                    onClearSuccess();
                  }}
                  className="px-4 py-2.5 bg-white border border-stone-200/80 text-slate-700 rounded-xl hover:bg-stone-100 transition-colors text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Copy size={13} className="text-[#9aa486]" /> 繼續預約下一筆
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 bg-[#192039] hover:bg-[#151b2b] rounded-xl text-[#e3b5a1] font-bold text-sm transition-colors shadow-md"
              >
                完成關閉
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const selectedSlots = sortTimeSlots(rebookFormData.timeSlots);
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
      const prevSlots = sortTimeSlots(prev.timeSlots);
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
      const current = sortTimeSlots(prev.timeSlots);
      if (current.length === 0) {
        const autoRun = getContiguousRunFrom(slot, rebookAvailableSlots, requiredSlots);
        return {
          ...prev,
          timeSlots: autoRun || [slot]
        };
      }
      const next = current.includes(slot)
        ? current.filter((s) => s !== slot)
        : sortTimeSlots([...current, slot]);
      return { ...prev, timeSlots: next };
    });
  };

  const displayRange =
    selectedSlots.length > 0
      ? formatBookingTimeRange(selectedSlots, durationMinutes)
      : '';

  return (
    <div
      className="fixed inset-0 bg-[#070d18]/75 backdrop-blur-sm flex justify-center items-end sm:items-center z-[240] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#faf9f6] text-[#192039] rounded-t-[28px] sm:rounded-3xl w-full sm:max-w-md shadow-[0_-20px_50px_rgba(0,0,0,0.6)] sm:shadow-2xl border-t sm:border border-[#e3b5a1]/35 relative max-h-[92dvh] flex flex-col overflow-hidden animate-sheet-up sm:animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="brand-card-surface text-white px-5 sm:px-6 pt-3 pb-4 border-b border-[#e3b5a1]/20 shrink-0">
          <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-black flex items-center gap-2 tracking-tight">
              <CalendarPlus size={18} className="text-[#e3b5a1]" /> 內部代客預約
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-[#e3b5a1] flex items-center justify-center transition-colors"
              aria-label="關閉"
            >
              ✕
            </button>
          </div>
          <div className="brand-hairline w-full mt-3 opacity-80" />
        </div>

        <div className="p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 overflow-y-auto custom-scrollbar space-y-4">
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
                {bookableAdvisors.map((m) => (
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

          <div>
            <label className="block text-xs font-bold mb-1.5 text-[#192039]">
              備註 / 客戶需求（選填）
            </label>
            <input
              type="text"
              className="w-full p-2.5 rounded-xl bg-white text-[#192039] text-xs sm:text-sm font-medium outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039] border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.06)]"
              value={rebookFormData.needs || ''}
              onChange={(e) =>
                setRebookFormData({ ...rebookFormData, needs: e.target.value })
              }
              placeholder="選填，例如：LINE 詢問右肩緊繃（新客可留白由行前表填寫）"
            />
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
