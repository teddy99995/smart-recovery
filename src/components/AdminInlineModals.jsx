import { showToast } from '../utils/uiFeedback';
import { Key, Edit2, CheckCircle, X, Check } from 'lucide-react';
import { formatDateTimeLocal, getLocalDateStr, copyToClipboard, sortTimeSlots } from '../utils/shared';
import {
  getAppointmentDurationMinutes,
  isAppointmentExtraTime,
  formatBookingTimeRange,
  getRequiredSlotsForBooking
} from '../utils/bookingSlots';

export default function AdminInlineModals({
  currentUser,
  canOperateAllStore = true,
  teamMembers,
  displayTeam,
  showLoginModal,
  setShowLoginModal,
  handleLogin,
  isManualLogin,
  setIsManualLogin,
  loginForm,
  setLoginForm,
  showPwdModal,
  setShowPwdModal,
  userNewPwd,
  setUserNewPwd,
  handleUpdatePassword,
  editingRevenue,
  setEditingRevenue,
  handleUpdateRevenue,
  editingAppt,
  setEditingAppt,
  editFormData,
  setEditFormData,
  editAvailableSlots,
  handleToggleEditSlot,
  isSavingEditAppt,
  handleSaveEditAppt,
  receiptCopyBanner,
  setReceiptCopyBanner,
  receiptCopied,
  setReceiptCopied,
}) {
  return (
    <>
      {/* 登入彈窗 */}
      {showLoginModal && (
        <div
          className="fixed inset-0 bg-[#070d18]/80 backdrop-blur-md flex items-end sm:items-center justify-center z-[100] p-0 sm:p-4"
          onClick={() => setShowLoginModal(false)}
        >
          <div
            className="bg-[#faf9f6] rounded-t-[28px] sm:rounded-3xl w-full sm:max-w-sm border-t sm:border border-[#e3b5a1]/35 shadow-[0_-20px_50px_rgba(0,0,0,0.6)] sm:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.45)] relative overflow-hidden animate-sheet-up sm:animate-fade-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="brand-card-surface px-6 pt-3 pb-4 text-center relative">
              <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-3 sm:hidden" />
              <button
                type="button"
                onClick={() => setShowLoginModal(false)}
                className="absolute top-3.5 right-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/75 hover:text-[#e3b5a1] flex items-center justify-center transition-colors"
                aria-label="關閉"
              >
                ✕
              </button>
              <p className="text-[10px] font-bold tracking-[0.24em] text-[#e3b5a1]/85 uppercase">
                Smart Recovery Staff
              </p>
              <h2 className="text-lg font-black text-white tracking-tight mt-0.5">管理員入口</h2>
              <div className="brand-hairline w-full mt-3 opacity-80" />
            </div>
            <div className="p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:pb-6">
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="flex justify-between items-center mb-1">
                  <label className="text-sm font-bold text-slate-600">選擇帳號</label>
                  <button
                    type="button"
                    onClick={() => {
                      const nextManual = !isManualLogin;
                      setIsManualLogin(nextManual);
                      if (!nextManual && !displayTeam.some((m) => m.id === loginForm.account)) {
                        setLoginForm({ ...loginForm, account: displayTeam[0]?.id || '' });
                      }
                    }}
                    className="text-xs text-[#192039] hover:text-[#9aa486] hover:underline font-bold transition-colors"
                  >
                    {isManualLogin ? '切換為下拉選單' : '手動輸入帳號'}
                  </button>
                </div>

                {isManualLogin ? (
                  <input
                    type="text"
                    value={loginForm.account}
                    onChange={(e) => setLoginForm({ ...loginForm, account: e.target.value })}
                    className="w-full px-4 py-3 bg-white border border-stone-200/80 rounded-xl outline-none font-bold text-slate-700 focus:ring-2 focus:ring-[#e3b5a1] transition-all"
                    required
                    placeholder="輸入帳號 ID (如: ted)"
                  />
                ) : (
                  <select
                    value={loginForm.account}
                    onChange={(e) => setLoginForm({ ...loginForm, account: e.target.value })}
                    className="w-full px-4 py-3 bg-white border border-stone-200/80 rounded-xl outline-none font-bold focus:ring-2 focus:ring-[#e3b5a1] transition-all"
                  >
                    {displayTeam.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                )}

                <input
                  type="password"
                  value={loginForm.password}
                  onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                  className="w-full px-4 py-3 bg-white border border-stone-200/80 rounded-xl outline-none focus:ring-2 focus:ring-[#e3b5a1] transition-all"
                  required
                  placeholder="輸入密碼"
                />
                <button
                  type="submit"
                  className="w-full bg-[#0b1628] hover:bg-[#192039] text-[#e3b5a1] font-black py-3.5 rounded-xl border border-[#e3b5a1]/30 shadow-md mt-2 transition-all duration-200"
                >
                  登入系統
                </button>
              </form>
              <p className="text-center text-xs text-slate-400 mt-4">
                若忘記密碼，請聯繫管理員於「團隊管理」中協助重設。
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 修改個人密碼彈窗 */}
      {showPwdModal && currentUser && (
        <div
          className="fixed inset-0 bg-[#070d18]/80 backdrop-blur-md flex items-end sm:items-center justify-center z-[120] p-0 sm:p-4"
          onClick={() => setShowPwdModal(false)}
        >
          <div
            className="bg-[#faf9f6] rounded-t-[28px] sm:rounded-3xl w-full sm:max-w-sm border-t sm:border border-[#e3b5a1]/35 shadow-[0_-20px_50px_rgba(0,0,0,0.6)] sm:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.45)] relative overflow-hidden animate-sheet-up sm:animate-fade-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="brand-card-surface px-6 pt-3 pb-4">
              <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-3 sm:hidden" />
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-black text-base text-white flex items-center gap-2">
                  <Key className="text-[#e3b5a1]" size={18} /> 更改我的密碼
                </h3>
                <button
                  type="button"
                  onClick={() => setShowPwdModal(false)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/75 hover:text-[#e3b5a1] flex items-center justify-center transition-colors"
                  aria-label="關閉"
                >
                  ✕
                </button>
              </div>
              <div className="brand-hairline w-full mt-3 opacity-80" />
            </div>
            <div className="p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:pb-6">
              <p className="text-xs text-slate-500 mb-4">輸入您的新密碼，這將會立即生效並同步至系統。</p>
              <input
                type="text"
                value={userNewPwd}
                onChange={(e) => setUserNewPwd(e.target.value)}
                placeholder="請輸入新密碼..."
                className="w-full p-3 bg-white border border-stone-200/80 rounded-xl mb-4 outline-none focus:ring-2 focus:ring-[#e3b5a1] transition-all"
              />
              <button
                type="button"
                onClick={() => handleUpdatePassword(currentUser.id, userNewPwd)}
                className="w-full bg-[#0b1628] hover:bg-[#192039] text-[#e3b5a1] font-black py-3 rounded-xl border border-[#e3b5a1]/30 shadow-md transition-all duration-200"
              >
                確認修改
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 修改營收明細彈窗 */}
      {editingRevenue && (
        <div
          className="fixed inset-0 bg-[#070d18]/75 backdrop-blur-sm z-[250] flex justify-center items-end sm:items-center p-0 sm:p-4"
          onClick={() => setEditingRevenue(null)}
        >
          <div
            className="bg-[#faf9f6] rounded-t-[28px] sm:rounded-3xl w-full sm:max-w-sm border-t sm:border border-[#e3b5a1]/35 shadow-[0_-20px_50px_rgba(0,0,0,0.6)] sm:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.45)] relative overflow-hidden animate-sheet-up sm:animate-fade-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="brand-card-surface px-6 pt-3 pb-4">
              <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-3 sm:hidden" />
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-black text-white flex items-center gap-2 tracking-tight">
                  <Edit2 size={18} className="text-[#e3b5a1]" /> 修改營收明細
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingRevenue(null)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/75 hover:text-[#e3b5a1] flex items-center justify-center transition-colors"
                  aria-label="關閉"
                >
                  ✕
                </button>
              </div>
              <div className="brand-hairline w-full mt-3 opacity-80" />
            </div>

            <form
              onSubmit={handleUpdateRevenue}
              className="p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:pb-6 space-y-4"
            >
              <div>
                <label className="block text-[13px] font-bold text-slate-600 mb-1.5">
                  交易時間 (可修正補單時間)
                </label>
                <input
                  type="datetime-local"
                  step="1"
                  value={formatDateTimeLocal(editingRevenue.date)}
                  onChange={(e) => {
                    if (!e.target.value) return;
                    const parsed = new Date(e.target.value);
                    if (!isNaN(parsed.getTime())) {
                      setEditingRevenue({ ...editingRevenue, date: parsed.toISOString() });
                    }
                  }}
                  className="w-full p-3 bg-white border border-stone-200/80 rounded-xl text-[14px] outline-none focus:ring-2 focus:ring-[#e3b5a1] tabular-nums transition-all"
                  required
                />
              </div>
              <div>
                <label className="block text-[13px] font-bold text-slate-600 mb-1.5">
                  業績歸屬顧問 (收款人)
                </label>
                <select
                  value={editingRevenue.advisorId}
                  onChange={(e) => setEditingRevenue({ ...editingRevenue, advisorId: e.target.value })}
                  className="w-full p-3 bg-white border border-stone-200/80 rounded-xl text-[14px] font-bold outline-none focus:ring-2 focus:ring-[#e3b5a1] transition-all"
                >
                  {teamMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[13px] font-bold text-slate-600 mb-1.5">最終實收金額 ($)</label>
                <input
                  type="number"
                  value={editingRevenue.finalAmount}
                  onChange={(e) => setEditingRevenue({ ...editingRevenue, finalAmount: e.target.value })}
                  className="w-full p-3 bg-white border border-stone-200/80 rounded-xl text-xl font-bold text-rose-600 outline-none focus:ring-2 focus:ring-rose-300 tabular-nums transition-all"
                  required
                />
              </div>

              <div className="flex gap-3 mt-6 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingRevenue(null)}
                  className="flex-1 bg-white border border-stone-200/80 text-slate-600 font-bold py-3.5 rounded-xl hover:bg-stone-100 transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-[#0b1628] hover:bg-[#192039] text-[#e3b5a1] font-black py-3.5 rounded-xl border border-[#e3b5a1]/30 shadow-md transition-all duration-200"
                >
                  儲存修改
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 更改客戶預約時間 (改期) 彈窗 */}
      {editingAppt && (
        <div
          className="fixed inset-0 bg-[#070d18]/75 backdrop-blur-sm flex justify-center items-end sm:items-center z-[300] p-0 sm:p-4"
          onClick={() => setEditingAppt(null)}
        >
          <div
            className="bg-[#faf9f6] text-[#192039] rounded-t-[28px] sm:rounded-3xl w-full sm:max-w-md border-t sm:border border-[#e3b5a1]/40 shadow-[0_-20px_50px_rgba(0,0,0,0.6)] sm:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.5)] relative overflow-hidden max-h-[92dvh] flex flex-col animate-sheet-up sm:animate-fade-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="brand-card-surface px-6 pt-3 pb-4 shrink-0">
              <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-3 sm:hidden" />
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-black flex items-center gap-2 text-[#e3b5a1] tracking-tight">
                  <Edit2 size={18} /> 更改客戶預約時間
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingAppt(null)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/75 hover:text-[#e3b5a1] flex items-center justify-center transition-colors"
                  aria-label="關閉"
                >
                  ✕
                </button>
              </div>
              <div className="brand-hairline w-full mt-3 opacity-80" />
            </div>

            <div className="p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 overflow-y-auto custom-scrollbar">
              <div className="bg-white p-3.5 rounded-2xl border border-stone-200/80 mb-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <p className="text-sm text-slate-600">
                    正在為 <span className="text-[#0b1628] font-black">{editingAppt.name}</span> 修改時間
                  </p>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-[#0b1628] text-[#e3b5a1] tabular-nums">
                      {getAppointmentDurationMinutes(editingAppt)} 分鐘
                    </span>
                    {isAppointmentExtraTime(editingAppt) && (
                      <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-[#fdf3e7] text-[#8e5b46] border border-[#e3b5a1]/70">
                        含加時 +30分
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-sm font-bold text-rose-600 line-through tabular-nums">
                  原預約：{editingAppt.date} {editingAppt.exactDisplayTime} ({editingAppt.advisorName})
                </p>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1.5 text-slate-600">選擇新日期</label>
                    <input
                      type="date"
                      min={getLocalDateStr()}
                      className="w-full p-2.5 rounded-xl bg-white text-[#0b1628] font-bold text-sm outline-none focus:ring-2 focus:ring-[#e3b5a1] border border-stone-200/90 tabular-nums"
                      value={editFormData.date}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, date: e.target.value, timeSlots: [] })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1.5 text-slate-600">負責顧問</label>
                    <select
                      className="w-full p-2.5 rounded-xl bg-white text-[#0b1628] font-bold text-sm outline-none focus:ring-2 focus:ring-[#e3b5a1] border border-stone-200/90 disabled:opacity-65"
                      value={editFormData.advisorId}
                      disabled={!canOperateAllStore}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, advisorId: e.target.value, timeSlots: [] })
                      }
                    >
                      {teamMembers
                        .filter((m) => m.role !== 'staff')
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <label className="block text-xs font-bold text-slate-600">重新勾選時段 (可複選)</label>
                    {Array.isArray(editFormData.timeSlots) && editFormData.timeSlots.length > 0 && (() => {
                      const sortedSel = sortTimeSlots(editFormData.timeSlots);
                      const origDur = getAppointmentDurationMinutes(editingAppt);
                      const isFirst =
                        editingAppt.isFirstTime === 'yes' || editingAppt.customerType === '首次評估';
                      const expectedSlots = getRequiredSlotsForBooking(isFirst ? 'yes' : 'no', origDur);
                      const previewDur =
                        sortedSel.length === expectedSlots
                          ? origDur
                          : isFirst && sortedSel.length === 2
                            ? 40
                            : isFirst && sortedSel.length === 3
                              ? 70
                              : sortedSel.length * 30;
                      const rangeText = formatBookingTimeRange(sortedSel, previewDur);
                      return (
                        <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-[#faf1ec] text-[#8e5b46] border border-[#e3b5a1]/70 tabular-nums">
                          {previewDur} 分鐘：{rangeText}
                        </span>
                      );
                    })()}
                  </div>
                  {editAvailableSlots.length === 0 ? (
                    <div className="text-[13px] text-slate-500 bg-white p-3.5 rounded-xl text-center border-dashed border border-stone-300">
                      該日無可預約時段，或顧問未排班
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2 max-h-[176px] overflow-y-auto custom-scrollbar pr-1">
                      {editAvailableSlots.map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => handleToggleEditSlot(slot)}
                          className={`py-2 text-xs rounded-xl border font-bold tabular-nums transition-all duration-200 ${
                            editFormData.timeSlots.includes(slot)
                              ? 'bg-[#0b1628] text-[#e3b5a1] border-[#0b1628] shadow-sm'
                              : 'bg-white text-[#192039] border-stone-200/90 hover:border-[#e3b5a1]'
                          }`}
                        >
                          {slot}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-2.5 border-t border-stone-200/80 pt-4">
                <button
                  type="button"
                  className="px-4 py-2.5 bg-white rounded-xl hover:bg-stone-100 transition-colors text-sm font-bold text-slate-600 border border-stone-200/90"
                  onClick={() => setEditingAppt(null)}
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={isSavingEditAppt}
                  className="px-5 py-2.5 bg-[#0b1628] rounded-xl hover:bg-[#192039] disabled:opacity-60 text-[#e3b5a1] font-black transition-colors border border-[#e3b5a1]/30 shadow-md flex items-center gap-2 text-sm"
                  onClick={handleSaveEditAppt}
                >
                  <CheckCircle size={16} /> {isSavingEditAppt ? '儲存中...' : '儲存新時間'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 結帳／核銷完成 LINE 複製橫幅 */}
      {receiptCopyBanner && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 max-w-md w-[calc(100vw-2.5rem)] bg-[#192039] text-white border border-[#e3b5a1]/40 rounded-2xl shadow-2xl p-4 space-y-3 animate-in fade-in"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[#e3b5a1] tracking-wide">
                ✅ 結帳／核銷完成・可傳送 LINE 確認
              </p>
              <p className="text-xs text-slate-200 mt-1 break-words">{receiptCopyBanner.summary}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setReceiptCopyBanner(null);
                setReceiptCopied(false);
              }}
              aria-label="關閉通知"
              className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors shrink-0"
            >
              <X size={16} />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                const ok = await copyToClipboard(receiptCopyBanner.text);
                if (ok) {
                  setReceiptCopied(true);
                } else {
                  showToast('無法自動複製，請手動複製內容。');
                }
              }}
              className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 shadow-sm ${
                receiptCopied
                  ? 'bg-emerald-500 text-white'
                  : 'bg-[#e3b5a1] hover:bg-[#d8a38c] text-[#192039]'
              }`}
            >
              {receiptCopied ? (
                <>
                  <Check size={14} /> 已複製！可直接貼上 LINE 傳送
                </>
              ) : (
                '📋 一鍵複製 LINE 消費／餘額確認'
              )}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
