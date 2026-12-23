import { useState } from 'react';
import { Trash, Minus, Plus } from 'lucide-react';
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
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[200] flex justify-center items-center p-4">
      <div className="bg-white p-6 md:p-8 rounded-2xl w-full max-w-4xl shadow-2xl relative max-h-[95vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-600"
        >
          ✕
        </button>
        <h4 className="text-xl font-bold text-slate-700 mb-6 border-b pb-4">結帳明細計算機</h4>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-6">
            <div className="bg-indigo-50/70 p-3.5 rounded-xl border border-indigo-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="block text-xs font-bold text-indigo-800">
                  👤 關聯今日個案 / 綁定客戶 <span className="text-rose-600">*必填</span>
                </label>
                {linkedTodayAppt && (
                  <span className="inline-flex items-center gap-1.5 bg-indigo-600 text-white text-[11px] font-bold px-2 py-0.5 rounded-full">
                    <span>已關聯今日預約</span>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTodayAppt?.('');
                        setPosCustomer({ phone: '', name: '' });
                      }}
                      className="hover:text-indigo-200 leading-none"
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
                className="w-full min-w-0 p-2 bg-white border border-indigo-200 rounded-lg text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-300"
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
                  className={`min-w-0 p-2 bg-white border rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-300 ${
                    !normalizeContact(posCustomer.phone) ? 'border-rose-300' : 'border-indigo-200'
                  }`}
                />
                <input
                  type="text"
                  required
                  placeholder="客戶姓名 *"
                  value={posCustomer.name}
                  onChange={(e) => setPosCustomer((prev) => ({ ...prev, name: e.target.value }))}
                  className={`min-w-0 p-2 bg-white border rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-300 ${
                    !(posCustomer.name || '').trim() ? 'border-rose-300' : 'border-indigo-200'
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
              <label className="block text-sm font-bold text-slate-600 mb-2">服務快捷鍵 (點擊將自動覆蓋原服務)</label>
              <div className="flex flex-wrap gap-2 mb-4">
                {priceList.services?.map((s) => (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => handleAddCartItem(s.name, s.price, 1, true)}
                    className="bg-[#9aa486] text-white px-3 py-2 rounded-lg text-sm font-bold shadow-sm"
                  >
                    {s.name} (${s.price})
                  </button>
                ))}
              </div>

              {depositPlans.length > 0 && (
                <div className="mb-4">
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">儲值套票（結帳自動加堂）</label>
                  <div className="flex gap-2">
                    <select
                      value={selectedPlanIdx}
                      onChange={(e) => setSelectedPlanIdx(e.target.value)}
                      className="flex-1 min-w-0 p-2.5 bg-indigo-50/60 border border-indigo-200 rounded-lg text-sm font-bold text-indigo-900 outline-none"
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
                      className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-lg text-sm font-bold shrink-0"
                    >
                      + 加套票
                    </button>
                  </div>
                </div>
              )}

              <label className="block text-sm font-bold text-slate-600 mb-2">周邊商品與加價購 (點擊可自動累加)</label>
              <div className="flex flex-wrap gap-2 mb-4">
                {priceList.addons?.map((a) => (
                  <button
                    key={a.name}
                    type="button"
                    onClick={() => handleAddCartItem(a.name, a.price, 1, false, a.commission || 0)}
                    className="bg-slate-100 text-slate-700 border border-slate-200 px-3 py-2 rounded-lg text-sm font-bold shadow-sm flex flex-col items-center"
                  >
                    <span>+ {a.name} (${a.price})</span>
                    {a.commission > 0 && (
                      <span className="text-[10px] text-amber-600 font-extrabold mt-0.5">抽成 ${a.commission}</span>
                    )}
                  </button>
                ))}
              </div>

              <label className="block text-sm font-bold text-slate-600 mb-2">自訂商品 / 自訂儲值新增</label>
              <div className="flex flex-wrap gap-2 mb-4">
                <input
                  type="text"
                  placeholder="項目名稱"
                  value={customItem.name}
                  onChange={(e) => setCustomItem({ ...customItem, name: e.target.value })}
                  className="flex-1 min-w-[120px] p-2.5 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-[#9aa486]"
                />
                <input
                  type="number"
                  placeholder="單價$"
                  value={customItem.price}
                  onChange={(e) => setCustomItem({ ...customItem, price: e.target.value })}
                  className="w-20 p-2.5 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-[#9aa486]"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="+堂數"
                  value={customItem.sessions}
                  onChange={(e) => setCustomItem({ ...customItem, sessions: e.target.value })}
                  className="w-20 p-2.5 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-400"
                  title="若為儲值可填增加堂數"
                />
                <span className="self-center font-bold text-slate-400 text-sm">x</span>
                <input
                  type="number"
                  min="1"
                  placeholder="數量"
                  value={customItem.qty}
                  onChange={(e) => setCustomItem({ ...customItem, qty: e.target.value })}
                  className="w-16 p-2.5 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-[#9aa486]"
                />
                <button
                  type="button"
                  onClick={handleAddCustomItem}
                  className="bg-blue-500 hover:bg-blue-600 transition-colors text-white px-4 py-2.5 rounded-lg font-bold text-sm shadow-sm"
                >
                  加入
                </button>
              </div>
            </div>

            <div className="bg-amber-50 p-4 rounded-xl border border-amber-200 space-y-4">
              <div>
                <label className="block text-sm font-bold text-amber-800 mb-2">🧑‍⚕️ 本次收款人 (必選)</label>
                <select
                  value={calcAdvisor}
                  onChange={(e) => setCalcAdvisor(e.target.value)}
                  className="w-full text-lg p-3 border border-amber-300 rounded-lg font-bold text-slate-800 focus:ring-4 focus:ring-amber-200 outline-none transition-all bg-white"
                >
                  <option value="" disabled>請選擇是誰收的錢...</option>
                  {teamMembers.map((member) => (
                    <option key={member.id} value={member.id}>{member.name}</option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-3 cursor-pointer bg-white p-3 rounded-lg border border-amber-300 shadow-sm transition-all hover:bg-amber-100/50">
                <input
                  type="checkbox"
                  checked={isDesignated}
                  onChange={(e) => setIsDesignated(e.target.checked)}
                  className="w-5 h-5 accent-amber-600"
                />
                <span className="font-bold text-amber-800">💎 此單為「指定客 / 自帶客」 (抽成 60%)</span>
              </label>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-600 mb-2">折扣 (10 代表不打折，8.5 代表 85折)</label>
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
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                      String(calcDiscount) === opt.val
                        ? 'bg-[#192039] text-[#e3b5a1] border-[#192039]'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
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
                  className="w-full text-2xl p-3.5 border border-slate-300 rounded-xl text-right font-bold text-slate-800 focus:ring-4 focus:ring-[#9aa486]/30 outline-none transition-all"
                />
                <span className="text-2xl font-bold text-slate-600 whitespace-nowrap">折</span>
              </div>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 flex flex-col h-full min-h-[400px]">
            <h4 className="font-bold text-slate-700 mb-4 border-b border-slate-200 pb-3 flex justify-between items-center">
              <span className="flex items-center gap-2">🧾 購物車明細</span>
              <button
                type="button"
                onClick={() => setCart([])}
                className="text-xs text-rose-500 hover:underline font-normal"
              >
                清空全部
              </button>
            </h4>

            <div className="flex-1 overflow-y-auto space-y-3 pr-1 mb-4">
              {cart.length === 0 && <p className="text-slate-400 text-sm text-center py-10">目前沒有加入任何項目</p>}
              {cart.map((item) => (
                <div
                  key={item.id}
                  className="flex justify-between items-center gap-2 bg-white p-3 rounded-xl border border-slate-100 shadow-sm"
                >
                  <div className="flex flex-col min-w-0">
                    <span className="font-bold text-sm text-slate-800 truncate">{item.name}</span>
                    <span className="text-xs text-slate-500">${Number(item.price).toLocaleString()} / 單價</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center bg-slate-100 rounded-lg border border-slate-200">
                      <button
                        type="button"
                        onClick={() => handleUpdateCartQty(item.id, -1)}
                        className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-white rounded-l-lg transition-colors"
                        title="減少數量"
                      >
                        <Minus size={13} />
                      </button>
                      <span className="px-2 text-xs font-extrabold text-slate-800 min-w-[24px] text-center">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleUpdateCartQty(item.id, 1)}
                        className="p-1.5 text-slate-600 hover:text-emerald-600 hover:bg-white rounded-r-lg transition-colors"
                        title="增加數量"
                      >
                        <Plus size={13} />
                      </button>
                    </div>
                    <span className="font-bold text-slate-700 text-sm min-w-[56px] text-right">
                      ${(item.price * item.qty).toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCart(cart.filter((c) => c.id !== item.id))}
                      className="text-rose-400 hover:text-rose-600 p-1.5 bg-rose-50 rounded-md"
                      title="移除項目"
                    >
                      <Trash size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t-2 border-slate-200 pt-5 mt-auto">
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
                          ? 'bg-slate-800 text-white border-slate-800 shadow-sm'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {method}
                    </button>
                  ))}
                </div>
              </div>

              {paymentMethod === '現金' && calcFinalAmount > 0 && (
                <div className="mb-4 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-800">💵 現金找零速算</span>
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
                          className="px-2 py-0.5 rounded-md bg-white border border-emerald-200 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100"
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
                      className="flex-1 min-w-0 px-3 py-1.5 bg-white border border-emerald-200 rounded-lg text-sm font-bold text-slate-800 outline-none"
                    />
                    {hasCashInput && (
                      <span
                        className={`text-sm font-black whitespace-nowrap px-2.5 py-1 rounded-lg ${
                          cashChange >= 0
                            ? 'bg-emerald-600 text-white'
                            : 'bg-amber-100 text-amber-800'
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
                <span className="text-lg">${cartTotal.toLocaleString()}</span>
              </div>
              <div className="flex justify-between items-end mb-6">
                <span className="text-slate-600 font-bold text-xl">最終應收：</span>
                <span className="text-5xl font-bold text-rose-600">${calcFinalAmount.toLocaleString()}</span>
              </div>
              {!isCustomerReady && (
                <p className="text-xs font-bold text-rose-600 text-center mb-3">
                  請先關聯今日個案或填寫客戶手機與姓名後才能結帳
                </p>
              )}
              <button
                type="button"
                disabled={isSubmittingPos || !isCustomerReady}
                onClick={() => {
                  setCashReceived('');
                  handleConfirmPayment();
                }}
                className="w-full bg-[#9aa486] hover:bg-[#868f74] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-3xl font-bold py-6 rounded-2xl shadow-lg transition-all active:scale-95 flex justify-center items-center gap-3"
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
  );
}
