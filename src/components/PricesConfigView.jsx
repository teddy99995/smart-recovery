import { useState } from 'react';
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
  ChevronDown,
  Award,
  ChevronsUpDown,
} from 'lucide-react';

function AccordionSection({
  isOpen,
  onToggle,
  icon,
  title,
  summary,
  accentClass = 'bg-[#faf9f6] border-stone-200/80',
  children,
}) {
  return (
    <section
      className={`rounded-3xl border transition-all overflow-hidden shadow-[0_2px_12px_-4px_rgba(25,32,57,0.06)] ${accentClass}`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="w-full px-4 sm:px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-black/[0.02] transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="shrink-0">{icon}</span>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-[15px] font-black text-[#192039] truncate">{title}</h3>
            {summary && (
              <p className="text-[11px] font-bold text-slate-500 mt-0.5 truncate tabular-nums">
                {summary}
              </p>
            )}
          </div>
        </div>
        <span
          className={`w-8 h-8 rounded-xl bg-white border border-stone-200/80 flex items-center justify-center text-[#192039] shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180 bg-[#192039] text-[#e3b5a1] border-[#192039]' : ''
          }`}
        >
          <ChevronDown size={16} />
        </span>
      </button>

      {isOpen && (
        <div className="px-4 sm:px-6 pb-5 pt-2 border-t border-stone-200/70 animate-fade-up">
          {children}
        </div>
      )}
    </section>
  );
}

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
  const [openSections, setOpenSections] = useState({
    products: true,
    plans: false,
    lineNotify: false,
    rules: false,
  });

  const toggleSection = (key) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const allExpanded = Object.values(openSections).every(Boolean);
  const toggleAllSections = () => {
    const next = !allExpanded;
    setOpenSections({
      products: next,
      plans: next,
      lineNotify: next,
      rules: next,
    });
  };

  const servicesCount = (priceList.services || []).length;
  const addonsCount = (priceList.addons || []).length;
  const hasFreeNotify = Boolean(
    (studioConfigDraft.telegramBotToken && studioConfigDraft.telegramChatId) ||
      studioConfigDraft.discordWebhookUrl
  );
  const lineSummary = [
    studioConfigDraft.lineOaBasicId || '尚未填 @ID',
    hasFreeNotify ? '免費通知已啟用' : '僅基本通知',
  ].join(' · ');

  return (
    <div className="bg-white rounded-[24px] p-4 sm:p-6 md:p-8 border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] m-3 sm:m-6 animate-fade-up space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="bg-[#192039] p-2 rounded-xl shrink-0">
            <Package className="text-[#e3b5a1]" size={22} />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-black text-[#192039] truncate">
              商品與商業邏輯設定
            </h2>
            <p className="text-[11px] font-bold text-slate-400">
              雲端即時連動・點擊各區塊標題即可展開或收合
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleAllSections}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#f6f5f0] hover:bg-[#e3b5a1]/25 border border-stone-200/80 text-xs font-bold text-[#192039] transition-colors shrink-0"
        >
          <ChevronsUpDown size={14} className="text-[#8e5b46]" />
          {allExpanded ? '全部收合' : '全部展開'}
        </button>
      </div>

      {/* 1. 單次服務與周邊 */}
      <AccordionSection
        isOpen={openSections.products}
        onToggle={() => toggleSection('products')}
        icon={<Zap size={18} className="text-[#9aa486]" />}
        title="單次服務與周邊（連動收銀機）"
        summary={`基礎服務 ${servicesCount} 項 · 加價購與周邊 ${addonsCount} 項`}
        accentClass="bg-[#f6f5f0] border-stone-200/80"
      >
        <div className="space-y-3 mb-5 pt-2">
          <div className="space-y-1">
            <div className="text-xs font-bold text-slate-400">主打基礎服務</div>
            <p className="text-[11px] font-medium text-slate-400">
              💡 項目名稱含「30分」、「60分」、「首次」、「加時」將自動連動一鍵結帳金額。
            </p>
          </div>
          {(priceList.services || []).map((item, index) => (
            <div
              key={`s-${index}`}
              className="flex justify-between items-center gap-3 bg-white border border-stone-200/80 p-3.5 rounded-2xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.06)]"
            >
              <span className="font-bold text-sm text-[#192039] min-w-0 break-words">
                {item.name}
              </span>
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-black text-[#7e8a69] tabular-nums">${item.price}</span>
                <button
                  type="button"
                  onClick={() => handleDeleteProduct('services', index)}
                  className="text-rose-300 hover:text-rose-500 transition-colors p-1"
                  aria-label={`刪除 ${item.name}`}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}

          <div className="text-xs font-bold text-slate-400 pt-2">加價購與周邊商品</div>
          {(priceList.addons || []).map((item, index) => (
            <div
              key={`a-${index}`}
              className="flex justify-between items-center gap-3 bg-white border border-stone-200/80 p-3.5 rounded-2xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.06)]"
            >
              <div className="min-w-0">
                <span className="font-bold text-sm text-[#192039] break-words">{item.name}</span>
                {item.commission > 0 && (
                  <span className="ml-2 text-[11px] text-amber-700 font-bold tabular-nums">
                    (抽成 ${item.commission})
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-black text-[#192039] tabular-nums">${item.price}</span>
                <button
                  type="button"
                  onClick={() => handleDeleteProduct('addons', index)}
                  className="text-rose-300 hover:text-rose-500 transition-colors p-1"
                  aria-label={`刪除 ${item.name}`}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleAddProduct}
          className="bg-[#9aa486]/10 border border-[#9aa486]/25 rounded-2xl p-3 flex flex-col gap-2.5"
        >
          <div className="flex flex-col sm:flex-row gap-2">
            <select
              value={newProduct.type}
              onChange={(e) => setNewProduct({ ...newProduct, type: e.target.value })}
              className="w-full sm:w-36 px-3 py-2.5 bg-white border border-stone-200/80 rounded-xl text-sm outline-none font-bold text-slate-700 focus:ring-2 focus:ring-[#9aa486]/50 shrink-0"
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
          <div className="flex flex-wrap sm:flex-nowrap gap-2">
            <input
              type="number"
              required
              placeholder="$ 價格"
              value={newProduct.price}
              onChange={(e) => setNewProduct({ ...newProduct, price: e.target.value })}
              className="flex-1 min-w-[110px] px-3 py-2.5 bg-white border border-stone-200/80 rounded-xl text-sm outline-none font-bold text-slate-700 focus:ring-2 focus:ring-[#9aa486]/50 tabular-nums"
            />
            {newProduct.type === 'addons' && (
              <input
                type="number"
                placeholder="$ 顧問抽成"
                value={newProduct.commission}
                onChange={(e) => setNewProduct({ ...newProduct, commission: e.target.value })}
                className="flex-1 min-w-[110px] px-3 py-2.5 bg-white border border-stone-200/80 rounded-xl text-sm outline-none font-bold text-amber-700 focus:ring-2 focus:ring-amber-300 tabular-nums"
                title="若賣出此商品，顧問可獲得的固定獎金"
              />
            )}
            <button
              type="submit"
              className="w-full sm:w-auto bg-[#9aa486] hover:bg-[#868f74] text-white px-5 py-2.5 rounded-xl transition-colors shadow-sm flex items-center justify-center gap-1 shrink-0 font-bold text-sm"
            >
              <Plus size={16} /> 新增項目
            </button>
          </div>
        </form>
      </AccordionSection>

      {/* 2. 儲值套票方案 */}
      <AccordionSection
        isOpen={openSections.plans}
        onToggle={() => toggleSection('plans')}
        icon={<Ticket size={18} className="text-[#c58e75]" />}
        title="儲值套票方案（連動前台與紀錄庫）"
        summary={`共 ${depositPlans.length} 種方案・支援直接編輯與即時同步`}
        accentClass="bg-[#f6f5f0] border-stone-200/80"
      >
        <div className="space-y-3 mb-5 pt-2">
          {depositPlans.length === 0 && (
            <p className="text-slate-400 text-sm text-center py-6">尚無套票方案</p>
          )}
          {depositPlans.map((plan) => (
            <div
              key={plan.id}
              className="bg-white border border-stone-200/80 p-3.5 rounded-2xl hover:border-[#192039]/30 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.06)] transition-all duration-200"
            >
              {editingPlanId === plan.id ? (
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <input
                    type="text"
                    value={editPlanForm.label}
                    onChange={(e) => setEditPlanForm({ ...editPlanForm, label: e.target.value })}
                    className="flex-1 min-w-[120px] px-2.5 py-2 bg-[#f6f5f0] border border-stone-200/80 rounded-lg text-sm font-bold outline-none"
                    placeholder="方案名稱"
                  />
                  <input
                    type="number"
                    value={editPlanForm.sessions}
                    onChange={(e) => setEditPlanForm({ ...editPlanForm, sessions: e.target.value })}
                    className="w-20 px-2.5 py-2 bg-[#f6f5f0] border border-stone-200/80 rounded-lg text-sm font-bold outline-none tabular-nums"
                    placeholder="堂數"
                  />
                  <input
                    type="number"
                    value={editPlanForm.defaultPrice}
                    onChange={(e) =>
                      setEditPlanForm({ ...editPlanForm, defaultPrice: e.target.value })
                    }
                    className="w-28 px-2.5 py-2 bg-[#f6f5f0] border border-stone-200/80 rounded-lg text-sm font-bold outline-none tabular-nums"
                    placeholder="價格"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveEditPlan(plan.id)}
                    className="p-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600"
                    title="儲存"
                  >
                    <Check size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingPlanId(null)}
                    className="p-2 bg-stone-200 text-slate-600 rounded-lg hover:bg-stone-300"
                    title="取消"
                  >
                    <X size={16} />
                  </button>
                </div>
              ) : (
                <div className="flex justify-between items-center gap-3">
                  <span className="font-bold text-sm text-[#192039] min-w-0 break-words">
                    {plan.label}{' '}
                    <span className="text-[#c58e75] ml-1 tabular-nums">({plan.sessions}堂)</span>
                  </span>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="font-black text-[#192039] tabular-nums">
                      ${Number(plan.defaultPrice || 0).toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleStartEditPlan(plan)}
                      className="text-slate-400 hover:text-[#192039] transition-colors p-1"
                      title="編輯方案"
                    >
                      <Edit2 size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePlan(plan.id, plan.label)}
                      className="text-rose-300 hover:text-rose-500 transition-colors p-1"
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
          className="bg-[#192039]/[0.04] border border-[#192039]/10 rounded-2xl p-3 grid grid-cols-2 sm:flex sm:items-center gap-2"
        >
          <input
            type="text"
            required
            placeholder="方案名稱..."
            value={newPlan.label}
            onChange={(e) => setNewPlan({ ...newPlan, label: e.target.value })}
            className="col-span-2 sm:flex-1 min-w-0 px-3 py-2.5 bg-white border border-stone-200/80 rounded-xl text-sm outline-none font-bold text-slate-700 focus:ring-2 focus:ring-[#192039]/30"
          />
          <input
            type="number"
            required
            placeholder="堂數"
            value={newPlan.sessions}
            onChange={(e) => setNewPlan({ ...newPlan, sessions: e.target.value })}
            className="w-full sm:w-20 px-3 py-2.5 bg-white border border-stone-200/80 rounded-xl text-sm outline-none font-bold text-slate-700 focus:ring-2 focus:ring-[#192039]/30 tabular-nums"
            title="輸入增加的堂數"
          />
          <input
            type="number"
            required
            placeholder="$ 價格"
            value={newPlan.defaultPrice}
            onChange={(e) => setNewPlan({ ...newPlan, defaultPrice: e.target.value })}
            className="w-full sm:w-28 px-3 py-2.5 bg-white border border-stone-200/80 rounded-xl text-sm outline-none font-bold text-slate-700 focus:ring-2 focus:ring-[#192039]/30 tabular-nums"
          />
          <button
            type="submit"
            className="col-span-2 sm:w-auto bg-[#192039] hover:bg-[#232d48] text-[#e3b5a1] px-4 py-2.5 rounded-xl transition-colors shadow-sm flex items-center justify-center gap-1 font-bold text-sm shrink-0"
          >
            <Plus size={16} /> 新增方案
          </button>
        </form>
      </AccordionSection>

      {/* 3. 官方 LINE OA、地圖與免費通知通道 */}
      <AccordionSection
        isOpen={openSections.lineNotify}
        onToggle={() => toggleSection('lineNotify')}
        icon={<MessageCircle size={18} className="text-[#06C755]" />}
        title="官方 LINE OA・地圖・通知通道設定"
        summary={lineSummary}
        accentClass="bg-gradient-to-br from-[#f4faf6] via-[#faf9f6] to-[#f6f5f0] border-[#06C755]/25"
      >
        <div className="pt-2 space-y-4">
          {studioConfigSaved && (
            <div className="inline-block text-xs font-bold px-3 py-1.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 animate-fade-up">
              ✅ 設定已儲存並即時同步至前台！
            </div>
          )}

          <form onSubmit={handleSaveStudioConfig} className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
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

            {/* 旗艦內部零額度分流通知中心 */}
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

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="flex-1 bg-white/85 border border-[#9aa486]/35 rounded-2xl px-4 py-3 text-xs font-bold text-[#4a5738] leading-relaxed">
                已綁定官方 LINE 的客戶，將於預約前一日下午 13:30 自動收到「智理黑金互動預約卡」（含一鍵確認出席、地圖導航與行前評估）。
              </div>

              <button
                type="submit"
                disabled={isSavingStudioConfig}
                className="w-full sm:w-auto shrink-0 bg-[#192039] hover:bg-[#232d48] text-[#e3b5a1] px-6 py-3 rounded-2xl text-sm font-bold shadow-sm transition-all disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {studioConfigSaved ? (
                  <Check size={16} />
                ) : (
                  <MessageCircle size={16} className="text-[#06C755]" />
                )}
                <span>{isSavingStudioConfig ? '儲存中...' : '儲存旗艦通知與連結設定'}</span>
              </button>
            </div>
          </form>
        </div>
      </AccordionSection>

      {/* 4. 內部抽成與激勵獎金規則 */}
      <AccordionSection
        isOpen={openSections.rules}
        onToggle={() => toggleSection('rules')}
        icon={<Award size={18} className="text-[#b87b62]" />}
        title="內部抽成與激勵獎金規則（自動套用薪資結算）"
        summary="基本 50% · 滿 40 堂 55% · 指定客 60% · 轉單獎金 $500–$2,000"
        accentClass="bg-[#faf9f6] border-stone-200/80"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 pt-2">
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
              className="flex justify-between items-center bg-white border border-stone-200/80 p-3.5 rounded-xl"
            >
              <span className="font-bold text-xs text-slate-500">{rule.name}</span>
              <span className="font-black text-[13px] text-[#192039] tabular-nums">{rule.value}</span>
            </div>
          ))}
        </div>
      </AccordionSection>
    </div>
  );
}
