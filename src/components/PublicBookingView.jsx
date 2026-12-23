import { useState } from 'react';
import {
  Calendar, CheckCircle, MessageCircle, MessageSquare, PlusCircle,
  RefreshCw, Sparkles, AlertTriangle, FileText, Copy, Check, ExternalLink
} from 'lucide-react';
import {
  BODY_PARTS, SERVICE_TYPES, SUITE_URLS, normalizeContact,
  getLocalDateStr, generateGoogleCalendarLink, copyToClipboard
} from '../utils/shared';

const BookingDisclaimer = () => {
  const [isOpen, setIsOpen] = useState(true);

  return (
    <div className="bg-[#f4faec] border border-[#9aa486] rounded-2xl p-5 sm:p-6 mb-6 shadow-sm text-slate-700 text-left transition-all">
      <div
        className="flex justify-between items-center cursor-pointer select-none"
        onClick={() => setIsOpen(!isOpen)}
      >
        <h3 className="text-xl font-bold text-[#192039] flex items-center gap-2 m-0">
          🌿 智理 Smart Recovery 專屬預約小叮嚀
        </h3>
        <button
          type="button"
          className="text-[#9aa486] font-bold bg-white px-3 py-1.5 rounded-lg border border-[#9aa486]/30 hover:bg-[#9aa486] hover:text-white transition-colors"
        >
          {isOpen ? '▲ 收合' : '▼ 展開詳情'}
        </button>
      </div>

      {isOpen && (
        <div className="mt-5 animate-in fade-in slide-in-from-top-2">
          <p className="font-bold mb-4 text-base sm:text-lg">【歡迎來到 ✨智理運動恢復 Smart Recovery✨ 】</p>
          <p className="text-base sm:text-lg leading-relaxed mb-6">
            為了給您最完整、專屬的陪伴與動作優化體驗，我們採全預約制。以下為您準備了預約小叮嚀，希望能保障您的最高服務品質：
          </p>
          <div className="space-y-5 text-base sm:text-lg leading-relaxed">
            <div className="bg-white/60 p-4 rounded-xl">
              <h4 className="font-bold text-[#192039] mb-1">1. 關於時間與遲到（把最棒的狀態留給自己）</h4>
              <p>您的專屬時段是我們為您精心預留的。如果您不小心遲到了，為了不壓縮到下一位朋友的權益，我們的服務還是會在原定時間結束喔（費用將維持原預約時段計算）。建議您提早 5-10 分鐘抵達，先喝口水、喘口氣，讓身體在最放鬆的狀態下開始！</p>
            </div>
            <div className="bg-white/60 p-4 rounded-xl">
              <h4 className="font-bold text-[#192039] mb-1">2. 關於行程變更（謝謝您的體諒）</h4>
              <p>我們完全理解生活中總有突發狀況！若您的行程有異動，麻煩您最晚於預約時間的 <span className="text-rose-600 font-bold">24 小時前</span> 透過系統或官方 LINE 告訴我們，讓我們能把這個時段安排給其他同樣需要幫助的朋友。</p>
              <p className="mt-2 text-sm sm:text-base text-slate-500 font-bold">⚠️ 提醒您，若有「無故未到」或「24 小時內臨時取消」累計達 2 次的狀況，未來可能就只能麻煩您當天碰碰運氣、預約當日的空檔了，非常感謝您的體諒與配合！</p>
            </div>
            <div className="bg-white/60 p-4 rounded-xl">
              <h4 className="font-bold text-[#192039] mb-1">3. 我們的專業承諾</h4>
              <p>智理專注於「動作評估、健康促進與高階運動恢復」，非屬傳統醫療診斷與治療行為。若在評估過程中，發現您的身體需要進一步的醫療協助，我們也會為您提供最專業的轉介建議，陪您一起找到最適合的健康方案。</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default function PublicBookingView({
  appMode,
  setAppMode,
  successData,
  setSuccessData,
  formData,
  setFormData,
  handleInputChange,
  handleToggleClientSlot,
  toggleBodyPart,
  handleSubmit,
  conflictError,
  isSubmitting,
  teamMembers,
  activeAdvisors,
  clientAvailableSlots,
  aiInput,
  setAiInput,
  aiRec,
  loadingAi,
  handleAIGetRecommendation,
  applyAiService,
  clientSearchPhone,
  setClientSearchPhone,
  clientAppts,
  hasSearched,
  isSearchingAppt,
  handleSearchAppt
}) {
  const [copiedIntake, setCopiedIntake] = useState(false);

  const isFirstTimeBooking =
    successData?.isFirstTime === 'yes' || successData?.customerType === '首次評估';
  const intakeUrl = isFirstTimeBooking
    ? successData?.intakeUrl ||
      `${SUITE_URLS.medical}/intake?name=${encodeURIComponent(successData?.name || '')}&phone=${encodeURIComponent(
        normalizeContact(successData?.phone || '')
      )}`
    : '';

  const handleCopyIntakeLink = async () => {
    if (!intakeUrl) return;
    const ok = await copyToClipboard(intakeUrl);
    if (ok) {
      setCopiedIntake(true);
      setTimeout(() => setCopiedIntake(false), 2500);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex bg-[#12182c] p-1.5 rounded-2xl max-w-md mx-auto mb-8 border border-white/10 gap-1">
        <button
          type="button"
          onClick={() => setAppMode('booking')}
          className={`flex-1 py-2 rounded-xl text-sm font-bold transition-all ${
            appMode === 'booking' ? 'bg-[#e3b5a1] text-[#192039]' : 'text-white/50 hover:text-white/80'
          }`}
        >
          線上預約
        </button>
        <button
          type="button"
          onClick={() => setAppMode('tracking')}
          className={`flex-1 py-2 rounded-xl text-sm font-bold transition-all ${
            appMode === 'tracking' ? 'bg-[#e3b5a1] text-[#192039]' : 'text-white/50 hover:text-white/80'
          }`}
        >
          我的預約查詢
        </button>
        <a
          href={`${SUITE_URLS.medical}/intake`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 py-2 rounded-xl text-sm font-bold text-center text-white/50 hover:text-white/85 hover:bg-white/5 transition-all"
          title="首次到店報到與服務同意書"
        >
          首次報到
        </a>
      </div>

      {appMode === 'booking' && (
        <>
          {successData ? (
            <div className="bg-white rounded-3xl shadow-xl p-6 sm:p-8 text-center">
              <CheckCircle size={56} className="text-[#9aa486] mx-auto mb-4" />
              <h2 className="text-2xl font-bold text-[#192039] mb-4">預約申請已送出！</h2>
              <p className="text-slate-500 text-base mb-6">請透過下方按鈕加入官方 LINE，我們將由專人為您確認保留。</p>

              {isFirstTimeBooking && intakeUrl && (
                <div className="bg-gradient-to-br from-amber-50 via-[#fdf6f0] to-emerald-50 border-2 border-[#e3b5a1] rounded-2xl p-5 mb-5 text-left shadow-md">
                  <div className="flex items-start gap-3 mb-3">
                    <div className="bg-[#192039] text-[#e3b5a1] p-2.5 rounded-xl shrink-0">
                      <FileText size={22} />
                    </div>
                    <div>
                      <span className="inline-block text-[11px] font-black tracking-wider bg-amber-200/80 text-amber-900 px-2 py-0.5 rounded-full mb-1">
                        首次評估專屬・強烈建議
                      </span>
                      <h3 className="text-base sm:text-lg font-black text-[#192039] leading-snug">
                        📝 到店前先填寫首次諮詢與服務同意同意書（現場免等待）
                      </h3>
                      <p className="text-sm text-slate-600 mt-1">
                        已為您自動帶入姓名與電話，提前完成可讓顧問事先掌握您的身體狀況，把完整時間留給放鬆與評估！
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5 mt-4">
                    <a
                      href={intakeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 bg-[#192039] hover:bg-[#232d48] text-[#e3b5a1] py-3.5 px-4 rounded-xl font-bold text-base flex items-center justify-center gap-2 shadow-md transition-all"
                    >
                      <ExternalLink size={18} /> 立即填寫首次報到表單
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyIntakeLink}
                      className={`sm:w-auto py-3.5 px-4 rounded-xl font-bold text-sm border transition-all flex items-center justify-center gap-1.5 ${
                        copiedIntake
                          ? 'bg-emerald-500 text-white border-emerald-500'
                          : 'bg-white hover:bg-slate-50 text-[#192039] border-[#e3b5a1]'
                      }`}
                    >
                      {copiedIntake ? <Check size={16} /> : <Copy size={16} />}
                      {copiedIntake ? '已複製連結！' : '複製填寫連結'}
                    </button>
                  </div>
                </div>
              )}

              <a
                href={generateGoogleCalendarLink(successData?.date, successData?.time, successData?.service, successData?.advisor)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full bg-blue-50 hover:bg-blue-100 text-blue-600 border border-blue-200 py-4 rounded-xl font-bold text-lg flex items-center justify-center gap-2 mb-3 transition-colors"
              >
                <Calendar size={20} /> 將行程加入 Google 行事曆
              </a>
              <div className="bg-slate-50 rounded-2xl p-5 border border-slate-100 mb-6 text-left">
                <h3 className="text-sm font-bold text-slate-400 tracking-widest mb-4 border-b border-slate-200 pb-3">BOOKING DETAILS</h3>
                <div className="space-y-4">
                  <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                    <span className="text-slate-500 text-base">預約姓名</span>
                    <span className="text-slate-800 font-bold text-base">{successData?.name || '無'}</span>
                  </div>
                  <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                    <span className="text-slate-500 text-base">客戶屬性</span>
                    <span className="bg-blue-50 text-blue-700 px-3 py-1.5 rounded-md text-base font-bold">{successData?.customerType || '無'}</span>
                  </div>
                  <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                    <span className="text-slate-500 text-base">預約項目</span>
                    <span className="text-slate-800 font-bold text-base text-right max-w-[160px] truncate">{successData?.service || '無'}</span>
                  </div>
                  <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                    <span className="text-slate-500 text-base">安排顧問</span>
                    <span className="text-slate-800 font-bold text-base">
                      {successData?.advisor || '無'}
                      {successData?.wasAutoAssigned && <span className="ml-1 text-xs text-emerald-600">(系統自動指派)</span>}
                    </span>
                  </div>
                  <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                    <span className="text-slate-500 text-base">預約日期</span>
                    <span className="bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-md text-base font-bold">{successData?.date || '無'}</span>
                  </div>
                  <div className="flex justify-between items-center pb-1">
                    <span className="text-slate-500 text-base">預約時間</span>
                    <span className="bg-purple-50 text-purple-700 px-3 py-1.5 rounded-md text-base font-bold">{successData?.time || '無'}</span>
                  </div>
                </div>
              </div>
              <a
                href="https://lin.ee/SaYoB3y"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full bg-[#06C755] text-white py-4 rounded-xl font-bold text-lg flex items-center justify-center gap-2 mb-4"
              >
                <MessageCircle size={24} /> 點擊加入 LINE 官方帳號確認
              </a>
              <button type="button" onClick={() => setSuccessData(null)} className="text-base text-slate-400 underline mt-2">
                返回首頁
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <BookingDisclaimer />

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-5">
                <div>
                  <label className="block text-base font-bold text-slate-700 mb-2 flex items-center gap-2">
                    <span>目前的疼痛/緊繃程度 (1-10分) :</span>
                    <span className="text-[#9aa486] font-extrabold text-lg">{formData.painLevel} 分</span>
                  </label>
                  <input
                    type="range"
                    min="1"
                    max="10"
                    value={formData.painLevel}
                    onChange={(e) => setFormData({ ...formData, painLevel: parseInt(e.target.value, 10) })}
                    className="w-full accent-[#9aa486]"
                  />
                  <div className="flex justify-between text-sm text-slate-400 font-bold px-1 mt-1">
                    <span>1 (輕微)</span>
                    <span>10 (極度不適)</span>
                  </div>
                </div>
                <div>
                  <label className="block text-base font-bold text-slate-700 mb-2">主要不適部位 (可複選)</label>
                  <div className="flex flex-wrap gap-2">
                    {BODY_PARTS.map((part) => (
                      <button
                        key={part}
                        type="button"
                        onClick={() => toggleBodyPart(part)}
                        className={`px-4 py-2 rounded-lg text-base font-bold border transition-colors ${
                          formData.bodyParts.includes(part)
                            ? 'bg-[#192039] text-[#e3b5a1] border-[#192039]'
                            : 'bg-slate-50 text-slate-600 border-slate-200'
                        }`}
                      >
                        {part}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-base font-bold text-slate-700 mb-1.5">其他文字備註</label>
                  <textarea
                    name="needs"
                    value={formData.needs}
                    onChange={handleInputChange}
                    rows="2"
                    placeholder="例如：右膝蓋之前有開過刀..."
                    className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl text-base outline-none focus:ring-2 focus:ring-[#e3b5a1]"
                  />
                </div>
              </div>

              <div className="bg-gradient-to-br from-indigo-50 to-white rounded-3xl shadow-xl p-6 sm:p-8 border border-indigo-100">
                <h2 className="text-lg md:text-xl font-bold mb-3 flex items-center gap-2 text-indigo-900">
                  <MessageSquare className="text-indigo-600" /> AI 智慧恢復顧問
                </h2>
                <p className="text-base text-slate-500 mb-4">不知道該預約什麼項目嗎？告訴我們您哪裡不舒服吧！</p>
                <textarea
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  rows="2"
                  className="w-full p-4 bg-white border border-indigo-200 rounded-2xl outline-none focus:ring-2 focus:ring-indigo-400 text-base resize-none"
                  placeholder="例如：最近跑步完膝蓋外側緊緊的，或是肩膀一直很僵硬..."
                />
                <button
                  type="button"
                  onClick={handleAIGetRecommendation}
                  disabled={loadingAi || !aiInput.trim()}
                  className="mt-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 px-6 rounded-xl text-base transition-all flex items-center justify-center gap-2 w-full sm:w-auto disabled:opacity-50 shadow-sm"
                >
                  {loadingAi ? <RefreshCw className="animate-spin" size={18} /> : <Sparkles size={18} />} 請 AI 給予專業建議
                </button>
                {aiRec && (
                  <div className="mt-5 p-4 bg-indigo-100/50 border border-indigo-200 rounded-xl animate-in fade-in">
                    <p className="text-base text-indigo-900 leading-relaxed font-medium whitespace-pre-line">{aiRec}</p>
                    <button
                      type="button"
                      onClick={applyAiService}
                      className="mt-4 w-full sm:w-auto text-base bg-white border border-indigo-300 text-indigo-700 font-bold px-4 py-2 rounded-lg hover:bg-indigo-50 transition-all flex items-center justify-center gap-1.5 shadow-sm"
                    >
                      <CheckCircle size={16} /> 👉 聽從建議，自動套用此服務
                    </button>
                  </div>
                )}
              </div>

              <div className="bg-white rounded-3xl shadow-xl p-6 sm:p-8 relative">
                <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#9aa486] to-[#e3b5a1]"></div>
                <h2 className="text-xl font-bold mb-6 flex items-center gap-2 text-[#192039] border-b pb-4">
                  <PlusCircle size={24} className="text-[#9aa486]" /> 線上預約專屬時段
                </h2>
                <form onSubmit={handleSubmit} className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label className="block text-base font-bold text-slate-600 mb-2">姓名 *</label>
                      <input
                        type="text"
                        name="name"
                        value={formData.name}
                        onChange={handleInputChange}
                        className="w-full p-4 bg-slate-50 border rounded-2xl text-base outline-none focus:ring-2 focus:ring-[#e3b5a1]"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-base font-bold text-slate-600 mb-2">聯絡電話 / LINE ID *</label>
                      <input
                        type="text"
                        name="phone"
                        value={formData.phone}
                        onChange={handleInputChange}
                        placeholder="09XX... 或 LINE ID"
                        className="w-full p-4 bg-slate-50 border rounded-2xl text-base outline-none focus:ring-2 focus:ring-[#e3b5a1]"
                        required
                      />
                    </div>
                  </div>
                  <div className="bg-slate-50 p-5 rounded-2xl border">
                    <label className="block text-base font-bold text-slate-700 mb-3">首次來店？ *</label>
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, isFirstTime: 'yes', timeSlots: [] })}
                        className={`flex-1 py-4 rounded-xl border-2 font-bold text-base ${
                          formData.isFirstTime === 'yes' ? 'bg-[#192039] text-[#e3b5a1]' : 'bg-white'
                        }`}
                      >
                        是，首次評估
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, isFirstTime: 'no', timeSlots: [] })}
                        className={`flex-1 py-4 rounded-xl border-2 font-bold text-base ${
                          formData.isFirstTime === 'no' ? 'bg-[#192039] text-[#e3b5a1]' : 'bg-white'
                        }`}
                      >
                        否，我來過
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label className="block text-base font-bold text-slate-600 mb-2">預約項目 *</label>
                      <select
                        name="serviceType"
                        value={formData.serviceType}
                        onChange={handleInputChange}
                        className="w-full p-4 bg-slate-50 border rounded-2xl text-base outline-none focus:ring-2 focus:ring-[#e3b5a1]"
                        required
                      >
                        <option value="" disabled>請選擇服務</option>
                        {SERVICE_TYPES.map((type) => (
                          <option key={type} value={type}>{type}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-base font-bold text-slate-600 mb-2">指定顧問 *</label>
                      <select
                        name="advisorId"
                        value={formData.advisorId}
                        onChange={handleInputChange}
                        className="w-full p-4 bg-slate-50 border rounded-2xl text-base outline-none focus:ring-2 focus:ring-[#e3b5a1]"
                        required
                      >
                        <option value="" disabled>請選擇顧問</option>
                        <option value="any" className="font-bold text-[#9aa486]">✨ 不指定顧問 (安排最快時段)</option>
                        {teamMembers
                          .filter((m) => activeAdvisors.includes(m.id))
                          .map((m) => (
                            <option key={m.id} value={m.id}>{m.name}</option>
                          ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-base font-bold text-slate-600 mb-2">選擇日期 *</label>
                    <input
                      type="date"
                      name="date"
                      value={formData.date}
                      onChange={handleInputChange}
                      min={getLocalDateStr()}
                      className="w-full p-4 bg-slate-50 border rounded-2xl text-base outline-none focus:ring-2 focus:ring-[#e3b5a1]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-base font-bold text-slate-600 mb-3">選擇時段 (可複選) *</label>
                    {!formData.date || !formData.advisorId ? (
                      <div className="text-base text-slate-400 bg-slate-50 p-6 rounded-2xl text-center border-dashed border">
                        請先選擇上方「指定顧問」與「日期」
                      </div>
                    ) : clientAvailableSlots.length === 0 ? (
                      <div className="text-base text-rose-500 bg-rose-50 p-6 rounded-2xl text-center font-bold">
                        該日無可預約時段
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {clientAvailableSlots.map((slot) => (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => handleToggleClientSlot(slot)}
                            className={`py-3 text-base rounded-xl border font-bold ${
                              formData.timeSlots.includes(slot)
                                ? 'bg-[#192039] text-[#e3b5a1]'
                                : 'bg-white text-slate-600'
                            }`}
                          >
                            {slot}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {conflictError && (
                    <div className="p-4 bg-rose-50 border border-rose-200 text-rose-600 rounded-xl text-base font-bold flex items-center gap-2">
                      <AlertTriangle size={20} className="shrink-0" /> {conflictError}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full bg-[#192039] text-[#e3b5a1] font-bold py-4 rounded-2xl shadow-lg mt-6 text-lg disabled:opacity-70"
                  >
                    {isSubmitting ? '預約確認中...' : '確認預約時段'}
                  </button>
                </form>
              </div>
            </div>
          )}
        </>
      )}

      {appMode === 'tracking' && (
        <div className="bg-white rounded-3xl shadow-xl p-6 sm:p-8 relative min-h-[400px]">
          <h2 className="text-xl font-bold mb-6 flex items-center gap-2 text-[#192039] border-b pb-4">
            <Calendar className="text-[#9aa486]" /> 查詢與管理我的預約
          </h2>
          <form onSubmit={handleSearchAppt} className="flex flex-col sm:flex-row gap-3 mb-8">
            <input
              type="text"
              value={clientSearchPhone}
              onChange={(e) => setClientSearchPhone(e.target.value)}
              placeholder="請輸入您預約時的電話號碼或 LINE ID"
              className="flex-1 p-4 bg-slate-50 border border-slate-200 rounded-xl text-base outline-none focus:ring-2 focus:ring-[#e3b5a1] font-bold"
              required
            />
            <button
              type="submit"
              disabled={isSearchingAppt}
              className="bg-[#192039] text-[#e3b5a1] py-4 px-8 rounded-xl font-bold hover:bg-slate-800 transition-colors text-lg disabled:opacity-60"
            >
              {isSearchingAppt ? '查詢中...' : '查詢'}
            </button>
          </form>
          <div className="space-y-4">
            {hasSearched && !isSearchingAppt && clientAppts.length === 0 && (
              <p className="text-center text-slate-400 py-10 text-base">找不到此電話或 LINE ID 的預約紀錄</p>
            )}
            {clientAppts.map((appt, idx) => (
              <div
                key={appt.id || idx}
                className="border border-slate-200 p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="font-bold text-slate-800 text-lg">{appt.date}</span>
                    <span
                      className={`text-sm px-2 py-1 rounded font-bold ${
                        appt.status === 'confirmed'
                          ? 'bg-blue-100 text-blue-700'
                          : appt.status === '已完成'
                            ? 'bg-green-100 text-green-700'
                            : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {appt.status === 'confirmed' ? '保留中' : appt.status}
                    </span>
                  </div>
                  <p className="text-base text-slate-600 font-bold">{appt.exactDisplayTime} | {appt.serviceType}</p>
                  <p className="text-sm text-slate-500 mt-1">顧問: {appt.advisorName}</p>
                </div>
                {appt.status === 'confirmed' && (
                  <button
                    type="button"
                    onClick={() => {
                      alert('為確保品質，變更預約請聯繫官方 LINE 由專人為您服務');
                    }}
                    className="text-sm bg-slate-100 text-slate-600 px-4 py-2.5 rounded-lg font-bold hover:bg-slate-200 shadow-sm shrink-0"
                  >
                    申請變更
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
