import { showToast } from '../utils/uiFeedback';
import { useState, useEffect } from 'react';
import {
  Calendar, CheckCircle, MessageSquare, PlusCircle,
  RefreshCw, Sparkles, AlertTriangle, FileText, Copy, Check, ExternalLink, X, MapPin, Download
} from 'lucide-react';
import { doc, getDoc, collection, addDoc } from 'firebase/firestore';
import { signInAnonymously } from 'firebase/auth';
import { db, auth } from '../config/firebase';
import {
  BODY_PARTS, SERVICE_TYPES, SERVICE_CARD_META, SUITE_URLS, normalizeContact,
  getLocalDateStr, generateGoogleCalendarLink, exportSingleClientApptToIcs, copyToClipboard
} from '../utils/shared';
import LineBindCard from './LineBindCard';
import ClientPassportSection from './ClientPassportSection';

const BookingDisclaimer = () => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div
      className={`bg-[#f4f7f0]/95 border border-[#9aa486]/45 rounded-2xl mb-6 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] text-slate-700 text-left transition-all duration-200 animate-fade-up ${
        isOpen ? 'p-5 sm:p-6' : 'px-5 py-3.5'
      }`}
    >
      <div
        className="flex justify-between items-center gap-3 cursor-pointer select-none"
        onClick={() => setIsOpen(!isOpen)}
      >
        <div className="min-w-0">
          <h3 className="text-base sm:text-lg font-bold text-[#192039] flex items-center gap-2 m-0 tracking-tight">
            🌿 智理 Smart Recovery 專屬預約小叮嚀
          </h3>
          {!isOpen && (
            <p className="text-xs sm:text-sm text-[#5c674c]/85 mt-0.5 truncate">
              預約須知・遲到與 24 小時取消規範・點此展開
            </p>
          )}
        </div>
        <button
          type="button"
          className="shrink-0 text-[#6f7b5b] font-bold bg-white px-3 py-1.5 rounded-lg border border-[#9aa486]/35 hover:bg-[#9aa486] hover:text-white transition-colors text-xs sm:text-sm shadow-sm"
        >
          {isOpen ? '▲ 收合' : '▼ 展開詳情'}
        </button>
      </div>

      {isOpen && (
        <div className="mt-5 animate-fade-up">
          <p className="font-bold mb-4 text-base sm:text-lg text-[#192039]">【歡迎來到 ✨智理運動恢復 Smart Recovery✨ 】</p>
          <p className="text-base sm:text-lg leading-relaxed mb-6">
            為了給您最完整、專屬的陪伴與動作優化體驗，我們採全預約制。以下為您準備了預約小叮嚀，希望能保障您的最高服務品質：
          </p>
          <div className="space-y-4 text-base sm:text-lg leading-relaxed">
            <div className="bg-white/80 p-4 rounded-xl border border-[#9aa486]/20">
              <h4 className="font-bold text-[#192039] mb-1">1. 關於時間與遲到（把最棒的狀態留給自己）</h4>
              <p>您的專屬時段是我們為您精心預留的。如果您不小心遲到了，為了不壓縮到下一位朋友的權益，我們的服務還是會在原定時間結束喔（費用將維持原預約時段計算）。建議您提早 5-10 分鐘抵達，先喝口水、喘口氣，讓身體在最放鬆的狀態下開始！</p>
            </div>
            <div className="bg-white/80 p-4 rounded-xl border border-[#9aa486]/20">
              <h4 className="font-bold text-[#192039] mb-1">2. 關於行程變更（謝謝您的體諒）</h4>
              <p>我們完全理解生活中總有突發狀況！若您的行程有異動，麻煩您最晚於預約時間的 <span className="text-rose-600 font-bold">24 小時前</span> 透過系統或官方 LINE 告訴我們，讓我們能把這個時段安排給其他同樣需要幫助的朋友。</p>
              <p className="mt-2 text-sm sm:text-base text-slate-500 font-bold">⚠️ 提醒您，若有「無故未到」或「24 小時內臨時取消」累計達 2 次的狀況，未來可能就只能麻煩您當天碰碰運氣、預約當日的空檔了，非常感謝您的體諒與配合！</p>
            </div>
            <div className="bg-white/80 p-4 rounded-xl border border-[#9aa486]/20">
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
  schedules = [],
  appointments = [],
  next28Days = [],
  priceList,
  aiInput,
  setAiInput,
  aiRec,
  loadingAi,
  handleAIGetRecommendation,
  applyAiService,
  clientSearchPhone,
  setClientSearchPhone,
  clientAppts,
  setClientAppts,
  hasSearched,
  setHasSearched,
  isSearchingAppt,
  handleSearchAppt,
  studioConfig,
  customerByNormPhone
}) {
  const [copiedIntake, setCopiedIntake] = useState(false);
  const [successBindCheck, setSuccessBindCheck] = useState({ phone: '', bound: null });
  const [dismissedPopupForPhone, setDismissedPopupForPhone] = useState('');
  const [trackingBindCheck, setTrackingBindCheck] = useState({ phone: '', bound: null });

  const successNormPhone = normalizeContact(successData?.phone || '');
  const trackingNormPhone = normalizeContact(clientSearchPhone || clientAppts?.[0]?.phone || '');

  const successLineBound =
    successData && successNormPhone && successBindCheck.phone === successNormPhone
      ? successBindCheck.bound
      : null;
  const showLineBindPopup = Boolean(
    successData &&
      successNormPhone &&
      successLineBound === false &&
      dismissedPopupForPhone !== `${successNormPhone}:${successData?.date || ''}:${successData?.time || ''}`
  );
  const popupSessionKey = `${successNormPhone}:${successData?.date || ''}:${successData?.time || ''}`;
  const trackingLineBound =
    hasSearched &&
    !isSearchingAppt &&
    trackingNormPhone &&
    trackingBindCheck.phone === trackingNormPhone
      ? trackingBindCheck.bound
      : null;

  // Check real LINE OA binding status right after booking (works for both new & returning public clients)
  useEffect(() => {
    if (!successData || !successNormPhone) return undefined;

    let cancelled = false;
    const checkBoundStatus = async () => {
      try {
        if (!auth.currentUser) {
          await signInAnonymously(auth);
        }
        const snap = await getDoc(doc(db, 'customers', successNormPhone));
        if (cancelled) return;
        const alreadyBound = Boolean(snap.exists() && snap.data()?.lineUserId);
        setSuccessBindCheck({ phone: successNormPhone, bound: alreadyBound });
      } catch {
        if (!cancelled) {
          const fallbackBound = Boolean(customerByNormPhone?.[successNormPhone]?.lineUserId);
          setSuccessBindCheck({ phone: successNormPhone, bound: fallbackBound });
        }
      }
    };

    checkBoundStatus();
    return () => {
      cancelled = true;
    };
  }, [successData, successNormPhone, customerByNormPhone]);

  // Also check LINE OA binding status when returning client searches their booking
  useEffect(() => {
    if (!hasSearched || isSearchingAppt || !trackingNormPhone) {
      return undefined;
    }

    let cancelled = false;
    const checkTrackingBound = async () => {
      try {
        if (!auth.currentUser) {
          await signInAnonymously(auth);
        }
        const snap = await getDoc(doc(db, 'customers', trackingNormPhone));
        if (cancelled) return;
        setTrackingBindCheck({
          phone: trackingNormPhone,
          bound: Boolean(snap.exists() && snap.data()?.lineUserId)
        });
      } catch {
        if (!cancelled) {
          setTrackingBindCheck({
            phone: trackingNormPhone,
            bound: Boolean(customerByNormPhone?.[trackingNormPhone]?.lineUserId)
          });
        }
      }
    };

    checkTrackingBound();
    return () => {
      cancelled = true;
    };
  }, [hasSearched, isSearchingAppt, trackingNormPhone, customerByNormPhone]);

  const isFirstTimeBooking =
    successData?.isFirstTime === 'yes' || successData?.customerType === '首次評估';
  const intakeUrl = isFirstTimeBooking
    ? successData?.intakeUrl ||
      `${SUITE_URLS.medical}/intake?name=${encodeURIComponent(successData?.name || '')}&phone=${encodeURIComponent(
        successNormPhone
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

  const [showWaitlistForm, setShowWaitlistForm] = useState(false);
  const [waitlistPeriod, setWaitlistPeriod] = useState('不限時段');
  const [waitlistNote, setWaitlistNote] = useState('');
  const [isSavingWaitlist, setIsSavingWaitlist] = useState(false);
  const [waitlistSuccess, setWaitlistSuccess] = useState(false);

  const handleSubmitWaitlist = async () => {
    const cleanName = (formData.name || '').trim();
    const cleanPhone = normalizeContact(formData.phone || '');
    if (!cleanName || !cleanPhone) {
      showToast('請先在上方填寫您的「姓名」與「聯絡電話」，即可一鍵登記候補！');
      return;
    }
    if (!formData.date) {
      showToast('請先選擇您希望候補的「日期」！');
      return;
    }
    setIsSavingWaitlist(true);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      const advObj = teamMembers.find((m) => m.id === formData.advisorId);
      await addDoc(collection(db, 'waitlist'), {
        name: cleanName,
        phone: cleanPhone,
        date: formData.date,
        preferredPeriod: waitlistPeriod,
        serviceType: formData.serviceType || '運動恢復調理',
        advisorId: formData.advisorId || 'any',
        advisorName:
          formData.advisorId === 'any' || !formData.advisorId
            ? '不指定顧問'
            : advObj?.name || formData.advisorId,
        note: waitlistNote.trim(),
        status: 'waiting',
        createdAt: new Date().toISOString()
      });
      setWaitlistSuccess(true);
      setWaitlistNote('');
      setTimeout(() => {
        setWaitlistSuccess(false);
        setShowWaitlistForm(false);
      }, 4000);
    } catch (err) {
      showToast('登記候補失敗：' + err.message);
    } finally {
      setIsSavingWaitlist(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex bg-[#12182b]/90 backdrop-blur-md p-1.5 rounded-2xl max-w-md mx-auto mb-8 border border-white/10 shadow-[0_8px_24px_-8px_rgba(0,0,0,0.35)] gap-1">
        <button
          type="button"
          onClick={() => setAppMode('booking')}
          className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition-all duration-200 ${
            appMode === 'booking'
              ? 'bg-[#e3b5a1] text-[#192039] shadow-sm'
              : 'text-white/55 hover:text-white/90 hover:bg-white/[0.06]'
          }`}
        >
          線上預約
        </button>
        <button
          type="button"
          onClick={() => setAppMode('tracking')}
          className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition-all duration-200 ${
            appMode === 'tracking'
              ? 'bg-[#e3b5a1] text-[#192039] shadow-sm'
              : 'text-white/55 hover:text-white/90 hover:bg-white/[0.06]'
          }`}
        >
          我的預約 / 護照
        </button>
        <a
          href={`${SUITE_URLS.medical}/intake`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 py-2.5 rounded-xl text-sm font-bold text-center text-white/55 hover:text-white/90 hover:bg-white/[0.06] transition-all duration-200"
          title="預約後線上預填首次身體評估與服務同意書（到店報到請於現場掃碼）"
        >
          行前評估表
        </a>
      </div>

      {appMode === 'booking' && (
        <>
          {successData ? (
            <div className="bg-white rounded-3xl border border-stone-200/80 shadow-[0_12px_36px_-10px_rgba(25,32,57,0.18)] p-6 sm:p-8 text-center animate-fade-up">
              <CheckCircle size={56} className="text-[#9aa486] mx-auto mb-4" />
              <h2 className="text-2xl font-bold text-[#192039] mb-3 tracking-tight">預約申請已送出！</h2>
              <p className="text-slate-500 text-sm sm:text-base mb-6 leading-relaxed">
                我們已收到您的預約並為您保留時段。下方可依需求自由加入行事曆或開啟官方 LINE 預約提醒。
              </p>

              {isFirstTimeBooking && intakeUrl && (
                <div className="bg-gradient-to-br from-[#faf6f1] via-[#fdf8f3] to-[#f4f7f0] border border-[#e3b5a1] rounded-2xl p-5 mb-5 text-left shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)]">
                  <div className="flex items-start gap-3 mb-3">
                    <div className="bg-[#192039] text-[#e3b5a1] p-2.5 rounded-xl shrink-0">
                      <FileText size={22} />
                    </div>
                    <div>
                      <span className="inline-block text-[11px] font-black tracking-wider bg-[#e3b5a1]/30 text-[#192039] px-2.5 py-0.5 rounded-full mb-1">
                        首次評估專屬・強烈建議
                      </span>
                      <h3 className="text-base sm:text-lg font-black text-[#192039] leading-snug">
                        📝 到店前先線上預填「首次行前評估與服務同意書」（現場免等待）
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
                      className="flex-1 bg-gradient-to-b from-[#192039] to-[#12182b] hover:from-[#232d48] hover:to-[#192039] text-[#e3b5a1] py-3.5 px-4 rounded-xl font-bold text-base flex items-center justify-center gap-2 shadow-sm transition-all duration-200"
                    >
                      <ExternalLink size={18} /> 立即預填行前評估表
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyIntakeLink}
                      className={`sm:w-auto py-3.5 px-4 rounded-xl font-bold text-sm border transition-all duration-200 flex items-center justify-center gap-1.5 ${
                        copiedIntake
                          ? 'bg-emerald-500 text-white border-emerald-500'
                          : 'bg-white hover:bg-[#f6f5f0] text-[#192039] border-[#e3b5a1]'
                      }`}
                    >
                      {copiedIntake ? <Check size={16} /> : <Copy size={16} />}
                      {copiedIntake ? '已複製連結！' : '複製填寫連結'}
                    </button>
                  </div>
                  <p className="text-xs font-bold text-[#5c674c] bg-white/80 border border-[#9aa486]/30 rounded-xl px-3 py-2 mt-3 leading-relaxed">
                    💡 此為預約後行前資料預填；預約當日抵達工作室現場時，再掃描櫃檯立牌即可 3 秒完成報到。
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-2.5">
                <a
                  href={generateGoogleCalendarLink(successData?.date, successData?.time, successData?.service, successData?.advisor)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-blue-50/80 hover:bg-blue-100/80 text-blue-700 border border-blue-200/80 py-3.5 px-3 rounded-xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors"
                >
                  <Calendar size={18} /> Google 行事曆
                </a>
                <button
                  type="button"
                  onClick={() => {
                    const mapsUrl = (studioConfig?.studioMapsUrl || '').trim() || 'https://www.google.com/maps/search/?api=1&query=智理運動恢復';
                    const ok = exportSingleClientApptToIcs({
                      name: successData?.name,
                      date: successData?.date,
                      time: successData?.time,
                      service: successData?.service,
                      advisor: successData?.advisor,
                      mapsUrl
                    });
                    if (ok) {
                      showToast('✅ 已下載 .ics 行事曆檔，點擊即可加入 iPhone／手機行事曆！', 'success');
                    } else {
                      showToast('無法產生行事曆檔，請改用 Google 行事曆。', 'warning');
                    }
                  }}
                  className="bg-[#192039] hover:bg-[#242e4f] text-[#e3b5a1] py-3.5 px-3 rounded-xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors shadow-sm"
                >
                  <Download size={18} /> Apple / 手機行事曆
                </button>
              </div>
              <a
                href={(studioConfig?.studioMapsUrl || '').trim() || 'https://www.google.com/maps/search/?api=1&query=智理運動恢復'}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full bg-[#eef5ec] hover:bg-[#e1eedd] text-[#3d6b47] border border-[#9aa486]/50 py-3 rounded-xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 mb-4 transition-colors"
              >
                <MapPin size={18} /> Google Maps 一鍵路線導航
              </a>
              <div className="bg-[#f6f5f0] rounded-2xl p-5 border border-stone-200/80 mb-6 text-left">
                <h3 className="text-xs font-bold text-slate-400 tracking-[0.2em] mb-4 border-b border-stone-200/80 pb-3 uppercase">
                  Booking Details
                </h3>
                <div className="space-y-4">
                  <div className="flex justify-between items-center border-b border-stone-200/70 pb-3">
                    <span className="text-slate-500 text-base">預約姓名</span>
                    <span className="text-[#192039] font-bold text-base">{successData?.name || '無'}</span>
                  </div>
                  <div className="flex justify-between items-center border-b border-stone-200/70 pb-3">
                    <span className="text-slate-500 text-base">客戶屬性</span>
                    <span className="bg-white border border-stone-200/80 text-[#192039] px-3 py-1 rounded-lg text-base font-bold">{successData?.customerType || '無'}</span>
                  </div>
                  <div className="flex justify-between items-center border-b border-stone-200/70 pb-3">
                    <span className="text-slate-500 text-base">預約項目</span>
                    <span className="text-[#192039] font-bold text-base text-right max-w-[160px] truncate">{successData?.service || '無'}</span>
                  </div>
                  <div className="flex justify-between items-center border-b border-stone-200/70 pb-3">
                    <span className="text-slate-500 text-base">安排顧問</span>
                    <span className="text-[#192039] font-bold text-base">
                      {successData?.advisor || '無'}
                      {successData?.wasAutoAssigned && <span className="ml-1 text-xs text-emerald-600">(系統自動指派)</span>}
                    </span>
                  </div>
                  <div className="flex justify-between items-center border-b border-stone-200/70 pb-3">
                    <span className="text-slate-500 text-base">預約日期</span>
                    <span className="bg-emerald-50 text-emerald-700 border border-emerald-200/70 px-3 py-1 rounded-lg text-base font-bold tabular-nums">{successData?.date || '無'}</span>
                  </div>
                  <div className="flex justify-between items-center pb-1">
                    <span className="text-slate-500 text-base">預約時間</span>
                    <span className="bg-[#192039] text-[#e3b5a1] px-3 py-1 rounded-lg text-base font-bold tabular-nums">{successData?.time || '無'}</span>
                  </div>
                </div>
              </div>
              <LineBindCard
                phone={successData?.phone || ''}
                studioConfig={studioConfig}
                customerByNormPhone={customerByNormPhone}
                isBoundOverride={successLineBound}
              />
              <button type="button" onClick={() => setSuccessData(null)} className="text-base text-slate-400 hover:text-slate-600 underline mt-2 transition-colors">
                返回首頁
              </button>

              {showLineBindPopup && (
                <div
                  className="fixed inset-0 z-[120] bg-[#0f1421]/70 backdrop-blur-sm flex items-center justify-center p-4"
                  onClick={() => setDismissedPopupForPhone(popupSessionKey)}
                >
                  <div
                    className="bg-white rounded-3xl border border-[#e3b5a1]/60 shadow-[0_24px_60px_-16px_rgba(15,20,33,0.45)] w-full max-w-md p-5 sm:p-6 text-left animate-fade-up space-y-4"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-stone-100 text-slate-500 border border-stone-200/80 mb-1.5">
                          選填・貼心服務
                        </span>
                        <h3 className="text-lg sm:text-xl font-black text-[#192039] leading-snug">
                          🎉 預約已保留！需要 LINE 前一日提醒嗎？
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
                          不論新客或舊客，綁定一次後未來預約前一日 13:30 都會自動提醒您，不怕忘記時間（不綁定也完全不影響本次預約）。
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDismissedPopupForPhone(popupSessionKey)}
                        className="p-2 rounded-xl bg-[#f6f5f0] hover:bg-stone-200/80 text-slate-400 hover:text-[#192039] transition-colors shrink-0"
                        aria-label="關閉視窗"
                      >
                        <X size={18} />
                      </button>
                    </div>

                    <LineBindCard
                      phone={successData?.phone || ''}
                      studioConfig={studioConfig}
                      customerByNormPhone={customerByNormPhone}
                      isBoundOverride={false}
                      compact
                    />

                    <button
                      type="button"
                      onClick={() => setDismissedPopupForPhone(popupSessionKey)}
                      className="w-full py-3 rounded-xl bg-[#f6f5f0] hover:bg-stone-200/75 text-slate-600 font-bold text-sm transition-colors"
                    >
                      先不用，查看預約明細
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {/* 3 步驟預約進度條 */}
              {(() => {
                const step1Done = Boolean(formData.isFirstTime && formData.date && formData.timeSlots?.length > 0);
                const step2Done = Boolean(formData.name?.trim() && formData.phone?.trim() && formData.serviceType);
                const steps = [
                  { num: '1', label: '時段與方式', done: step1Done, active: !step1Done },
                  { num: '2', label: '聯絡與體況', done: step2Done, active: step1Done && !step2Done },
                  { num: '3', label: '確認送出', done: false, active: step1Done && step2Done }
                ];
                return (
                  <div className="bg-[#f6f5f0] border border-stone-200/80 rounded-2xl px-4 py-3 flex items-center justify-between gap-2">
                    {steps.map((st, idx) => (
                      <div key={st.num} className="flex items-center flex-1 min-w-0 last:flex-initial">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-6 h-6 rounded-full text-xs font-black flex items-center justify-center shrink-0 transition-all ${
                              st.done
                                ? 'bg-[#9aa486] text-white'
                                : st.active
                                  ? 'bg-[#192039] text-[#e3b5a1] ring-2 ring-[#e3b5a1]/45'
                                  : 'bg-stone-200 text-slate-500'
                            }`}
                          >
                            {st.done ? '✓' : st.num}
                          </span>
                          <span
                            className={`text-[11px] sm:text-xs font-bold truncate ${
                              st.done || st.active ? 'text-[#192039]' : 'text-slate-400'
                            }`}
                          >
                            {st.label}
                          </span>
                        </div>
                        {idx < steps.length - 1 && (
                          <div
                            className={`h-[2px] flex-1 mx-2 rounded-full transition-colors ${
                              st.done ? 'bg-[#9aa486]' : 'bg-stone-200'
                            }`}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                );
              })()}

              <BookingDisclaimer />

              <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] hover:shadow-[0_8px_24px_-8px_rgba(25,32,57,0.12)] transition-shadow duration-200 space-y-5">
                <div>
                  <label className="block text-base font-bold text-[#192039] mb-2 flex items-center gap-2">
                    <span>目前的疼痛/緊繃程度 (1-10分) :</span>
                    <span className="text-[#7e8a69] font-extrabold text-lg tabular-nums">{formData.painLevel} 分</span>
                  </label>
                  <input
                    type="range"
                    min="1"
                    max="10"
                    value={formData.painLevel}
                    onChange={(e) => setFormData({ ...formData, painLevel: parseInt(e.target.value, 10) })}
                    className="w-full accent-[#9aa486]"
                  />
                  <div className="flex justify-between text-sm text-slate-400 font-bold px-1 mt-1 tabular-nums">
                    <span>1 (輕微)</span>
                    <span>10 (極度不適)</span>
                  </div>
                </div>
                <div>
                  <label className="block text-base font-bold text-[#192039] mb-2">主要不適部位 (可複選)</label>
                  <div className="flex flex-wrap gap-2">
                    {BODY_PARTS.map((part) => (
                      <button
                        key={part}
                        type="button"
                        onClick={() => toggleBodyPart(part)}
                        className={`px-4 py-2 rounded-xl text-base font-bold border transition-all duration-200 ${
                          formData.bodyParts.includes(part)
                            ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] shadow-sm'
                            : 'bg-[#f6f5f0] text-slate-600 border-stone-200/80 hover:border-[#9aa486]/60'
                        }`}
                      >
                        {part}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-base font-bold text-[#192039] mb-1.5">其他文字備註</label>
                  <textarea
                    name="needs"
                    value={formData.needs}
                    onChange={handleInputChange}
                    rows="2"
                    placeholder="例如：右膝蓋之前有開過刀..."
                    className="w-full p-4 bg-[#f6f5f0] border border-stone-200/80 rounded-xl text-base outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1] transition-all"
                  />
                </div>
              </div>

              <div className="bg-gradient-to-br from-[#faf6f1] to-white rounded-3xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] hover:shadow-[0_8px_24px_-8px_rgba(25,32,57,0.12)] transition-shadow duration-200 p-6 sm:p-8 border border-[#e3b5a1]/45">
                <h2 className="text-lg md:text-xl font-bold mb-3 flex items-center gap-2 text-[#192039] tracking-tight">
                  <MessageSquare className="text-[#c58e75]" /> AI 智慧恢復顧問
                </h2>
                <p className="text-base text-slate-500 mb-4">不知道該預約什麼項目嗎？告訴我們您哪裡不舒服吧！</p>
                <textarea
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  rows="2"
                  className="w-full p-4 bg-white border border-stone-200/80 rounded-2xl outline-none focus:ring-2 focus:ring-[#e3b5a1] text-base resize-none transition-all"
                  placeholder="例如：最近跑步完膝蓋外側緊緊的，或是肩膀一直很僵硬..."
                />
                <button
                  type="button"
                  onClick={handleAIGetRecommendation}
                  disabled={loadingAi || !aiInput.trim()}
                  className="mt-3 bg-gradient-to-b from-[#192039] to-[#12182b] hover:from-[#232d48] hover:to-[#192039] text-[#e3b5a1] font-bold py-3 px-6 rounded-xl text-base transition-all duration-200 flex items-center justify-center gap-2 w-full sm:w-auto disabled:opacity-50 shadow-sm"
                >
                  {loadingAi ? <RefreshCw className="animate-spin" size={18} /> : <Sparkles size={18} />} 請 AI 給予專業建議
                </button>
                {aiRec && (
                  <div className="mt-5 p-4 bg-[#f6f5f0] border border-[#e3b5a1]/50 rounded-xl animate-fade-up">
                    <p className="text-base text-[#192039] leading-relaxed font-medium whitespace-pre-line">{aiRec}</p>
                    <button
                      type="button"
                      onClick={applyAiService}
                      className="mt-4 w-full sm:w-auto text-base bg-white border border-[#e3b5a1] text-[#192039] font-bold px-4 py-2 rounded-lg hover:bg-[#e3b5a1]/20 transition-all flex items-center justify-center gap-1.5 shadow-sm"
                    >
                      <CheckCircle size={16} className="text-[#9aa486]" /> 👉 聽從建議，自動套用此服務
                    </button>
                  </div>
                )}
              </div>

              <div className="bg-white rounded-3xl border border-stone-200/80 shadow-[0_8px_30px_-8px_rgba(25,32,57,0.14)] p-6 sm:p-8 relative overflow-hidden">
                <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#9aa486] via-[#d5b9a5] to-[#e3b5a1]"></div>
                <h2 className="text-xl font-bold mb-6 flex items-center gap-2 text-[#192039] border-b border-stone-200/80 pb-4 tracking-tight">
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
                        className="w-full p-4 bg-[#f6f5f0] border border-stone-200/80 rounded-2xl text-base outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1] transition-all"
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
                        className="w-full p-4 bg-[#f6f5f0] border border-stone-200/80 rounded-2xl text-base outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1] transition-all tabular-nums"
                        required
                      />
                    </div>
                  </div>
                  <div className="bg-[#f6f5f0] p-5 rounded-2xl border border-stone-200/80">
                    <label className="block text-base font-bold text-[#192039] mb-3">首次來店？ *</label>
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, isFirstTime: 'yes', timeSlots: [] })}
                        className={`flex-1 py-4 rounded-xl border-2 font-bold text-base transition-all duration-200 ${
                          formData.isFirstTime === 'yes'
                            ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] shadow-sm'
                            : 'bg-white text-slate-600 border-stone-200/80 hover:border-[#192039]/30'
                        }`}
                      >
                        是，首次評估
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, isFirstTime: 'no', timeSlots: [] })}
                        className={`flex-1 py-4 rounded-xl border-2 font-bold text-base transition-all duration-200 ${
                          formData.isFirstTime === 'no'
                            ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] shadow-sm'
                            : 'bg-white text-slate-600 border-stone-200/80 hover:border-[#192039]/30'
                        }`}
                      >
                        否，我來過
                      </button>
                    </div>
                  </div>
                  <div className="space-y-6">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <label className="block text-base font-bold text-slate-600">預約項目 *</label>
                        <span className="text-[11px] font-bold text-[#7c5340] bg-[#faf1ec] border border-[#e3b5a1]/60 px-2.5 py-0.5 rounded-full tabular-nums">
                          標準單堂 NT${(priceList?.services?.[0]?.price || 1600).toLocaleString()} 起
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {SERVICE_TYPES.map((type) => {
                          const selected = formData.serviceType === type;
                          const meta = SERVICE_CARD_META[type] || {
                            badge: '推薦服務',
                            durationHint: '60 分鐘建議',
                            tagline: '專屬客製運動恢復與身體調整'
                          };
                          return (
                            <button
                              key={type}
                              type="button"
                              onClick={() => setFormData((prev) => ({ ...prev, serviceType: type }))}
                              className={`text-left p-3.5 rounded-2xl border-2 transition-all flex flex-col gap-1.5 ${
                                selected
                                  ? 'border-[#192039] bg-[#192039]/[0.04] shadow-sm'
                                  : 'border-stone-200/80 bg-white hover:border-[#e3b5a1]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="font-black text-sm text-[#192039] leading-snug">
                                  {type}
                                </span>
                                {selected ? (
                                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#192039] text-[#e3b5a1] shrink-0">
                                    已選
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#f3ece4] text-[#7c5340] border border-[#e3b5a1]/45 shrink-0">
                                    {meta.badge}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] font-semibold text-slate-500 leading-snug">
                                {meta.tagline}
                              </p>
                              <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] font-bold text-[#556045] tabular-nums">
                                <span>⏱ {meta.durationHint}</span>
                                {!type.startsWith('其他') && (
                                  <span className="text-[#8e5b46]">
                                    單堂參考 NT${(priceList?.services?.[0]?.price || 1600).toLocaleString()}
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div>
                      <label className="block text-base font-bold text-slate-600 mb-2.5">
                        選擇專屬顧問 *
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setFormData((prev) => ({ ...prev, advisorId: 'any', timeSlots: [] }))}
                          className={`text-left p-3.5 rounded-2xl border-2 transition-all flex items-center gap-3 ${
                            formData.advisorId === 'any'
                              ? 'border-[#192039] bg-[#192039]/[0.04] shadow-sm'
                              : 'border-stone-200/80 bg-[#faf9f6] hover:border-[#e3b5a1]'
                          }`}
                        >
                          <div className="w-12 h-12 rounded-full bg-[#9aa486]/20 border border-[#9aa486]/45 text-[#4a5738] flex items-center justify-center shrink-0">
                            <Sparkles size={20} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-black text-sm text-[#192039]">不指定顧問</span>
                              {formData.advisorId === 'any' && (
                                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#192039] text-[#e3b5a1]">
                                  已選
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-semibold text-slate-500 mt-0.5">
                              自動為您安排最快可預約時段
                            </p>
                          </div>
                        </button>

                        {teamMembers
                          .filter((m) => activeAdvisors.includes(m.id))
                          .map((m) => {
                            const selected = formData.advisorId === m.id;
                            const specs = Array.isArray(m.specialties) ? m.specialties.slice(0, 3) : [];
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => setFormData((prev) => ({ ...prev, advisorId: m.id, timeSlots: [] }))}
                                className={`text-left p-3.5 rounded-2xl border-2 transition-all flex items-start gap-3 ${
                                  selected
                                    ? 'border-[#192039] bg-[#192039]/[0.04] shadow-sm'
                                    : 'border-stone-200/80 bg-white hover:border-[#e3b5a1]'
                                }`}
                              >
                                {m.avatarUrl ? (
                                  <img
                                    src={m.avatarUrl}
                                    alt={m.name}
                                    className="w-12 h-12 rounded-full object-cover border-2 border-[#e3b5a1]/70 shrink-0 bg-[#192039]"
                                    onError={(e) => {
                                      e.currentTarget.style.display = 'none';
                                    }}
                                  />
                                ) : (
                                  <div className="w-12 h-12 rounded-full bg-[#192039] text-[#e3b5a1] font-black text-base flex items-center justify-center shrink-0 border border-[#e3b5a1]/45">
                                    {(m.name || '?').slice(0, 1)}
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="font-black text-sm text-[#192039] truncate">{m.name}</span>
                                    {selected && (
                                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#192039] text-[#e3b5a1] shrink-0">
                                        已選
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] font-semibold text-slate-500 mt-0.5 line-clamp-2 leading-snug">
                                    {m.bio || '專注動作評估與身體恢復調整'}
                                  </p>
                                  {specs.length > 0 && (
                                    <div className="flex flex-wrap gap-1 mt-1.5">
                                      {specs.map((sp) => (
                                        <span
                                          key={sp}
                                          className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#f3ece4] text-[#7c5340] border border-[#e3b5a1]/50"
                                        >
                                          {sp}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                      </div>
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
                      className="w-full p-4 bg-[#f6f5f0] border border-stone-200/80 rounded-2xl text-base outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1] transition-all tabular-nums"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-base font-bold text-slate-600 mb-3">選擇時段 (可複選) *</label>
                    {!formData.date || !formData.advisorId ? (
                      <div className="text-base text-slate-400 bg-[#f6f5f0] p-6 rounded-2xl text-center border-dashed border border-stone-300/80">
                        請先選擇上方「指定顧問」與「日期」
                      </div>
                    ) : clientAvailableSlots.length === 0 ? (
                      <div className="bg-rose-50/70 border border-rose-200/80 p-5 rounded-2xl text-center space-y-2.5">
                        <p className="text-base text-rose-600 font-bold">該日目前時段已額滿或未開放</p>
                        <button
                          type="button"
                          onClick={() => setShowWaitlistForm(true)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#192039] text-[#e3b5a1] text-xs sm:text-sm font-bold shadow-sm hover:bg-[#242e52] transition-colors"
                        >
                          ⚡ 排入此日候補釋出通知
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {clientAvailableSlots.map((slot) => (
                            <button
                              key={slot}
                              type="button"
                              onClick={() => handleToggleClientSlot(slot)}
                              className={`py-3 text-base rounded-xl border font-bold tabular-nums transition-all duration-200 ${
                                formData.timeSlots.includes(slot)
                                  ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] shadow-sm'
                                  : 'bg-white text-slate-600 border-stone-200/80 hover:border-[#192039]/35 hover:bg-[#f6f5f0]'
                              }`}
                            >
                              {slot}
                            </button>
                          ))}
                        </div>
                        <div className="text-right">
                          <button
                            type="button"
                            onClick={() => setShowWaitlistForm((p) => !p)}
                            className="text-xs font-bold text-slate-500 hover:text-[#192039] underline underline-offset-4 transition-colors"
                          >
                            {showWaitlistForm ? '收合候補登記' : '想要的時段已額滿？點此登記候補通知'}
                          </button>
                        </div>
                      </div>
                    )}

                    {showWaitlistForm && formData.date && (
                      <div className="mt-3 p-4 rounded-2xl bg-[#faf8f4] border border-[#e3b5a1]/65 space-y-3 animate-fade-up">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-black text-[#192039]">
                            ⚡ 登記 {formData.date} 候補通知
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowWaitlistForm(false)}
                            className="text-xs text-slate-400 hover:text-slate-600 font-bold"
                          >
                            關閉
                          </button>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          請先確認上方已填妥「姓名」與「聯絡電話」。一旦有人改期或釋出名額，我們將優先通知您遞補！
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <select
                            value={waitlistPeriod}
                            onChange={(e) => setWaitlistPeriod(e.target.value)}
                            className="p-2.5 rounded-xl bg-white border border-stone-200 text-sm font-bold text-[#192039] outline-none"
                          >
                            <option value="不限時段">不限時段皆可</option>
                            <option value="上午時段 (10:00-13:00)">上午時段 (10:00-13:00)</option>
                            <option value="下午時段 (13:00-18:00)">下午時段 (13:00-18:00)</option>
                            <option value="晚間時段 (18:00-21:30)">晚間時段 (18:00-21:30)</option>
                          </select>
                          <input
                            type="text"
                            value={waitlistNote}
                            onChange={(e) => setWaitlistNote(e.target.value)}
                            placeholder="方便的時間備註（選填）"
                            className="p-2.5 rounded-xl bg-white border border-stone-200 text-sm outline-none"
                          />
                        </div>
                        {waitlistSuccess ? (
                          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 text-center">
                            ✅ 已為您排入候補名單！若有時段釋出將優先通知您。
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isSavingWaitlist}
                            onClick={handleSubmitWaitlist}
                            className="w-full py-2.5 rounded-xl bg-[#192039] hover:bg-[#232d48] text-[#e3b5a1] text-sm font-bold transition-colors disabled:opacity-60"
                          >
                            {isSavingWaitlist ? '登記候補中...' : '送出候補登記'}
                          </button>
                        )}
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
                    className="w-full bg-gradient-to-b from-[#192039] to-[#12182b] hover:from-[#232d48] hover:to-[#192039] text-[#e3b5a1] font-bold py-4 rounded-2xl shadow-[0_8px_24px_-8px_rgba(25,32,57,0.4)] mt-6 text-lg transition-all duration-200 active:scale-[0.99] disabled:opacity-70"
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
        <div className="bg-white rounded-3xl border border-stone-200/80 shadow-[0_8px_30px_-8px_rgba(25,32,57,0.14)] p-6 sm:p-8 relative min-h-[400px] animate-fade-up">
          <h2 className="text-xl font-bold mb-6 flex items-center gap-2 text-[#192039] border-b border-stone-200/80 pb-4 tracking-tight">
            <Calendar className="text-[#9aa486]" /> 我的預約與運動恢復護照
          </h2>
          <form onSubmit={handleSearchAppt} className="flex flex-col sm:flex-row gap-3 mb-6">
            <input
              type="text"
              value={clientSearchPhone}
              onChange={(e) => {
                setClientSearchPhone(e.target.value);
                if (hasSearched) setHasSearched?.(false);
              }}
              placeholder="請輸入您預約時的 10 碼手機號碼"
              className="flex-1 p-4 bg-[#f6f5f0] border border-stone-200/80 rounded-xl text-base outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1] font-bold transition-all tabular-nums"
              required
            />
            <button
              type="submit"
              disabled={isSearchingAppt}
              className="bg-gradient-to-b from-[#192039] to-[#12182b] hover:from-[#232d48] hover:to-[#192039] text-[#e3b5a1] py-4 px-8 rounded-xl font-bold transition-all duration-200 text-lg shadow-sm disabled:opacity-60"
            >
              {isSearchingAppt ? '開啟中...' : '開啟護照'}
            </button>
          </form>

          {hasSearched && !isSearchingAppt && (
            <ClientPassportSection
              searchPhone={clientSearchPhone}
              clientAppts={clientAppts}
              onClientApptsChange={setClientAppts}
              schedules={schedules}
              appointments={appointments}
              next28Days={next28Days}
              studioConfig={studioConfig}
              customerByNormPhone={customerByNormPhone}
              isBoundOverride={trackingLineBound}
            />
          )}
        </div>
      )}
    </div>
  );
}
