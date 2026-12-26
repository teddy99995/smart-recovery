import {
  Package,
  Zap,
  Trash2,
  Plus,
  Ticket,
  Check,
  X,
  Edit2,
  MessageCircle,
} from 'lucide-react';

export default function PricesConfigView({
  priceList,
  newProduct,
  setNewProduct,
  handleAddProduct,
  handleDeleteProduct,
  depositPlans,
  editingPlanId,
  setEditingPlanId,
  editPlanForm,
  setEditPlanForm,
  handleStartEditPlan,
  handleSaveEditPlan,
  handleDeletePlan,
  newPlan,
  setNewPlan,
  handleAddPlan,
  studioConfigDraft,
  setStudioConfigDraft,
  studioConfigSaved,
  isSavingStudioConfig,
  handleSaveStudioConfig,
}) {
  return (
    <div className="bg-white rounded-[24px] p-6 md:p-8 border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] m-6 animate-fade-up">
      <div className="flex items-center gap-3 mb-8 border-b border-slate-100 pb-5">
        <div className="bg-[#192039] p-2 rounded-xl">
          <Package className="text-[#e3b5a1]" size={24} />
        </div>
        <h2 className="text-xl font-black text-[#192039]">商品與商業邏輯設定 (雲端連動)</h2>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 mb-10">
        {/* 單次服務與周邊 */}
        <div className="flex flex-col h-full bg-[#f6f5f0] p-6 rounded-3xl border border-stone-200/80">
          <h3 className="text-[15px] font-bold text-[#192039] mb-4 flex items-center gap-2">
            <Zap size={18} className="text-[#9aa486]" /> 單次服務與周邊 (連動收銀機)
          </h3>

          <div className="space-y-3 flex-1 mb-6 overflow-y-auto pr-2 max-h-[350px] custom-scrollbar">
            <div className="text-xs font-bold text-slate-400 mb-2">主打基礎服務</div>
            {(priceList.services || []).map((item, index) => (
              <div
                key={`s-${index}`}
                className="flex justify-between items-center bg-white border border-stone-200/80 p-3.5 rounded-2xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] hover:shadow-[0_8px_24px_-8px_rgba(25,32,57,0.12)] transition-all duration-200"
              >
                <span className="font-bold text-sm text-[#192039]">{item.name}</span>
                <div className="flex items-center gap-4">
                  <span className="font-black text-[#7e8a69] tabular-nums">${item.price}</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteProduct('services', index)}
                    className="text-rose-300 hover:text-rose-500 transition-colors"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}

            <div className="text-xs font-bold text-slate-400 mt-4 mb-2">加價購與周邊商品</div>
            {(priceList.addons || []).map((item, index) => (
              <div
                key={`a-${index}`}
                className="flex justify-between items-center bg-white border border-stone-200/80 p-3.5 rounded-2xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] hover:shadow-[0_8px_24px_-8px_rgba(25,32,57,0.12)] transition-all duration-200"
              >
                <div>
                  <span className="font-bold text-sm text-[#192039]">{item.name}</span>
                  {item.commission > 0 && (
                    <span className="ml-2 text-[11px] text-amber-700 font-bold tabular-nums">
                      (抽成 ${item.commission})
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-black text-[#192039] tabular-nums">${item.price}</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteProduct('addons', index)}
                    className="text-rose-300 hover:text-rose-500 transition-colors"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddProduct}
            className="bg-[#9aa486]/10 border border-[#9aa486]/25 rounded-2xl p-3 flex flex-col gap-3"
          >
            <div className="flex gap-2">
              <select
                value={newProduct.type}
                onChange={(e) => setNewProduct({ ...newProduct, type: e.target.value })}
                className="w-1/3 px-3 py-2.5 bg-white border border-stone-200/80 rounded-xl text-sm outline-none font-bold text-slate-700 focus:ring-2 focus:ring-[#9aa486]/50 shrink-0"
              >
                <option value="services">基礎服務</option>
                <option value="addons">加價購/周邊</option>
              </select>
              <input
                type="text"
                required
                placeholder="新增項目名稱..."
                value={newProduct.name}
                onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })}
                className="flex-1 min-w-0 px-3 py-2.5 bg-white border border-stone-200/80 rounded-xl text-sm outline-none font-bold text-slate-700 focus:ring-2 focus:ring-[#9aa486]/50"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="number"
                required
                placeholder="$ 價格"
                value={newProduct.price}
                onChange={(e) => setNewProduct({ ...newProduct, price: e.target.value })}
                className="flex-1 px-3 py-2.5 bg-white border border-stone-200/80 rounded-xl text-sm outline-none font-bold text-slate-700 focus:ring-2 focus:ring-[#9aa486]/50 tabular-nums"
              />
              {newProduct.type === 'addons' && (
                <input
                  type="number"
                  placeholder="$ 顧問抽成"
                  value={newProduct.commission}
                  onChange={(e) => setNewProduct({ ...newProduct, commission: e.target.value })}
                  className="flex-1 px-3 py-2.5 bg-white border border-stone-200/80 rounded-xl text-sm outline-none font-bold text-amber-700 focus:ring-2 focus:ring-amber-300 tabular-nums"
                  title="若賣出此商品，顧問可獲得的固定獎金"
                />
              )}
              <button
                type="submit"
                className="bg-[#9aa486] hover:bg-[#868f74] text-white px-5 py-2.5 rounded-xl transition-colors shadow-sm flex items-center justify-center shrink-0 font-bold"
              >
                <Plus size={18} /> 新增
              </button>
            </div>
          </form>
        </div>

        {/* 儲值套票方案 (支援 inline 編輯) */}
        <div className="flex flex-col h-full bg-[#f6f5f0] p-6 rounded-3xl border border-stone-200/80">
          <h3 className="text-[15px] font-bold text-[#192039] mb-4 flex items-center gap-2">
            <Ticket size={18} className="text-[#c58e75]" /> 儲值套票方案 (連動前台)
          </h3>
          <div className="space-y-3 flex-1 mb-6 overflow-y-auto pr-2 max-h-[350px] custom-scrollbar">
            {depositPlans.length === 0 && (
              <p className="text-slate-400 text-sm text-center py-10">尚無套票方案</p>
            )}
            {depositPlans.map((plan) => (
              <div
                key={plan.id}
                className="bg-white border border-stone-200/80 p-3.5 rounded-2xl hover:border-[#192039]/30 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] hover:shadow-[0_8px_24px_-8px_rgba(25,32,57,0.12)] transition-all duration-200"
              >
                {editingPlanId === plan.id ? (
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                    <input
                      type="text"
                      value={editPlanForm.label}
                      onChange={(e) => setEditPlanForm({ ...editPlanForm, label: e.target.value })}
                      className="flex-1 min-w-[100px] px-2.5 py-1.5 bg-[#f6f5f0] border border-stone-200/80 rounded-lg text-sm font-bold outline-none"
                      placeholder="方案名稱"
                    />
                    <input
                      type="number"
                      value={editPlanForm.sessions}
                      onChange={(e) => setEditPlanForm({ ...editPlanForm, sessions: e.target.value })}
                      className="w-16 px-2 py-1.5 bg-[#f6f5f0] border border-stone-200/80 rounded-lg text-sm font-bold outline-none tabular-nums"
                      placeholder="堂數"
                    />
                    <input
                      type="number"
                      value={editPlanForm.defaultPrice}
                      onChange={(e) => setEditPlanForm({ ...editPlanForm, defaultPrice: e.target.value })}
                      className="w-24 px-2 py-1.5 bg-[#f6f5f0] border border-stone-200/80 rounded-lg text-sm font-bold outline-none tabular-nums"
                      placeholder="價格"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveEditPlan(plan.id)}
                      className="p-1.5 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600"
                      title="儲存"
                    >
                      <Check size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingPlanId(null)}
                      className="p-1.5 bg-stone-200 text-slate-600 rounded-lg hover:bg-stone-300"
                      title="取消"
                    >
                      <X size={16} />
                    </button>
                  </div>
                ) : (
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-sm text-[#192039]">
                      {plan.label}{' '}
                      <span className="text-[#c58e75] ml-1 tabular-nums">({plan.sessions}堂)</span>
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="font-black text-[#192039] tabular-nums">
                        ${Number(plan.defaultPrice || 0).toLocaleString()}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleStartEditPlan(plan)}
                        className="text-slate-400 hover:text-[#192039] transition-colors"
                        title="編輯方案"
                      >
                        <Edit2 size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePlan(plan.id, plan.label)}
                        className="text-rose-300 hover:text-rose-500 transition-colors"
                        title="刪除方案"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddPlan}
            className="bg-[#192039]/[0.04] border border-[#192039]/10 rounded-2xl p-2.5 flex items-center gap-2 flex-wrap sm:flex-nowrap"
          >
            <input
              type="text"
              required
              placeholder="方案名稱..."
              value={newPlan.label}
              onChange={(e) => setNewPlan({ ...newPlan, label: e.target.value })}
              className="flex-1 min-w-0 px-3 py-2.5 bg-white border border-stone-200/80 rounded-xl text-sm outline-none font-bold text-slate-700 focus:ring-2 focus:ring-[#192039]/30"
            />
            <input
              type="number"
              required
              placeholder="堂數"
              value={newPlan.sessions}
              onChange={(e) => setNewPlan({ ...newPlan, sessions: e.target.value })}
              className="w-20 px-3 py-2.5 bg-white border border-stone-200/80 rounded-xl text-sm outline-none font-bold text-slate-700 focus:ring-2 focus:ring-[#192039]/30 tabular-nums"
              title="輸入增加的堂數"
            />
            <input
              type="number"
              required
              placeholder="$ 價格"
              value={newPlan.defaultPrice}
              onChange={(e) => setNewPlan({ ...newPlan, defaultPrice: e.target.value })}
              className="w-24 px-3 py-2.5 bg-white border border-stone-200/80 rounded-xl text-sm outline-none font-bold text-slate-700 focus:ring-2 focus:ring-[#192039]/30 tabular-nums"
            />
            <button
              type="submit"
              className="bg-[#192039] hover:bg-[#232d48] text-[#e3b5a1] p-2.5 rounded-xl transition-colors shadow-sm"
            >
              <Plus size={18} />
            </button>
          </form>
        </div>
      </div>

      {/* 官方 LINE OA 自動提醒與店內報到設定 */}
      <div className="mb-10 bg-gradient-to-br from-[#f4faf6] via-[#faf9f6] to-[#f6f5f0] p-6 rounded-3xl border border-[#06C755]/25 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.06)]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="text-[16px] font-black text-[#192039] flex items-center gap-2">
            <span>💬 官方 LINE OA 自動提醒與店內報到設定</span>
          </h3>
          {studioConfigSaved && (
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 animate-fade-up">
              ✅ 設定已儲存並即時同步至前台！
            </span>
          )}
        </div>

        <form onSubmit={handleSaveStudioConfig} className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs sm:text-sm font-bold text-[#192039] mb-1.5">
                LINE 官方帳號 ID（@開頭，選填但強烈建議）
              </label>
              <input
                type="text"
                placeholder="例如：@123abcd"
                value={studioConfigDraft.lineOaBasicId}
                onChange={(e) =>
                  setStudioConfigDraft((prev) => ({ ...prev, lineOaBasicId: e.target.value }))
                }
                onBlur={(e) => {
                  const trimmed = e.target.value.trim();
                  if (trimmed && !trimmed.startsWith('@')) {
                    setStudioConfigDraft((prev) => ({ ...prev, lineOaBasicId: `@${trimmed}` }));
                  }
                }}
                className="w-full px-4 py-3 bg-white border border-stone-200/90 rounded-2xl text-sm font-bold text-[#192039] outline-none focus:ring-2 focus:ring-[#06C755]/40 transition-all"
              />
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                填入 @ID 後，客戶點擊「綁定 LINE 提醒」會直接開啟對話框並自動打好「綁定 09xxxxxxxx」，客戶只需按傳送即可完成綁定！
              </p>
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-bold text-[#192039] mb-1.5">
                LINE 加好友備用連結
              </label>
              <input
                type="url"
                placeholder="https://lin.ee/SaYoB3y"
                value={studioConfigDraft.lineOaInviteUrl}
                onChange={(e) =>
                  setStudioConfigDraft((prev) => ({ ...prev, lineOaInviteUrl: e.target.value }))
                }
                className="w-full px-4 py-3 bg-white border border-stone-200/90 rounded-2xl text-sm font-bold text-[#192039] outline-none focus:ring-2 focus:ring-[#06C755]/40 transition-all"
              />
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                當未填寫 @ID 或客戶以非手機號碼預約時，將自動導向此官方 LINE 加好友連結並協助複製綁定碼。
              </p>
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-bold text-[#192039] mb-1.5">
                🗺️ 工作室 Google 地圖導航連結（顯示於 LINE 黑金預約卡）
              </label>
              <input
                type="url"
                placeholder="例如：https://maps.app.goo.gl/..."
                value={studioConfigDraft.studioMapsUrl || ''}
                onChange={(e) =>
                  setStudioConfigDraft((prev) => ({ ...prev, studioMapsUrl: e.target.value }))
                }
                className="w-full px-4 py-3 bg-white border border-stone-200/90 rounded-2xl text-sm font-bold text-[#192039] outline-none focus:ring-2 focus:ring-[#e3b5a1] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-bold text-[#192039] mb-1.5">
                ⭐ Google 地圖五星好評短連結（帶入課後 48hr 好評邀請）
              </label>
              <input
                type="url"
                placeholder="例如：https://g.page/r/.../review"
                value={studioConfigDraft.googleReviewUrl || ''}
                onChange={(e) =>
                  setStudioConfigDraft((prev) => ({ ...prev, googleReviewUrl: e.target.value }))
                }
                className="w-full px-4 py-3 bg-white border border-stone-200/90 rounded-2xl text-sm font-bold text-[#192039] outline-none focus:ring-2 focus:ring-[#e3b5a1] transition-all"
              />
            </div>
          </div>

          {/* 旗艦內部零額度分流通知中心（Telegram / Discord + 省 LINE 200 則開關） */}
          <div className="bg-white/90 border border-stone-200/80 rounded-2xl p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-black text-[#192039]">
                  🔔 旗艦內部通知分流（選填・把每月 200 則免費 LINE 額度全留給客人）
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  串接免費無限則數的 Telegram 或 Discord 後，可關閉老闆個人 LINE 推播，到店報到與新預約皆即時免費震動通知！
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-[#192039] bg-[#f6f5f0] px-3 py-1.5 rounded-xl border border-stone-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={studioConfigDraft.internalLinePushEnabled !== false}
                  onChange={(e) =>
                    setStudioConfigDraft((prev) => ({
                      ...prev,
                      internalLinePushEnabled: e.target.checked,
                    }))
                  }
                  className="accent-[#192039]"
                />
                <span>新預約／取消同步推播至老闆個人 LINE</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Telegram Bot Token（選填）"
                value={studioConfigDraft.telegramBotToken || ''}
                onChange={(e) =>
                  setStudioConfigDraft((prev) => ({
                    ...prev,
                    telegramBotToken: e.target.value,
                  }))
                }
                className="px-3.5 py-2.5 bg-[#f6f5f0] border border-stone-200/80 rounded-xl text-xs font-bold text-[#192039] outline-none focus:bg-white"
              />
              <input
                type="text"
                placeholder="Telegram Chat ID（選填）"
                value={studioConfigDraft.telegramChatId || ''}
                onChange={(e) =>
                  setStudioConfigDraft((prev) => ({
                    ...prev,
                    telegramChatId: e.target.value,
                  }))
                }
                className="px-3.5 py-2.5 bg-[#f6f5f0] border border-stone-200/80 rounded-xl text-xs font-bold text-[#192039] outline-none focus:bg-white"
              />
              <input
                type="url"
                placeholder="Discord Webhook URL（選填）"
                value={studioConfigDraft.discordWebhookUrl || ''}
                onChange={(e) =>
                  setStudioConfigDraft((prev) => ({
                    ...prev,
                    discordWebhookUrl: e.target.value,
                  }))
                }
                className="px-3.5 py-2.5 bg-[#f6f5f0] border border-stone-200/80 rounded-xl text-xs font-bold text-[#192039] outline-none focus:bg-white"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <div className="flex-1 bg-white/85 border border-[#9aa486]/35 rounded-2xl px-4 py-3 text-xs font-bold text-[#4a5738] leading-relaxed">
              已綁定官方 LINE 的客戶，將於預約前一日下午 13:30 自動收到「智理黑金互動預約卡」（含一鍵確認出席、地圖導航與行前評估）。
            </div>

            <button
              type="submit"
              disabled={isSavingStudioConfig}
              className="shrink-0 bg-[#192039] hover:bg-[#232d48] text-[#e3b5a1] px-6 py-3 rounded-2xl text-sm font-bold shadow-sm transition-all disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {studioConfigSaved ? <Check size={16} /> : <MessageCircle size={16} className="text-[#06C755]" />}
              <span>{isSavingStudioConfig ? '儲存中...' : '儲存旗艦通知與連結設定'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* 底部抽成與獎金規則 */}
      <div className="pt-6 border-t border-stone-200/80">
        <h3 className="text-sm font-bold text-[#192039] mb-4 flex items-center gap-2">
          <span className="w-1.5 h-4 bg-[#192039] rounded-full"></span>
          內部抽成與激勵獎金規則 (全自動套用至薪資結算)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
          {[
            { id: 7, name: '基本勞務抽成', value: '50%' },
            { id: 8, name: '月滿40堂抽成', value: '55%' },
            { id: 9, name: '指定客/自帶客', value: '60%' },
            { id: 10, name: '初評轉單 (5次)', value: '獎金 $500 (現領)' },
            { id: 11, name: '初評轉單 (10次)', value: '獎金 $1000 (現領)' },
            { id: 12, name: '初評轉單 (20次)', value: '獎金 $2000 (現領)' },
            { id: 13, name: '初評轉單折抵', value: '全額免費' },
          ].map((rule) => (
            <div
              key={rule.id}
              className="flex justify-between items-center bg-[#f6f5f0] border border-stone-200/80 p-3.5 rounded-xl"
            >
              <span className="font-bold text-xs text-slate-500">{rule.name}</span>
              <span className="font-black text-[13px] text-[#192039] tabular-nums">{rule.value}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
