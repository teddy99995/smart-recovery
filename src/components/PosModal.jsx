import { useState } from 'react';
import { Trash, Minus, Plus, ChevronDown } from 'lucide-react';
import { normalizeContact } from '../utils/shared';

export default function PosModal({
  isOpen,
  onClose,
  priceList,
  depositPlans,
  cart,
  setCart,
  customItem,
  setCustomItem,
  posCustomer,
  setPosCustomer,
  customers,
  todayAppointments = [],
  posApptId,
  onSelectTodayAppt,
  paymentMethod,
  setPaymentMethod,
  calcAdvisor,
  setCalcAdvisor,
  teamMembers,
  isDesignated,
  setIsDesignated,
  calcDiscount,
  setCalcDiscount,
  cartTotal,
  calcFinalAmount,
  handleAddCartItem,
  handleAddCustomItem,
  handleConfirmPayment,
  isSubmittingPos
}) {
  const [selectedPlanIdx, setSelectedPlanIdx] = useState('');
  const [cashReceived, setCashReceived] = useState('');
  const [isCustomItemOpen, setIsCustomItemOpen] = useState(false);

  if (!isOpen) return null;

  const isCustomerReady = Boolean(
    normalizeContact(posCustomer.phone) && (posCustomer.name || '').trim()
  );
  const linkedTodayAppt = posApptId
    ? todayAppointments.find((a) => a.id === posApptId)
    : null;

  const handleUpdateCartQty = (id, delta) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.id === id ? { ...item, qty: (Number(item.qty) || 1) + delta } : item
        )
        .filter((item) => item.qty > 0)
    );
  };

  const parsedCash = Number(cashReceived);
  const hasCashInput = cashReceived !== '' && !Number.isNaN(parsedCash);
  const cashChange = hasCashInput ? parsedCash - calcFinalAmount : 0;

  return (
    <div
      className="fixed inset-0 bg-[#070d18]/80 backdrop-blur-md z-[200] flex justify-center items-end md:items-center p-0 md:p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#faf9f6] rounded-t-[28px] md:rounded-3xl w-full max-w-4xl shadow-[0_-20px_50px_rgba(0,0,0,0.6)] md:shadow-2xl border-t md:border border-[#e3b5a1]/35 relative max-h-[94dvh] flex flex-col overflow-hidden animate-sheet-up md:animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="brand-card-surface text-white px-5 md:px-8 pt-3 pb-4 md:py-5 border-b border-[#e3b5a1]/20 shrink-0">
          <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-3 md:hidden" />
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#e3b5a1]/85 mb-0.5">
                Smart Recovery POS
              </p>
              <h4 className="text-lg md:text-xl font-black tracking-tight text-white">結帳明細計算機</h4>
            </div>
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

        <div className="p-5 md:p-8 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:pb-6 overflow-y-auto custom-scrollbar">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-6">
              <div className="bg-white p-4 rounded-xl border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="block text-xs font-bold text-[#192039]">
                    👤 關聯今日個案 / 綁定客戶 <span className="text-rose-600">*必填</span>
                  </label>
                  {linkedTodayAppt && (
                    <span className="inline-flex items-center gap-1.5 bg-[#192039] text-[#e3b5a1] text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                      <span>已關聯今日預約</span>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectTodayAppt?.('');
                          setPosCustomer({ phone: '', name: '' });
                        }}
                        className="hover:text-white leading-none"
                        title="清除關聯"
                      >
                        ✕
                      </button>
                    </span>
                  )}
                </div>

                <select
                  value={posApptId || ''}
                  onChange={(e) => onSelectTodayAppt?.(e.target.value)}
                  className="w-full min-w-0 p-2.5 bg-[#f6f5f0] border border-stone-200/80 rounded-lg text-sm font-bold text-[#192039] outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039] transition-all tabular-nums"
                >
                  <option value="">快速帶入今日預約個案...</option>
                  {todayAppointments.map((appt) => (
                    <option key={appt.id} value={appt.id}>
                      {`${appt.exactDisplayTime || appt.timeSlots?.[0] || ''} ${appt.name} (${appt.serviceType || '一般'}) — ${appt.status}`}
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="手機號碼 / 客戶ID *"
                    value={posCustomer.phone}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const norm = normalizeContact(raw);
                      const found = norm
                        ? customers.find(
                            (c) => normalizeContact(c.id) === norm || normalizeContact(c.phone) === norm
                          )
                        : null;
                      setPosCustomer((prev) => ({
                        phone: raw,
                        name: found ? found.name || prev.name : prev.name
                      }));
                    }}
                    className={`min-w-0 p-2.5 bg-[#faf9f6] border rounded-lg text-sm font-bold text-[#192039] outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039] tabular-nums ${
                      !normalizeContact(posCustomer.phone) ? 'border-rose-300' : 'border-stone-200/80'
                    }`}
                  />
                  <input
                    type="text"
                    required
                    placeholder="客戶姓名 *"
                    value={posCustomer.name}
                    onChange={(e) => setPosCustomer((prev) => ({ ...prev, name: e.target.value }))}
                    className={`min-w-0 p-2.5 bg-[#faf9f6] border rounded-lg text-sm font-bold text-[#192039] outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039] ${
                      !(posCustomer.name || '').trim() ? 'border-rose-300' : 'border-stone-200/80'
                    }`}
                  />
                </div>

                {(!normalizeContact(posCustomer.phone) || !(posCustomer.name || '').trim()) && (
                  <p className="text-xs font-bold text-rose-600">
                    ⚠️ 請先選擇今日預約個案，或填寫完整的「手機號碼」與「客戶姓名」後才能結帳
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-bold text-[#192039] mb-2">服務快捷鍵 (點擊將自動覆蓋原服務)</label>
                <div className="flex flex-wrap gap-2 mb-4">
                  {priceList.services?.map((s) => (
                    <button
                      key={s.name}
                      type="button"
                      onClick={() => handleAddCartItem(s.name, s.price, 1, true)}
                      className="bg-[#9aa486] hover:bg-[#889373] text-white px-3.5 py-2 rounded-xl text-sm font-bold shadow-[0_2px_12px_-4px_rgba(25,32,57,0.12)] transition-colors tabular-nums"
                    >
                      {s.name} (${s.price})
                    </button>
                  ))}
                </div>

                {depositPlans.length > 0 && (
                  <div className="mb-4">
                    <label className="block text-xs font-bold text-[#192039] mb-1.5">儲值套票（結帳自動加堂）</label>
                    <div className="flex gap-2">
                      <select
                        value={selectedPlanIdx}
                        onChange={(e) => setSelectedPlanIdx(e.target.value)}
                        className="flex-1 min-w-0 p-2.5 bg-white border border-stone-200/80 rounded-xl text-sm font-bold text-[#192039] outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039] tabular-nums"
                      >
                        <option value="">選擇套票方案...</option>
                        {depositPlans.map((plan, i) => (
                          <option key={plan.id || i} value={i}>
                            {plan.label}（+{plan.sessions}堂 / ${Number(plan.defaultPrice || 0).toLocaleString()}）
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedPlanIdx === '') return;
                          const plan = depositPlans[Number(selectedPlanIdx)];
                          if (!plan) return;
                          handleAddCartItem(
                            `${plan.label} (+${plan.sessions}堂)`,
                            plan.defaultPrice,
                            1,
                            false,
                            0,
                            plan.sessions
                          );
                          setSelectedPlanIdx('');
                        }}
                        className="bg-[#192039] hover:bg-[#151b2b] text-[#e3b5a1] px-4 py-2.5 rounded-xl text-sm font-bold shrink-0 shadow-sm transition-colors"
                      >
                        + 加套票
                      </button>
                    </div>
                  </div>
                )}

                <label className="block text-sm font-bold text-[#192039] mb-2">周邊商品與加價購 (點擊可自動累加)</label>
                <div className="flex flex-wrap gap-2 mb-4">
                  {priceList.addons?.map((a) => (
                    <button
                      key={a.name}
                      type="button"
                      onClick={() => handleAddCartItem(a.name, a.price, 1, false, a.commission || 0)}
                      className="bg-white hover:bg-[#f6f5f0] text-[#192039] border border-stone-200/80 hover:border-[#e3b5a1] px-3 py-2 rounded-xl text-sm font-bold shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] flex flex-col items-center transition-colors tabular-nums"
                    >
                      <span>+ {a.name} (${a.price})</span>
                      {a.commission > 0 && (
                        <span className="text-[10px] text-[#9b664f] font-extrabold mt-0.5 tabular-nums">
                          抽成 ${a.commission}
                        </span>
                      )}
                    </button>
                  ))}
                </div>

                <div className="mb-4 rounded-xl border border-stone-200/80 bg-white overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setIsCustomItemOpen((prev) => !prev)}
                    aria-expanded={isCustomItemOpen}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#faf9f6] transition-colors"
                  >
                    <span className="text-xs sm:text-sm font-bold text-[#192039]">
                      新增單次特殊微調／自訂儲值項目
                    </span>
                    <ChevronDown
                      size={16}
                      className={`text-slate-400 transition-transform duration-200 shrink-0 ${
                        isCustomItemOpen ? 'rotate-180 text-[#0b1628]' : ''
                      }`}
                    />
                  </button>
                  {isCustomItemOpen && (
                    <div className="px-3.5 pb-3.5 pt-2 border-t border-stone-100 flex flex-wrap gap-2">
                      <input
                        type="text"
                        placeholder="項目名稱"
                        value={customItem.name}
                        onChange={(e) => setCustomItem({ ...customItem, name: e.target.value })}
                        className="flex-1 min-w-[120px] p-2.5 bg-[#faf9f6] border border-stone-200/80 rounded-xl text-sm text-[#192039] outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#0b1628]"
                      />
                      <input
                        type="number"
                        placeholder="單價$"
                        value={customItem.price}
                        onChange={(e) => setCustomItem({ ...customItem, price: e.target.value })}
                        className="w-20 p-2.5 bg-[#faf9f6] border border-stone-200/80 rounded-xl text-sm text-[#192039] outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#0b1628] tabular-nums"
                      />
                      <input
                        type="number"
                        min="0"
                        placeholder="+堂數"
                        value={customItem.sessions}
                        onChange={(e) => setCustomItem({ ...customItem, sessions: e.target.value })}
                        className="w-20 p-2.5 bg-[#faf9f6] border border-stone-200/80 rounded-xl text-sm text-[#192039] outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#0b1628] tabular-nums"
                        title="若為儲值可填增加堂數"
                      />
                      <span className="self-center font-bold text-stone-400 text-sm">x</span>
                      <input
                        type="number"
                        min="1"
                        placeholder="數量"
                        value={customItem.qty}
                        onChange={(e) => setCustomItem({ ...customItem, qty: e.target.value })}
                        className="w-16 p-2.5 bg-[#faf9f6] border border-stone-200/80 rounded-xl text-sm text-[#192039] outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#0b1628] tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomItem}
                        className="bg-[#0b1628] hover:bg-[#192039] transition-colors text-[#e3b5a1] px-4 py-2.5 rounded-xl font-bold text-sm shadow-sm"
                      >
                        加入
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-[#f6f5f0] p-4 rounded-xl border border-[#e3b5a1]/50 space-y-3.5">
                <div>
                  <label className="block text-sm font-bold text-[#192039] mb-2">🧑‍⚕️ 本次收款人 (必選)</label>
                  <select
                    value={calcAdvisor}
                    onChange={(e) => setCalcAdvisor(e.target.value)}
                    className="w-full text-base p-3 border border-stone-200/80 rounded-xl font-bold text-[#192039] focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039] outline-none transition-all bg-white"
                  >
                    <option value="" disabled>請選擇是誰收的錢...</option>
                    {teamMembers.map((member) => (
                      <option key={member.id} value={member.id}>{member.name}</option>
                    ))}
                  </select>
                </div>

                <label className="flex items-center gap-3 cursor-pointer bg-white p-3 rounded-xl border border-stone-200/80 shadow-sm transition-all hover:border-[#e3b5a1]">
                  <input
                    type="checkbox"
                    checked={isDesignated}
                    onChange={(e) => setIsDesignated(e.target.checked)}
                    className="w-5 h-5 accent-[#192039]"
                  />
                  <span className="font-bold text-sm text-[#192039] tabular-nums">
                    💎 此單為「指定客 / 自帶客」 (抽成 60%)
                  </span>
                </label>
              </div>

              <div>
                <label className="block text-sm font-bold text-[#192039] mb-2">
                  折扣 (10 代表不打折，8.5 代表 85折)
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  {[
                    { label: '原價', val: '10' },
                    { label: '95折', val: '9.5' },
                    { label: '9折', val: '9' },
                    { label: '85折', val: '8.5' },
                    { label: '8折', val: '8' }
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setCalcDiscount(opt.val)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all tabular-nums ${
                        String(calcDiscount) === opt.val
                          ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] shadow-sm'
                          : 'bg-white text-slate-600 border-stone-200/80 hover:bg-[#f6f5f0]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    value={calcDiscount}
                    onChange={(e) => setCalcDiscount(e.target.value)}
                    className="w-full text-2xl p-3.5 bg-white border border-stone-200/80 rounded-xl text-right font-bold text-[#192039] focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039] outline-none transition-all tabular-nums"
                  />
                  <span className="text-2xl font-bold text-[#192039] whitespace-nowrap">折</span>
                </div>
              </div>
            </div>

            <div className="bg-white border border-stone-200/80 rounded-2xl p-6 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] flex flex-col h-full min-h-[400px]">
              <h4 className="font-bold text-[#192039] mb-4 border-b border-stone-200/80 pb-3 flex justify-between items-center">
                <span className="flex items-center gap-2">🧾 購物車明細</span>
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs text-rose-500 hover:underline font-semibold"
                >
                  清空全部
                </button>
              </h4>

              <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 mb-4 custom-scrollbar">
                {cart.length === 0 && (
                  <p className="text-slate-400 text-sm text-center py-10 bg-[#faf9f6] rounded-xl border border-dashed border-stone-200/80">
                    目前沒有加入任何項目
                  </p>
                )}
                {cart.map((item) => (
                  <div
                    key={item.id}
                    className="flex justify-between items-center gap-2 bg-[#faf9f6] p-3 rounded-xl border border-stone-200/80"
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="font-bold text-sm text-[#192039] truncate">{item.name}</span>
                      <span className="text-xs text-slate-500 tabular-nums">
                        ${Number(item.price).toLocaleString()} / 單價
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex items-center bg-white rounded-lg border border-stone-200/80">
                        <button
                          type="button"
                          onClick={() => handleUpdateCartQty(item.id, -1)}
                          className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-[#f6f5f0] rounded-l-lg transition-colors"
                          title="減少數量"
                        >
                          <Minus size={13} />
                        </button>
                        <span className="px-2 text-xs font-extrabold text-[#192039] min-w-[24px] text-center tabular-nums">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUpdateCartQty(item.id, 1)}
                          className="p-1.5 text-slate-600 hover:text-[#9aa486] hover:bg-[#f6f5f0] rounded-r-lg transition-colors"
                          title="增加數量"
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                      <span className="font-bold text-[#192039] text-sm min-w-[56px] text-right tabular-nums">
                        ${(item.price * item.qty).toLocaleString()}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCart(cart.filter((c) => c.id !== item.id))}
                        className="text-rose-400 hover:text-rose-600 p-1.5 bg-rose-50 rounded-lg transition-colors"
                        title="移除項目"
                      >
                        <Trash size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="border-t border-stone-200/80 pt-5 mt-auto">
                <div className="mb-4">
                  <label className="block text-xs font-bold text-slate-500 mb-2">💳 付款方式</label>
                  <div className="grid grid-cols-4 gap-2">
                    {['現金', '轉帳', 'LINE Pay', 'TWQR'].map((method) => (
                      <button
                        key={method}
                        type="button"
                        onClick={() => {
                          setPaymentMethod?.(method);
                          if (method !== '現金') setCashReceived('');
                        }}
                        className={`py-2 px-1 rounded-xl text-xs sm:text-sm font-bold border transition-all ${
                          paymentMethod === method
                            ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] shadow-sm'
                            : 'bg-[#faf9f6] text-slate-600 border-stone-200/80 hover:bg-[#f6f5f0]'
                        }`}
                      >
                        {method}
                      </button>
                    ))}
                  </div>
                </div>

                {paymentMethod === '現金' && calcFinalAmount > 0 && (
                  <div className="mb-4 p-3 rounded-xl bg-[#9aa486]/10 border border-[#9aa486]/35 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#192039]">💵 現金找零速算</span>
                      <div className="flex flex-wrap gap-1">
                        {[
                          { label: '剛好', val: calcFinalAmount },
                          { label: '$1000', val: 1000 },
                          { label: '$2000', val: 2000 },
                          { label: '$3000', val: 3000 }
                        ].map((b) => (
                          <button
                            key={b.label}
                            type="button"
                            onClick={() => setCashReceived(String(b.val))}
                            className="px-2 py-0.5 rounded-md bg-white border border-[#9aa486]/30 text-[11px] font-bold text-[#192039] hover:bg-[#9aa486]/15 transition-colors tabular-nums"
                          >
                            {b.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        inputMode="numeric"
                        placeholder="輸入客人實付金額"
                        value={cashReceived}
                        onChange={(e) => setCashReceived(e.target.value)}
                        className="flex-1 min-w-0 px-3 py-1.5 bg-white border border-stone-200/80 rounded-lg text-sm font-bold text-[#192039] outline-none focus:ring-2 focus:ring-[#9aa486]/40 tabular-nums"
                      />
                      {hasCashInput && (
                        <span
                          className={`text-sm font-black whitespace-nowrap px-2.5 py-1 rounded-lg tabular-nums ${
                            cashChange >= 0
                              ? 'bg-[#9aa486] text-white'
                              : 'bg-[#e3b5a1]/35 text-[#192039]'
                          }`}
                        >
                          {cashChange >= 0
                            ? `應找 $${cashChange.toLocaleString()}`
                            : `尚缺 $${Math.abs(cashChange).toLocaleString()}`}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex justify-between items-center mb-3 text-slate-500 font-bold">
                  <span>小計 (原價總額)：</span>
                  <span className="text-lg tabular-nums">${cartTotal.toLocaleString()}</span>
                </div>
                <div className="flex justify-between items-end mb-6">
                  <span className="text-[#192039] font-bold text-xl">最終應收：</span>
                  <span className="text-5xl font-black text-[#192039] tracking-tight tabular-nums">
                    ${calcFinalAmount.toLocaleString()}
                  </span>
                </div>
                {!isCustomerReady && (
                  <p className="text-xs font-bold text-rose-600 text-center mb-3">
                    請先關聯今日個案或填寫客戶手機與姓名後才能結帳
                  </p>
                )}
                <button
                  type="button"
                  disabled={isSubmittingPos || !isCustomerReady}
                  onClick={handleConfirmPayment}
                  className="w-full bg-[#192039] hover:bg-[#151b2b] disabled:bg-stone-300 disabled:text-stone-500 disabled:cursor-not-allowed text-[#e3b5a1] text-2xl font-bold py-5 rounded-2xl shadow-lg border border-[#e3b5a1]/25 transition-all active:scale-[0.98] flex justify-center items-center gap-3"
                >
                  {isSubmittingPos
                    ? '結帳處理中...'
                    : !isCustomerReady
                    ? '請先填寫客戶資料'
                    : '💵 確認收款'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
