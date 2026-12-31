import { showToast } from '../utils/uiFeedback';
import { useState, useEffect, useMemo, useRef } from 'react';
import {
  Calendar,
  CheckCircle,
  Sparkles,
  AlertTriangle,
  FileText,
  Copy,
  Check,
  ExternalLink,
  X,
  MapPin,
  Download,
  Clock,
  ChevronDown,
  ChevronUp,
  UserCheck,
  Plus,
  RefreshCw,
  MessageSquare,
  MessageCircle
} from 'lucide-react';
import { doc, getDoc, collection, addDoc } from 'firebase/firestore';
import { signInAnonymously } from 'firebase/auth';
import { db, auth } from '../config/firebase';
import { callGeminiAPI } from '../utils/gemini';
import {
  BODY_PARTS,
  SUITE_URLS,
  normalizeContact,
  canonicalContactId,
  getLocalDateStr,
  generateGoogleCalendarLink,
  exportSingleClientApptToIcs,
  copyToClipboard,
  getDayLabel,
  sortTimeSlots
} from '../utils/shared';
import {
  BOOKING_PLANS,
  resolveBookingPlan,
  getBookingPlanByKey,
  inferBodyPartsAndPlanFallback,
  getAggregatedDayAvailability,
  getQuickDatePills,
  getNearbyRecommendations,
  addDaysToDateStr,
  buildIntakeUrl
} from '../utils/bookingSlots';
import LineBindCard from './LineBindCard';
import ClientPassportSection from './ClientPassportSection';

const BookingDisclaimer = ({ isOpen, onToggle, sectionRef }) => {
  return (
    <div
      ref={sectionRef}
      className={`bg-[#f4f7f0]/95 border border-[#9aa486]/50 rounded-2xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] text-slate-700 text-left transition-all duration-200 animate-fade-up ${
        isOpen ? 'p-4 sm:p-6' : 'px-4 py-3'
      }`}
    >
      <div
        className="flex justify-between items-center gap-3 cursor-pointer select-none"
        onClick={onToggle}
      >
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-bold text-[#192039] flex items-center gap-1.5 m-0 tracking-tight">
            🌿 智理專屬預約小叮嚀
          </h3>
          {!isOpen && (
            <p className="text-xs sm:text-sm text-[#5c674c] font-medium mt-0.5 leading-snug">
              遲到須知（原定時間結束・費用照計）與 24 小時取消規範・點此展開
            </p>
          )}
        </div>
        <button
          type="button"
          className="shrink-0 text-[#5c674c] font-bold bg-white px-3 py-1.5 rounded-lg border border-[#9aa486]/35 hover:bg-[#9aa486] hover:text-white transition-colors text-xs sm:text-sm shadow-sm"
        >
          {isOpen ? '▲ 收合' : '▼ 展開詳情'}
        </button>
      </div>

      {isOpen && (
        <div className="mt-4 animate-fade-up">
          <p className="font-bold mb-2 text-sm sm:text-base text-[#192039]">
            【歡迎來到 ✨智理運動恢復 Smart Recovery✨ 】
          </p>
          <p className="text-sm sm:text-base leading-relaxed mb-4 text-slate-600">
            為了給您最完整、專屬的陪伴與動作優化體驗，我們採全預約制。以下為您準備了預約小叮嚀，希望能保障您的最高服務品質：
          </p>
          <div className="space-y-3 text-sm sm:text-base leading-relaxed">
            <div className="bg-white/85 p-3.5 sm:p-4 rounded-xl border border-[#9aa486]/25">
              <h4 className="font-bold text-[#192039] mb-1">
                1. 關於時間與遲到（把最棒的狀態留給自己）
              </h4>
              <p className="text-slate-600">
                您的專屬時段是我們為您精心預留的。如果您不小心遲到了，為了不壓縮到下一位朋友的權益，我們的服務還是會在原定時間結束喔（費用將維持原預約時段計算）。建議您提早 5-10 分鐘抵達，先喝口水、喘口氣，讓身體在最放鬆的狀態下開始！
              </p>
            </div>
            <div className="bg-white/85 p-3.5 sm:p-4 rounded-xl border border-[#9aa486]/25">
              <h4 className="font-bold text-[#192039] mb-1">
                2. 關於行程變更（謝謝您的體諒）
              </h4>
              <p className="text-slate-600">
                我們完全理解生活中總有突發狀況！若您的行程有異動，麻煩您最晚於預約時間的{' '}
                <span className="text-rose-600 font-bold">24 小時前</span>{' '}
                透過系統或官方 LINE 告訴我們，讓我們能把這個時段安排給其他同樣需要幫助的朋友。
              </p>
              <p className="mt-2 text-xs sm:text-sm text-slate-500 font-bold">
                ⚠️ 提醒您，若有「無故未到」或「24 小時內臨時取消」累計達 2 次的狀況，未來可能就只能麻煩您當天碰碰運氣、預約當日的空檔了，非常感謝您的體諒與配合！
              </p>
            </div>
            <div className="bg-white/85 p-3.5 sm:p-4 rounded-xl border border-[#9aa486]/25">
              <h4 className="font-bold text-[#192039] mb-1">3. 我們的專業承諾</h4>
              <p className="text-slate-600">
                智理專注於「動作評估、健康促進與高階運動恢復」，非屬傳統醫療診斷與治療行為。若在評估過程中，發現您的身體需要進一步的醫療協助，我們也會為您提供最專業的轉介建議，陪您一起找到最適合的健康方案。
              </p>
            </div>
            <div className="bg-white/85 p-3.5 sm:p-4 rounded-xl border border-[#9aa486]/25">
              <h4 className="font-bold text-[#192039] mb-1">4. 個人資料保護告知</h4>
              <p className="text-slate-600">
                智理運動恢復依《個人資料保護法》蒐集您的姓名、聯絡電話與身體狀態備註，僅供預約安排、運動恢復服務紀錄與行前提醒通知使用，絕不會對外販售或提供給無關第三方。您隨時可透過官方 LINE 申請查詢、更正或刪除個人資料。
              </p>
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
  toggleBodyPart,
  handleSubmit,
  conflictError,
  isSubmitting,
  teamMembers,
  teamLoaded = true,
  activeAdvisors,
  schedules = [],
  appointments = [],
  next28Days = [],
  clientSearchPhone,
  setClientSearchPhone,
  clientAppts,
  setClientAppts,
  hasSearched,
  setHasSearched,
  isSearchingAppt,
  handleSearchAppt,
  studioConfig,
  customerByNormPhone,
  clientVerifyName = '',
  setClientVerifyName,
  rememberDevice = true,
  setRememberDevice,
  hasSavedDeviceInfo = false,
  handleClearDeviceMemory
}) {
  const [nowMs] = useState(() => Date.now());
  const todayStr = useMemo(() => getLocalDateStr(new Date(nowMs)), [nowMs]);

  const [copiedIntake, setCopiedIntake] = useState(false);
  const [successBindCheck, setSuccessBindCheck] = useState({ phone: '', bound: null });
  const [dismissedPopupForPhone, setDismissedPopupForPhone] = useState('');
  const [trackingBindCheck, setTrackingBindCheck] = useState({ phone: '', bound: null });

  const [showNearbyRec, setShowNearbyRec] = useState(false);
  const [recAdvisorId, setRecAdvisorId] = useState('any');
  const [expandedRecDates, setExpandedRecDates] = useState({});

  const [showWaitlistForm, setShowWaitlistForm] = useState(false);
  const [waitlistPeriod, setWaitlistPeriod] = useState('不限時段');
  const [waitlistNote, setWaitlistNote] = useState('');
  const [isSavingWaitlist, setIsSavingWaitlist] = useState(false);
  const [waitlistSubmitted, setWaitlistSubmitted] = useState(null);

  const [showAiHelper, setShowAiHelper] = useState(false);
  const [aiInput, setAiInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState(null);

  const [isDisclaimerOpen, setIsDisclaimerOpen] = useState(false);
  const disclaimerRef = useRef(null);

  const handleOpenFullDisclaimer = () => {
    setIsDisclaimerOpen(true);
    setTimeout(() => {
      disclaimerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const successNormPhone = normalizeContact(successData?.phone || '');
  const trackingNormPhone = canonicalContactId(clientSearchPhone || clientAppts?.[0]?.phone || '');

  const successLineBound =
    successData && successNormPhone && successBindCheck.phone === successNormPhone
      ? successBindCheck.bound
      : null;
  const popupSessionKey = `${successNormPhone}:${successData?.date || ''}:${successData?.time || ''}`;
  const showLineBindPopup = Boolean(
    successData &&
      successNormPhone &&
      successLineBound === false &&
      dismissedPopupForPhone !== popupSessionKey
  );
  const trackingLineBound =
    hasSearched &&
    !isSearchingAppt &&
    trackingNormPhone &&
    trackingBindCheck.phone === trackingNormPhone
      ? trackingBindCheck.bound
      : null;

  // Check real LINE OA binding status right after booking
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

  // Check LINE OA binding status when returning client searches their booking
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

  const activeTeamMembers = useMemo(
    () => teamMembers.filter((m) => activeAdvisors.includes(m.id)),
    [teamMembers, activeAdvisors]
  );

  // Derive selected plan from formData (first-time 40/70 min vs returning 30/60/90 min)
  const selectedPlan = useMemo(
    () => resolveBookingPlan(formData.isFirstTime, formData.durationMinutes),
    [formData.isFirstTime, formData.durationMinutes]
  );

  const requiredSlots = selectedPlan?.requiredSlots || 1;
  const durationMinutes = selectedPlan?.durationMinutes || 30;
  const publicBookingMaxDays = Math.max(
    7,
    Math.min(365, Math.round(Number(studioConfig?.publicBookingMaxDays) || 30))
  );
  const maxBookingDateStr = useMemo(
    () => addDaysToDateStr(todayStr, publicBookingMaxDays),
    [todayStr, publicBookingMaxDays]
  );

  const quickDatePills = useMemo(() => {
    if (!selectedPlan) return [];
    return getQuickDatePills({
      todayStr,
      daysCount: Math.min(10, publicBookingMaxDays + 1),
      advisors: activeTeamMembers,
      schedules,
      appointments,
      requiredSlots,
      durationMinutes,
      nowMs
    });
  }, [selectedPlan, todayStr, publicBookingMaxDays, activeTeamMembers, schedules, appointments, requiredSlots, durationMinutes, nowMs]);

  const dayBlocks = useMemo(() => {
    if (!selectedPlan || !formData.date) return [];
    return getAggregatedDayAvailability({
      dateStr: formData.date,
      advisors: activeTeamMembers,
      schedules,
      appointments,
      requiredSlots,
      durationMinutes,
      todayStr,
      nowMs,
      filterAdvisorId: 'any'
    });
  }, [selectedPlan, formData.date, activeTeamMembers, schedules, appointments, requiredSlots, durationMinutes, todayStr, nowMs]);

  const selectedStartTime =
    Array.isArray(formData.timeSlots) && formData.timeSlots.length > 0
      ? sortTimeSlots(formData.timeSlots)[0].split('-')[0]
      : '';

  const selectedBlock = useMemo(() => {
    if (!selectedStartTime) return null;
    return dayBlocks.find((b) => b.startTime === selectedStartTime) || null;
  }, [dayBlocks, selectedStartTime]);

  const availableAdvisorsForSlot = useMemo(
    () => selectedBlock?.availableAdvisors || [],
    [selectedBlock]
  );

  const isAdvisorValidForSlot = Boolean(
    formData.advisorId &&
      (formData.advisorId === 'any' ||
        availableAdvisorsForSlot.some((m) => m.id === formData.advisorId))
  );

  const selectedAdvisorObj =
    formData.advisorId && formData.advisorId !== 'any'
      ? availableAdvisorsForSlot.find((m) => m.id === formData.advisorId) ||
        activeTeamMembers.find((m) => m.id === formData.advisorId)
      : null;

  const isRecOpen = Boolean(
    selectedPlan && formData.date && teamLoaded && (dayBlocks.length === 0 || showNearbyRec)
  );

  const nearbyRecommendations = useMemo(() => {
    if (!isRecOpen || !selectedPlan) {
      return { nearbyDays: [], nextAvailableDay: null };
    }
    return getNearbyRecommendations({
      anchorDateStr: formData.date || todayStr,
      todayStr,
      maxDateStr: maxBookingDateStr,
      advisors: activeTeamMembers,
      schedules,
      appointments,
      requiredSlots,
      durationMinutes,
      nowMs,
      filterAdvisorId: recAdvisorId
    });
  }, [
    isRecOpen,
    selectedPlan,
    formData.date,
    todayStr,
    maxBookingDateStr,
    activeTeamMembers,
    schedules,
    appointments,
    requiredSlots,
    durationMinutes,
    nowMs,
    recAdvisorId
  ]);

  const selectedDateLabel = useMemo(() => {
    if (!formData.date) return '';
    const { date, weekday } = getDayLabel(formData.date);
    return `${date} (週${weekday})`;
  }, [formData.date]);

  const isWaitlistSubmittedForDate = Boolean(
    waitlistSubmitted && waitlistSubmitted.date === formData.date
  );

  const rawLineBasicId = (studioConfig?.lineOaBasicId || '@391rliyb').trim();
  const lineOaFormattedId = rawLineBasicId
    ? rawLineBasicId.startsWith('@')
      ? rawLineBasicId
      : `@${rawLineBasicId}`
    : '';
  const lineOaInviteUrl =
    (studioConfig?.lineOaInviteUrl || '').trim() || 'https://line.me/R/ti/p/@391rliyb';

  const buildLineConciergeLink = ({
    overrideDateLabel = '',
    overridePeriod = '',
    overrideNote = '',
    overrideAdvisorName = '',
    isWaitlist = false
  } = {}) => {
    const dateText = overrideDateLabel || selectedDateLabel || formData.date || '近期';
    const planText =
      selectedPlan?.shortLabel ||
      formData.serviceType ||
      (durationMinutes ? `${durationMinutes}分鐘運動恢復` : '運動恢復預約');
    const resolvedAdvName =
      overrideAdvisorName ||
      (recAdvisorId && recAdvisorId !== 'any'
        ? activeTeamMembers.find((m) => m.id === recAdvisorId)?.name || ''
        : formData.advisorId && formData.advisorId !== 'any'
          ? selectedAdvisorObj?.name || ''
          : '');
    const lines = [
      isWaitlist
        ? '您好！我剛在官網登記候補，想請專人協助看看有沒有其他可安排的時段：'
        : '您好！我在官網找不到合適的預約時段，想請專人協助安排：',
      `• 預約方案：${planText}`,
      `• 希望日期：${dateText}`
    ];
    if (overridePeriod) {
      lines.push(`• 偏好時段：${overridePeriod}`);
    }
    if (resolvedAdvName && resolvedAdvName !== '不指定顧問') {
      lines.push(`• 指定顧問：${resolvedAdvName}`);
    }
    if (formData.name?.trim()) {
      lines.push(`• 姓名：${formData.name.trim()}`);
    }
    if (formData.phone?.trim()) {
      lines.push(`• 聯絡方式：${formData.phone.trim()}`);
    }
    const noteText = (overrideNote || '').trim();
    if (noteText) {
      lines.push(`• 備註：${noteText}`);
    }
    const message = lines.join('\n');
    const url = lineOaFormattedId
      ? `https://line.me/R/oaMessage/${encodeURIComponent(lineOaFormattedId)}/?${encodeURIComponent(message)}`
      : lineOaInviteUrl;
    return { url, message, hasDeepLink: Boolean(lineOaFormattedId) };
  };

  const handleLineConciergeClick = (payload) => {
    if (!payload.hasDeepLink && payload.message) {
      copyToClipboard(payload.message);
      showToast('已複製預約需求訊息，開啟 LINE 後直接貼上傳送即可！', 'success');
    }
  };

  const defaultConciergeLink = buildLineConciergeLink({
    overrideNote: waitlistNote,
    isWaitlist: false
  });
  const waitlistConciergeLink = isWaitlistSubmittedForDate
    ? buildLineConciergeLink({
        overrideDateLabel: waitlistSubmitted.dateLabel,
        overridePeriod: waitlistSubmitted.period,
        overrideNote: waitlistSubmitted.note,
        overrideAdvisorName: waitlistSubmitted.advisorName,
        isWaitlist: true
      })
    : null;

  const handleSelectPlan = (plan) => {
    const autoPills = getQuickDatePills({
      todayStr,
      daysCount: Math.min(10, publicBookingMaxDays + 1),
      advisors: activeTeamMembers,
      schedules,
      appointments,
      requiredSlots: plan.requiredSlots,
      durationMinutes: plan.durationMinutes,
      nowMs
    });
    const firstOpen = autoPills.find((p) => p.availableCount > 0)?.dateStr;
    const nextDate = formData.date || firstOpen || todayStr;

    setFormData((prev) => ({
      ...prev,
      isFirstTime: plan.isFirstTime,
      durationMinutes: plan.durationMinutes,
      serviceType: plan.serviceType,
      date: nextDate,
      timeSlots: [],
      advisorId: ''
    }));
    setShowNearbyRec(false);
    setRecAdvisorId('any');
    setExpandedRecDates({});
    setShowWaitlistForm(false);
    setWaitlistSubmitted(null);
  };

  const handleSelectReturnMode = () => {
    if (formData.isFirstTime === 'no') return;
    if (formData.bodyParts.length > 2) {
      handleSelectPlan(BOOKING_PLANS.RETURN_60);
      return;
    }
    setFormData((prev) => ({
      ...prev,
      isFirstTime: 'no',
      durationMinutes: 0,
      serviceType: '',
      timeSlots: [],
      advisorId: ''
    }));
    setShowNearbyRec(false);
    setRecAdvisorId('any');
    setExpandedRecDates({});
    setShowWaitlistForm(false);
    setWaitlistSubmitted(null);
  };

  const handleToggleFirstTimeExtra30 = () => {
    const nextPlan =
      Number(formData.durationMinutes) === 70
        ? BOOKING_PLANS.FIRST_40
        : BOOKING_PLANS.FIRST_70;
    handleSelectPlan(nextPlan);
  };

  const handleToggleReturnExtra30 = () => {
    const nextPlan =
      Number(formData.durationMinutes) === 90
        ? BOOKING_PLANS.RETURN_60
        : BOOKING_PLANS.RETURN_90;
    handleSelectPlan(nextPlan);
  };

  const handleAskAiHelper = async () => {
    const text = aiInput.trim();
    if (!text || aiLoading) return;
    setAiLoading(true);
    setAiResult(null);

    const fallback = inferBodyPartsAndPlanFallback({
      text,
      isFirstTimeHint: formData.isFirstTime,
      currentBodyParts: formData.bodyParts
    });

    const prompt = [
      '你是「智理運動恢復 Smart Recovery」的預約評估小幫手（非醫療機構）。',
      `客人描述：「${text}」`,
      formData.isFirstTime === 'yes'
        ? '客人目前勾選：首次來店'
        : formData.isFirstTime === 'no'
          ? '客人目前勾選：舊客回訪'
          : '客人尚未勾選是否首次來店',
      `客人目前已勾選不適部位：${formData.bodyParts.join('、') || '無'}`,
      `可選部位標籤僅限：${BODY_PARTS.join('、')}`,
      '規則：',
      '- 首次來店為「first_40」（評估＋調理40分，約1~2處重點）；若超過2處想一次完整處理可選「first_70」（含加時30分）。',
      '- 舊客回訪：1~2處部位建議「return_30」（30分）；超過2處建議「return_60」（60分）；全身多處深度加強可選「return_90」（含加時30分）。',
      '- 嚴禁提及任何價格或醫療診斷／治療字眼；若描述疑似急性外傷、明顯紅腫發熱、劇烈麻痺無力或發燒，reply 內請溫和提醒先就醫確認。',
      '- reply 限 65 字內，溫暖精簡直接給建議。',
      '請只回傳合法 JSON（不要加其他說明文字）：',
      '{"reply":"...","planKey":"first_40|first_70|return_30|return_60|return_90","bodyParts":["..."]}'
    ].join('\n');

    try {
      const raw = await callGeminiAPI(prompt, 2, 700);
      const cleaned = String(raw || '')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '')
        .trim();
      let parsed = null;
      try {
        parsed = JSON.parse(cleaned);
      } catch {
        const match = cleaned.match(/\{[\s\S]*\}/);
        if (match) {
          try {
            parsed = JSON.parse(match[0]);
          } catch {
            parsed = null;
          }
        }
      }

      const validPlan = parsed?.planKey ? getBookingPlanByKey(parsed.planKey) : null;
      const resolvedPlan = validPlan || getBookingPlanByKey(fallback.planKey) || BOOKING_PLANS.FIRST_40;
      const aiParts = Array.isArray(parsed?.bodyParts)
        ? parsed.bodyParts.filter((p) => BODY_PARTS.includes(p))
        : [];
      const mergedParts = BODY_PARTS.filter(
        (p) => aiParts.includes(p) || fallback.bodyParts.includes(p)
      );
      const replyText =
        typeof parsed?.reply === 'string' && parsed.reply.trim()
          ? parsed.reply.trim()
          : cleaned && !cleaned.startsWith('{')
            ? cleaned
            : `依您的描述，建議先預約「${resolvedPlan.shortLabel}」，讓顧問為您安排重點評估與放鬆。`;

      setAiResult({
        reply: replyText,
        plan: resolvedPlan,
        bodyParts: mergedParts,
        sourceText: text,
        isFallback: false
      });
    } catch {
      const fallbackPlan = getBookingPlanByKey(fallback.planKey) || BOOKING_PLANS.FIRST_40;
      setAiResult({
        reply:
          fallback.bodyParts.length > 2
            ? `您提到較多部位不適（${fallback.bodyParts.join('、')}），建議選擇「${fallbackPlan.shortLabel}」，讓顧問有更充裕時間處理。若有急性紅腫熱痛或劇烈麻痺，建議先就醫確認喔！`
            : `依您的描述，建議選擇「${fallbackPlan.shortLabel}」，到店後由顧問為您重點評估與調整。若有急性紅腫熱痛，建議先就醫確認喔！`,
        plan: fallbackPlan,
        bodyParts: fallback.bodyParts,
        sourceText: text,
        isFallback: true
      });
    } finally {
      setAiLoading(false);
    }
  };

  const handleApplyAiSuggestion = () => {
    if (!aiResult?.plan) return;
    const plan = aiResult.plan;
    const autoPills = getQuickDatePills({
      todayStr,
      daysCount: Math.min(10, publicBookingMaxDays + 1),
      advisors: activeTeamMembers,
      schedules,
      appointments,
      requiredSlots: plan.requiredSlots,
      durationMinutes: plan.durationMinutes,
      nowMs
    });
    const firstOpen = autoPills.find((p) => p.availableCount > 0)?.dateStr;
    const nextDate = formData.date || firstOpen || todayStr;

    setFormData((prev) => {
      const mergedParts = BODY_PARTS.filter(
        (p) => prev.bodyParts.includes(p) || aiResult.bodyParts.includes(p)
      );
      const existingNeeds = (prev.needs || '').trim();
      const sourceText = (aiResult.sourceText || '').trim();
      const nextNeeds =
        !sourceText
          ? existingNeeds
          : existingNeeds.includes(sourceText)
            ? existingNeeds
            : existingNeeds
              ? `${existingNeeds}\n${sourceText}`
              : sourceText;

      return {
        ...prev,
        isFirstTime: plan.isFirstTime,
        durationMinutes: plan.durationMinutes,
        serviceType: plan.serviceType,
        date: nextDate,
        timeSlots: [],
        advisorId: '',
        bodyParts: mergedParts,
        needs: nextNeeds
      };
    });
    setShowNearbyRec(false);
    setRecAdvisorId('any');
    setExpandedRecDates({});
    setShowWaitlistForm(false);
    setWaitlistSubmitted(null);
    setShowAiHelper(false);
    showToast(`已套用「${plan.shortLabel}」，並自動勾選部位與帶入備註！`, 'success');
  };

  const handleSelectDate = (dateStr) => {
    setFormData((prev) => ({
      ...prev,
      date: dateStr,
      timeSlots: [],
      advisorId: ''
    }));
    setShowNearbyRec(false);
    setExpandedRecDates({});
    setShowWaitlistForm(false);
    setWaitlistSubmitted(null);
  };

  const handleSelectSlotBlock = (block) => {
    setFormData((prev) => {
      const stillFree =
        prev.advisorId === 'any' ||
        (prev.advisorId && block.availableAdvisors.some((m) => m.id === prev.advisorId));
      return {
        ...prev,
        timeSlots: block.slots,
        advisorId: stillFree ? prev.advisorId : ''
      };
    });
    setShowNearbyRec(false);
  };

  const handlePickRecommendedSlot = (dateStr, block) => {
    setFormData((prev) => ({
      ...prev,
      date: dateStr,
      timeSlots: block.slots,
      advisorId: recAdvisorId && recAdvisorId !== 'any' ? recAdvisorId : ''
    }));
    setShowNearbyRec(false);
    setExpandedRecDates({});
    const { date, weekday } = getDayLabel(dateStr);
    showToast(`已帶入 ${date} (週${weekday}) ${block.displayRange}`, 'success');
  };

  const handleSelectAdvisor = (advId) => {
    setFormData((prev) => ({
      ...prev,
      advisorId: advId
    }));
  };

  const isFirstTimeBooking =
    successData?.isFirstTime === 'yes' || successData?.customerType === '首次評估';
  const intakeUrl = isFirstTimeBooking
    ? successData?.intakeUrl ||
      buildIntakeUrl({
        name: successData?.name || '',
        phone: successNormPhone,
        bodyParts: successData?.bodyParts,
        painLevel: successData?.painLevel,
        needs: successData?.needs
      })
    : '';

  const handleRebookFromPassport = ({ name, phone, lastDuration, lastBodyParts = [] }) => {
    const plan =
      Number(lastDuration) === 30
        ? BOOKING_PLANS.RETURN_30
        : Number(lastDuration) === 90
          ? BOOKING_PLANS.RETURN_90
          : BOOKING_PLANS.RETURN_60;

    const autoPills = getQuickDatePills({
      todayStr,
      daysCount: Math.min(10, publicBookingMaxDays + 1),
      advisors: activeTeamMembers,
      schedules,
      appointments,
      requiredSlots: plan.requiredSlots,
      durationMinutes: plan.durationMinutes,
      nowMs
    });
    const firstOpen = autoPills.find((p) => p.availableCount > 0)?.dateStr;
    const validParts = Array.isArray(lastBodyParts)
      ? lastBodyParts.filter((p) => BODY_PARTS.includes(p))
      : [];

    setSuccessData(null);
    setFormData((prev) => ({
      ...prev,
      name: name || prev.name,
      phone: phone || prev.phone,
      isFirstTime: 'no',
      durationMinutes: plan.durationMinutes,
      serviceType: plan.serviceType,
      date: firstOpen || todayStr,
      timeSlots: [],
      advisorId: '',
      bodyParts: validParts,
      needs: ''
    }));
    setShowNearbyRec(false);
    setRecAdvisorId('any');
    setExpandedRecDates({});
    setShowWaitlistForm(false);
    setWaitlistSubmitted(null);
    setShowAiHelper(false);
    setAppMode('booking');
    if (typeof window !== 'undefined' && window.scrollTo) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    showToast('✨ 已帶入您的舊客資料，直接挑選本次日期與時段即可！', 'success');
  };

  const handleCopyIntakeLink = async () => {
    if (!intakeUrl) return;
    const ok = await copyToClipboard(intakeUrl);
    if (ok) {
      setCopiedIntake(true);
      setTimeout(() => setCopiedIntake(false), 2500);
    }
  };

  const handleSubmitWaitlist = async () => {
    const cleanName = (formData.name || '').trim();
    const cleanPhone = normalizeContact(formData.phone || '');
    if (!cleanName || !cleanPhone) {
      showToast('請先填寫姓名與聯絡電話，即可一鍵登記候補！');
      return;
    }
    if (!formData.date) {
      showToast('請先選擇您希望候補的日期！');
      return;
    }
    setIsSavingWaitlist(true);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      const targetAdvId = recAdvisorId || formData.advisorId || 'any';
      const advObj = teamMembers.find((m) => m.id === targetAdvId);
      const submittedNote = waitlistNote.trim();
      const resolvedAdvisorName = targetAdvId === 'any' ? '不指定顧問' : advObj?.name || targetAdvId;
      await addDoc(collection(db, 'waitlist'), {
        name: cleanName,
        phone: cleanPhone,
        date: formData.date,
        preferredPeriod: waitlistPeriod,
        serviceType: formData.serviceType || '運動恢復調理',
        advisorId: targetAdvId,
        advisorName: resolvedAdvisorName,
        note: submittedNote,
        status: 'waiting',
        createdAt: new Date().toISOString()
      });
      setWaitlistSubmitted({
        date: formData.date,
        dateLabel: selectedDateLabel || formData.date,
        period: waitlistPeriod,
        note: submittedNote,
        advisorName: resolvedAdvisorName
      });
      setWaitlistNote('');
      showToast('已為您登記候補（尚非正式預約），也可同步用 LINE 請專人協調！', 'success');
    } catch (err) {
      showToast('登記候補失敗：' + err.message);
    } finally {
      setIsSavingWaitlist(false);
    }
  };

  const step1Done = Boolean(selectedPlan);
  const step2Done = Boolean(step1Done && formData.date && selectedBlock);
  const step3Done = Boolean(step2Done && isAdvisorValidForSlot);
  const step4Ready = step3Done;
  const canSubmit = Boolean(step3Done && formData.name?.trim() && formData.phone?.trim());

  const steps = [
    { num: '1', label: '體況與時長', done: step1Done, active: !step1Done },
    { num: '2', label: '日期時段', done: step2Done, active: step1Done && !step2Done },
    { num: '3', label: '選擇顧問', done: step3Done, active: step2Done && !step3Done },
    { num: '4', label: '聯絡確認', done: false, active: step4Ready }
  ];

  const renderAdvisorCard = (advisor, isSelected, onClick) => {
    const specs = Array.isArray(advisor.specialties) ? advisor.specialties.slice(0, 2) : [];
    return (
      <button
        key={advisor.id}
        type="button"
        onClick={onClick}
        className={`text-left p-3 rounded-2xl border-2 transition-all flex items-center gap-3 ${
          isSelected
            ? 'border-[#192039] bg-[#192039]/[0.04] shadow-sm'
            : 'border-stone-200/80 bg-white hover:border-[#e3b5a1]'
        }`}
      >
        {advisor.avatarUrl ? (
          <img
            src={advisor.avatarUrl}
            alt={advisor.name}
            className="w-11 h-11 rounded-full object-cover border-2 border-[#e3b5a1]/70 shrink-0 bg-[#192039]"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        ) : (
          <div className="w-11 h-11 rounded-full bg-[#192039] text-[#e3b5a1] font-black text-base flex items-center justify-center shrink-0 border border-[#e3b5a1]/45">
            {(advisor.name || '?').slice(0, 1)}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-black text-sm text-[#192039] truncate">{advisor.name}</span>
            {isSelected && (
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#192039] text-[#e3b5a1] shrink-0">
                已選
              </span>
            )}
          </div>
          {specs.length > 0 ? (
            <div className="flex flex-wrap gap-1 mt-1">
              {specs.map((sp) => (
                <span
                  key={sp}
                  className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#f3ece4] text-[#7c5340] border border-[#e3b5a1]/50"
                >
                  {sp}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs font-medium text-slate-500 mt-0.5 truncate">
              {advisor.bio || '動作評估與運動恢復顧問'}
            </p>
          )}
        </div>
      </button>
    );
  };

  return (
    <div className="max-w-xl mx-auto space-y-4 pb-16 sm:pb-8">
      {/* Top Segmented Tabs */}
      <div className="flex bg-[#0b1628]/90 backdrop-blur-xl p-1.5 rounded-2xl max-w-md mx-auto border border-[#e3b5a1]/25 shadow-[0_12px_28px_-8px_rgba(0,0,0,0.48)] gap-1">
        <button
          type="button"
          onClick={() => setAppMode('booking')}
          className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition-all duration-200 ${
            appMode === 'booking'
              ? 'bg-gradient-to-r from-[#e3b5a1] to-[#d9a690] text-[#0b1628] shadow-[0_6px_18px_-6px_rgba(227,181,161,0.55)]'
              : 'text-white/60 hover:text-white/95 hover:bg-white/[0.06]'
          }`}
        >
          線上預約
        </button>
        <button
          type="button"
          onClick={() => setAppMode('tracking')}
          className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition-all duration-200 ${
            appMode === 'tracking'
              ? 'bg-gradient-to-r from-[#e3b5a1] to-[#d9a690] text-[#0b1628] shadow-[0_6px_18px_-6px_rgba(227,181,161,0.55)]'
              : 'text-white/60 hover:text-white/95 hover:bg-white/[0.06]'
          }`}
        >
          我的預約 / 護照
        </button>
        <a
          href={`${SUITE_URLS.medical}/intake`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 py-2.5 rounded-xl text-sm font-bold text-center text-white/60 hover:text-white/95 hover:bg-white/[0.06] transition-all duration-200"
          title="預約後線上預填首次身體評估與服務同意書（到店報到請於現場掃碼）"
        >
          行前評估表
        </a>
      </div>

      {appMode === 'booking' && (
        <>
          {successData ? (
            <div className="bg-white rounded-3xl border border-[#e3b5a1]/35 shadow-[0_18px_46px_-12px_rgba(11,22,40,0.28)] p-6 sm:p-8 text-center animate-fade-up overflow-hidden">
              <div className="brand-card-surface -mx-6 -mt-6 sm:-mx-8 sm:-mt-8 mb-6 px-6 sm:px-8 py-6 rounded-t-3xl border-b border-[#e3b5a1]/25 relative overflow-hidden">
                <img
                  src="/logo.png"
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute -right-8 -bottom-10 w-36 h-36 object-contain opacity-[0.09]"
                />
                <div className="relative z-10 flex flex-col items-center">
                  <div className="w-16 h-16 rounded-full bg-[#9aa486]/20 border border-[#9aa486]/50 flex items-center justify-center mb-3.5 shadow-[0_8px_24px_-6px_rgba(154,164,134,0.45)]">
                    <CheckCircle size={36} className="text-[#dce7c9]" />
                  </div>
                  <p className="text-[10px] font-bold tracking-[0.26em] text-[#e3b5a1]/90 uppercase mb-1.5">
                    Smart Recovery · Reservation Confirmed
                  </p>
                  <h2 className="text-2xl font-black text-white tracking-[0.06em]">
                    預約申請已送出！
                  </h2>
                  <div className="brand-hairline w-36 my-2.5" />
                  <p className="text-white/75 text-xs sm:text-sm leading-relaxed max-w-md">
                    我們已收到您的預約並為您保留時段。下方可依需求自由加入行事曆或開啟官方 LINE 預約提醒。
                  </p>
                </div>
              </div>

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
                  href={generateGoogleCalendarLink(
                    successData?.date,
                    successData?.time,
                    successData?.service,
                    successData?.advisor
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-blue-50/80 hover:bg-blue-100/80 text-blue-700 border border-blue-200/80 py-3.5 px-3 rounded-xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors"
                >
                  <Calendar size={18} /> Google 行事曆
                </a>
                <button
                  type="button"
                  onClick={() => {
                    const mapsUrl =
                      (studioConfig?.studioMapsUrl || '').trim() ||
                      'https://www.google.com/maps/search/?api=1&query=智理運動恢復';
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
                href={
                  (studioConfig?.studioMapsUrl || '').trim() ||
                  'https://www.google.com/maps/search/?api=1&query=智理運動恢復'
                }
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
                    <span className="bg-white border border-stone-200/80 text-[#192039] px-3 py-1 rounded-lg text-base font-bold">
                      {successData?.customerType || '無'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center border-b border-stone-200/70 pb-3">
                    <span className="text-slate-500 text-base">預約項目</span>
                    <span className="text-[#192039] font-bold text-base text-right max-w-[185px] truncate">
                      {successData?.service || '無'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center border-b border-stone-200/70 pb-3">
                    <span className="text-slate-500 text-base">安排顧問</span>
                    <span className="text-[#192039] font-bold text-base">
                      {successData?.advisor || '無'}
                      {successData?.wasAutoAssigned && (
                        <span className="ml-1 text-xs text-emerald-600">(系統自動指派)</span>
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between items-center border-b border-stone-200/70 pb-3">
                    <span className="text-slate-500 text-base">預約日期</span>
                    <span className="bg-emerald-50 text-emerald-700 border border-emerald-200/70 px-3 py-1 rounded-lg text-base font-bold tabular-nums">
                      {successData?.date || '無'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center pb-1">
                    <span className="text-slate-500 text-base">預約時間</span>
                    <span className="bg-[#192039] text-[#e3b5a1] px-3 py-1 rounded-lg text-base font-bold tabular-nums">
                      {successData?.time || '無'}
                    </span>
                  </div>
                </div>
              </div>
              <LineBindCard
                phone={successData?.phone || ''}
                studioConfig={studioConfig}
                customerByNormPhone={customerByNormPhone}
                isBoundOverride={successLineBound}
              />
              <button
                type="button"
                onClick={() => setSuccessData(null)}
                className="text-base text-slate-400 hover:text-slate-600 underline mt-2 transition-colors"
              >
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
            <div className="space-y-3.5">
              {/* Compact Single-Line 4-Step Progress Bar */}
              <div className="bg-[#f6f5f0] border border-stone-200/80 rounded-2xl px-3 sm:px-4 py-2.5 flex items-center justify-between gap-1.5">
                {steps.map((st, idx) => (
                  <div key={st.num} className="flex items-center flex-1 min-w-0 last:flex-initial">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-full text-[11px] font-black flex items-center justify-center shrink-0 transition-all ${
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
                        className={`text-[11px] font-bold truncate ${
                          st.done || st.active ? 'text-[#192039]' : 'text-slate-400'
                        }`}
                      >
                        {st.label}
                      </span>
                    </div>
                    {idx < steps.length - 1 && (
                      <div
                        className={`h-[2px] flex-1 mx-1.5 rounded-full transition-colors ${
                          st.done ? 'bg-[#9aa486]' : 'bg-stone-200'
                        }`}
                      />
                    )}
                  </div>
                ))}
              </div>

              <BookingDisclaimer
                isOpen={isDisclaimerOpen}
                onToggle={() => setIsDisclaimerOpen((prev) => !prev)}
                sectionRef={disclaimerRef}
              />

              {studioConfig?.bookingNoticeBanner?.trim() && (
                <div className="px-4 py-3 rounded-2xl bg-gradient-to-r from-[#faf5ef] via-[#fdf9f4] to-[#f4f7f0] border border-[#e3b5a1]/80 text-xs sm:text-sm font-bold text-[#192039] shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] leading-relaxed animate-fade-up">
                  {studioConfig.bookingNoticeBanner.trim()}
                </div>
              )}

              {/* Single Streamlined Booking Card */}
              <div className="bg-white rounded-3xl border border-stone-200/80 shadow-[0_8px_30px_-8px_rgba(25,32,57,0.14)] p-5 sm:p-7 relative overflow-hidden">
                <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#9aa486] via-[#d5b9a5] to-[#e3b5a1]" />

                <form onSubmit={handleSubmit} className="space-y-6">
                  {/* Step 1: Body Check + Collapsible AI Helper + First-Time / Duration & +30m Add-on (No Prices) */}
                  <section className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-base font-black text-[#192039] flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-[#192039] text-[#e3b5a1] text-xs font-black flex items-center justify-center shrink-0">
                          1
                        </span>
                        身體狀況與預約時長
                      </h2>
                      {studioConfig?.showAiHelper !== false && (
                        <button
                          type="button"
                          onClick={() => setShowAiHelper((p) => !p)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                            showAiHelper
                              ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] shadow-sm'
                              : 'bg-[#faf6f1] text-[#7c5340] border-[#e3b5a1]/75 hover:bg-[#f3ece4]'
                          }`}
                        >
                          <Sparkles size={13} />
                          <span>{showAiHelper ? '收合 AI 顧問' : '不確定怎麼選？問 AI 顧問'}</span>
                        </button>
                      )}
                    </div>

                    {/* Collapsible AI Recovery Helper (Option C) */}
                    {studioConfig?.showAiHelper !== false && showAiHelper && (
                      <div className="bg-gradient-to-br from-[#faf6f1] to-white border border-[#e3b5a1]/70 rounded-2xl p-4 space-y-3 animate-fade-up">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-sm font-black text-[#192039]">
                            <MessageSquare size={15} className="text-[#c58e75]" />
                            <span>AI 評估小幫手</span>
                          </div>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-[#e3b5a1]/50 text-[#7c5340]">
                            幫您挑時長＋帶入備註
                          </span>
                        </div>
                        <textarea
                          value={aiInput}
                          onChange={(e) => setAiInput(e.target.value)}
                          rows={2}
                          placeholder="例如：第一次來，最近深蹲後下背、右髖跟大腿都很緊，需要加時嗎？"
                          className="w-full p-3 bg-white border border-stone-200/90 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#e3b5a1] resize-none transition-all"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={handleAskAiHelper}
                            disabled={aiLoading || !aiInput.trim()}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#192039] hover:bg-[#232d48] text-[#e3b5a1] text-xs font-black disabled:opacity-50 transition-colors shadow-sm"
                          >
                            {aiLoading ? (
                              <RefreshCw size={14} className="animate-spin" />
                            ) : (
                              <Sparkles size={14} />
                            )}
                            <span>{aiLoading ? '評估中...' : '請 AI 幫我評估建議'}</span>
                          </button>
                          <span className="text-[11px] font-medium text-slate-400">
                            也歡迎點右下角 LINE 由專人評估
                          </span>
                        </div>

                        {aiResult && (
                          <div className="bg-white border border-[#9aa486]/45 rounded-xl p-3.5 space-y-2.5 animate-fade-up">
                            <p className="text-sm text-[#192039] leading-relaxed font-medium">
                              {aiResult.reply}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-[#192039] text-[#e3b5a1]">
                                推薦：{aiResult.plan.shortLabel}
                              </span>
                              {aiResult.bodyParts.map((part) => (
                                <span
                                  key={part}
                                  className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#eef2e8] text-[#4a5738] border border-[#9aa486]/35"
                                >
                                  {part}
                                </span>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={handleApplyAiSuggestion}
                              className="w-full py-2.5 px-3 rounded-xl bg-[#9aa486] hover:bg-[#879272] text-white text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 transition-colors shadow-sm"
                            >
                              <CheckCircle size={15} />
                              <span>👉 套用建議（自動選好時長、部位並帶入備註）</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Retained Body Check Card: Pain/Tightness Slider + Multi-Select Body Parts */}
                    <div className="bg-[#faf9f6] border border-stone-200/80 rounded-2xl p-4 space-y-4">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <label className="text-sm font-bold text-[#192039]">
                            目前的疼痛 / 緊繃程度 (1-10分)
                          </label>
                          <span className="text-sm font-black text-[#5c674c] bg-[#eef2e8] border border-[#9aa486]/35 px-2.5 py-0.5 rounded-full tabular-nums">
                            {formData.painLevel} 分
                          </span>
                        </div>
                        <input
                          type="range"
                          min="1"
                          max="10"
                          value={formData.painLevel}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              painLevel: parseInt(e.target.value, 10)
                            }))
                          }
                          className="w-full accent-[#9aa486]"
                          aria-label="目前的疼痛或緊繃程度"
                        />
                        <div className="flex justify-between text-[11px] font-bold text-slate-400 mt-0.5 tabular-nums">
                          <span>1 (輕微)</span>
                          <span>10 (極度不適)</span>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-stone-200/70 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <label className="text-sm font-bold text-[#192039]">
                            主要不適部位（可複選）
                          </label>
                          <span className="text-[11px] font-bold text-[#6f7b5b] tabular-nums">
                            {formData.bodyParts.length > 0
                              ? `已選 ${formData.bodyParts.length} 處${
                                  formData.bodyParts.length > 2 ? '（建議 60 分或加時）' : ''
                                }`
                              : '30分約 1–2 處・3 處以上建議 60 分'}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {BODY_PARTS.map((part) => (
                            <button
                              key={part}
                              type="button"
                              onClick={() => toggleBodyPart(part)}
                              className={`px-3 py-1.5 rounded-xl text-sm font-bold border transition-all duration-150 ${
                                formData.bodyParts.includes(part)
                                  ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] shadow-sm'
                                  : 'bg-white text-slate-600 border-stone-200/80 hover:border-[#9aa486]/60'
                              }`}
                            >
                              {part}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* First-Time / Returning + Duration + Optional +30m Add-on */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-sm font-bold text-[#192039]">
                          您是首次來店嗎？ *
                        </label>
                        {selectedPlan && (
                          <span className="text-xs font-bold text-[#5c674c] bg-[#f4f7f0] border border-[#9aa486]/35 px-2.5 py-0.5 rounded-full tabular-nums">
                            共 {selectedPlan.durationMinutes} 分鐘
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleSelectPlan(BOOKING_PLANS.FIRST_40)}
                          className={`text-left p-3.5 rounded-2xl border-2 transition-all duration-200 ${
                            formData.isFirstTime === 'yes'
                              ? 'bg-[#192039] text-white border-[#192039] shadow-sm'
                              : 'bg-[#faf9f6] text-[#192039] border-stone-200/80 hover:border-[#e3b5a1]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-black text-sm sm:text-base">首次來店</span>
                            <span
                              className={`text-[11px] font-black px-2 py-0.5 rounded-full tabular-nums ${
                                formData.isFirstTime === 'yes'
                                  ? 'bg-[#e3b5a1] text-[#192039]'
                                  : 'bg-[#f3ece4] text-[#7c5340]'
                              }`}
                            >
                              {formData.isFirstTime === 'yes' && Number(formData.durationMinutes) === 70
                                ? '70 分鐘'
                                : '40 分鐘'}
                            </span>
                          </div>
                          <p
                            className={`text-xs font-medium mt-1 leading-snug ${
                              formData.isFirstTime === 'yes' ? 'text-white/75' : 'text-slate-500'
                            }`}
                          >
                            評估＋1～2 處重點調理
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={handleSelectReturnMode}
                          className={`text-left p-3.5 rounded-2xl border-2 transition-all duration-200 ${
                            formData.isFirstTime === 'no'
                              ? 'bg-[#192039] text-white border-[#192039] shadow-sm'
                              : 'bg-[#faf9f6] text-[#192039] border-stone-200/80 hover:border-[#e3b5a1]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-black text-sm sm:text-base">舊客回訪</span>
                            <span
                              className={`text-[11px] font-black px-2 py-0.5 rounded-full tabular-nums ${
                                formData.isFirstTime === 'no'
                                  ? 'bg-[#e3b5a1] text-[#192039]'
                                  : 'bg-[#eef2e8] text-[#4a5738]'
                              }`}
                            >
                              {formData.isFirstTime === 'no' && Number(formData.durationMinutes) === 90
                                ? '90 分鐘'
                                : '30 / 60 分'}
                            </span>
                          </div>
                          <p
                            className={`text-xs font-medium mt-1 leading-snug ${
                              formData.isFirstTime === 'no' ? 'text-white/75' : 'text-slate-500'
                            }`}
                          >
                            依今日不適部位數選擇
                          </p>
                        </button>
                      </div>

                      {/* First-time optional +30m add-on */}
                      {formData.isFirstTime === 'yes' && (
                        <div className="space-y-2 animate-fade-up">
                          <button
                            type="button"
                            onClick={handleToggleFirstTimeExtra30}
                            className={`w-full px-3.5 py-2.5 rounded-xl border-2 text-left flex items-center justify-between gap-2 transition-all ${
                              Number(formData.durationMinutes) === 70
                                ? 'bg-[#9aa486]/15 border-[#9aa486] text-[#192039]'
                                : 'bg-white border-dashed border-stone-300 text-slate-600 hover:border-[#9aa486]'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                                  Number(formData.durationMinutes) === 70
                                    ? 'bg-[#9aa486] border-[#9aa486] text-white'
                                    : 'bg-[#f6f5f0] border-stone-300 text-slate-400'
                                }`}
                              >
                                {Number(formData.durationMinutes) === 70 ? (
                                  <Check size={13} />
                                ) : (
                                  <Plus size={13} />
                                )}
                              </span>
                              <span className="text-xs sm:text-sm font-bold truncate">
                                加時 30 分鐘（共 70 分鐘・適合超過 2 處不適）
                              </span>
                            </div>
                            <span className="text-[11px] font-black text-[#5c674c] shrink-0">
                              {Number(formData.durationMinutes) === 70 ? '已加時' : '選填'}
                            </span>
                          </button>

                          {formData.bodyParts.length > 2 && Number(formData.durationMinutes) !== 70 && (
                            <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200/80 rounded-xl px-3 py-2 leading-relaxed">
                              💡 您勾選了 {formData.bodyParts.length} 處不適（40 分鐘約處理 1～2 處重點），若想一次完整處理可點選上方「加時 30 分鐘」，或到店由顧問評估優先順序。
                            </p>
                          )}
                        </div>
                      )}

                      {/* Returning client 30/60 + optional +30m add-on */}
                      {formData.isFirstTime === 'no' && (
                        <div className="bg-[#f6f5f0] p-2.5 rounded-2xl border border-stone-200/80 space-y-2 animate-fade-up">
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => handleSelectPlan(BOOKING_PLANS.RETURN_30)}
                              className={`py-2.5 px-3 rounded-xl border-2 transition-all text-left ${
                                Number(formData.durationMinutes) === 30
                                  ? 'bg-[#9aa486] text-white border-[#9aa486] shadow-sm'
                                  : 'bg-white text-[#192039] border-stone-200/80 hover:border-[#9aa486]'
                              }`}
                            >
                              <div className="font-black text-sm">30 分鐘</div>
                              <div
                                className={`text-xs font-medium mt-0.5 ${
                                  Number(formData.durationMinutes) === 30
                                    ? 'text-white/90'
                                    : 'text-slate-500'
                                }`}
                              >
                                處理 1～2 個不適部位
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleSelectPlan(BOOKING_PLANS.RETURN_60)}
                              className={`py-2.5 px-3 rounded-xl border-2 transition-all text-left ${
                                Number(formData.durationMinutes) === 60 ||
                                Number(formData.durationMinutes) === 90
                                  ? 'bg-[#9aa486] text-white border-[#9aa486] shadow-sm'
                                  : 'bg-white text-[#192039] border-stone-200/80 hover:border-[#9aa486]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-black text-sm">60 分鐘</span>
                                {formData.bodyParts.length > 2 && (
                                  <span
                                    className={`text-[10px] font-black px-1.5 py-0.5 rounded-full ${
                                      Number(formData.durationMinutes) === 60 ||
                                      Number(formData.durationMinutes) === 90
                                        ? 'bg-white/25 text-white'
                                        : 'bg-[#f3ece4] text-[#7c5340]'
                                    }`}
                                  >
                                    推薦
                                  </span>
                                )}
                              </div>
                              <div
                                className={`text-xs font-medium mt-0.5 ${
                                  Number(formData.durationMinutes) === 60 ||
                                  Number(formData.durationMinutes) === 90
                                    ? 'text-white/90'
                                    : 'text-slate-500'
                                }`}
                              >
                                超過 2 個部位・深層調理
                              </div>
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={handleToggleReturnExtra30}
                            className={`w-full px-3.5 py-2.5 rounded-xl border-2 text-left flex items-center justify-between gap-2 transition-all ${
                              Number(formData.durationMinutes) === 90
                                ? 'bg-[#192039] border-[#192039] text-[#e3b5a1]'
                                : 'bg-white border-dashed border-stone-300 text-slate-600 hover:border-[#9aa486]'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                                  Number(formData.durationMinutes) === 90
                                    ? 'bg-[#e3b5a1] border-[#e3b5a1] text-[#192039]'
                                    : 'bg-[#f6f5f0] border-stone-300 text-slate-400'
                                }`}
                              >
                                {Number(formData.durationMinutes) === 90 ? (
                                  <Check size={13} />
                                ) : (
                                  <Plus size={13} />
                                )}
                              </span>
                              <span className="text-xs sm:text-sm font-bold truncate">
                                加時 30 分鐘（共 90 分鐘・多部位／全身深度加強）
                              </span>
                            </div>
                            <span className="text-[11px] font-black shrink-0">
                              {Number(formData.durationMinutes) === 90 ? '已加時' : '選填'}
                            </span>
                          </button>

                          {formData.bodyParts.length > 2 && Number(formData.durationMinutes) === 30 && (
                            <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 border border-amber-200/90 rounded-xl px-3 py-2 text-xs text-amber-900">
                              <span className="font-bold">
                                💡 您選了 {formData.bodyParts.length} 處不適，30 分鐘較建議處理 1～2 處。
                              </span>
                              <button
                                type="button"
                                onClick={() => handleSelectPlan(BOOKING_PLANS.RETURN_60)}
                                className="px-2.5 py-1 rounded-lg bg-[#192039] text-[#e3b5a1] font-black shrink-0"
                              >
                                改選 60 分鐘
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </section>

                  {/* Step 2: Date & Time Slots */}
                  {selectedPlan && (
                    <section className="space-y-3.5 pt-5 border-t border-stone-200/75 animate-fade-up">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-base font-black text-[#192039] flex items-center gap-2">
                          <span className="w-6 h-6 rounded-full bg-[#192039] text-[#e3b5a1] text-xs font-black flex items-center justify-center shrink-0">
                            2
                          </span>
                          選擇日期與時段
                        </h2>
                        <div className="flex items-center gap-2 flex-wrap">
                          {publicBookingMaxDays < 365 && (
                            <span className="text-[11px] font-bold text-[#6e795c] bg-[#f4f7f0] border border-[#9aa486]/35 px-2 py-0.5 rounded-full tabular-nums">
                              開放未來 {publicBookingMaxDays} 天內預約
                            </span>
                          )}
                          {selectedBlock && (
                            <span className="text-xs font-black text-[#192039] bg-[#f3ece4] border border-[#e3b5a1]/60 px-2.5 py-0.5 rounded-full tabular-nums">
                              {selectedDateLabel} {selectedBlock.displayRange}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Quick 10-day horizontal strip + date picker */}
                      <div className="flex items-stretch gap-2">
                        <div className="flex-1 flex gap-1.5 overflow-x-auto pb-1 -mx-0.5 px-0.5">
                          {quickDatePills.map((pill) => {
                            const active = formData.date === pill.dateStr;
                            const isFull = teamLoaded && pill.availableCount === 0;
                            return (
                              <button
                                key={pill.dateStr}
                                type="button"
                                onClick={() => handleSelectDate(pill.dateStr)}
                                className={`shrink-0 min-w-[58px] py-2 px-2 rounded-xl border text-center transition-all tabular-nums flex flex-col items-center justify-center gap-0.5 ${
                                  active
                                    ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] shadow-sm'
                                    : isFull
                                      ? 'bg-stone-50 text-slate-400 border-stone-200/70'
                                      : 'bg-[#faf9f6] text-[#192039] border-stone-200/80 hover:border-[#9aa486]'
                                }`}
                              >
                                <span className="text-[10px] font-bold opacity-80">
                                  {pill.isToday ? '今天' : pill.isTomorrow ? '明天' : `週${pill.weekday}`}
                                </span>
                                <span className="text-xs font-black leading-tight">{pill.shortDate}</span>
                                <span className="h-2.5 flex items-center justify-center">
                                  {!teamLoaded ? (
                                    <span className="w-1.5 h-1.5 rounded-full bg-stone-300" />
                                  ) : pill.availableCount > 0 ? (
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full ${
                                        active ? 'bg-[#e3b5a1]' : 'bg-[#9aa486]'
                                      }`}
                                    />
                                  ) : (
                                    <span className="text-[10px] font-bold text-slate-400 leading-none">
                                      滿
                                    </span>
                                  )}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        <label
                          className="shrink-0 w-12 rounded-xl bg-[#f6f5f0] border border-stone-200/80 hover:border-[#e3b5a1] flex flex-col items-center justify-center cursor-pointer relative overflow-hidden"
                          title="選擇其他日期"
                        >
                          <Calendar size={17} className="text-[#192039]" />
                          <span className="text-[10px] font-bold text-slate-500 mt-0.5">更多</span>
                          <input
                            type="date"
                            name="date"
                            value={formData.date}
                            onChange={(e) => {
                              const picked = e.target.value;
                              if (picked && maxBookingDateStr && picked > maxBookingDateStr) {
                                showToast(
                                  `目前線上開放未來 ${publicBookingMaxDays} 天內（至 ${maxBookingDateStr}）預約，更遠期需求歡迎透過官方 LINE 專人安排。`,
                                  'info'
                                );
                                return;
                              }
                              handleInputChange(e);
                            }}
                            min={todayStr}
                            max={maxBookingDateStr}
                            className="absolute inset-0 opacity-0 cursor-pointer"
                            aria-label="選擇其他預約日期"
                          />
                        </label>
                      </div>

                      {/* Slot buttons */}
                      {!teamLoaded ? (
                        <div className="p-5 rounded-2xl bg-[#f6f5f0] text-center text-sm font-bold text-slate-500">
                          正在載入可預約時段...
                        </div>
                      ) : activeTeamMembers.length === 0 ? (
                        <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 text-center space-y-2">
                          <p className="text-sm font-bold text-amber-800">
                            目前尚未開放線上可預約顧問，歡迎透過官方 LINE 聯繫我們安排！
                          </p>
                        </div>
                      ) : !formData.date ? (
                        <div className="p-5 rounded-2xl bg-[#f6f5f0] border border-dashed border-stone-300 text-center text-sm text-slate-500">
                          請先點選上方日期
                        </div>
                      ) : dayBlocks.length === 0 ? (
                        <div className="p-4 rounded-2xl bg-rose-50/75 border border-rose-200/80 text-center">
                          <p className="text-sm font-bold text-rose-700">
                            {selectedDateLabel} 目前已額滿或未開放，下方為您推薦前後 1～2 天時段
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                            {dayBlocks.map((block) => {
                              const isSelected = selectedStartTime === block.startTime;
                              const isAfterMidnight = parseInt(block.startTime.split(':')[0], 10) < 6;
                              return (
                                <button
                                  key={block.startTime}
                                  type="button"
                                  onClick={() => handleSelectSlotBlock(block)}
                                  className={`py-2.5 px-2 rounded-xl border text-sm font-black tabular-nums transition-all duration-150 ${
                                    isSelected
                                      ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] shadow-sm'
                                      : 'bg-white text-[#192039] border-stone-200/80 hover:border-[#9aa486] hover:bg-[#faf9f6]'
                                  }`}
                                >
                                  {block.startTime}
                                  {isAfterMidnight && (
                                    <span className="block text-[9px] font-bold opacity-75 leading-none mt-0.5">
                                      隔日凌晨
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() => setShowNearbyRec((p) => !p)}
                              className="text-xs font-bold text-[#6f7b5b] hover:text-[#192039] inline-flex items-center gap-1 underline underline-offset-4 transition-colors"
                            >
                              {showNearbyRec ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                              沒有您想要的時間？看看前後 1～2 天推薦時段
                            </button>
                            {selectedBlock && (
                              <span className="text-xs font-bold text-slate-500 tabular-nums">
                                <Clock size={12} className="inline -mt-0.5 mr-0.5" />
                                {selectedBlock.displayRange}（{durationMinutes}分鐘）
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Nearby ±1~2 Days Recommendation Panel (Asks Advisor Preference First) */}
                      {isRecOpen && (
                        <div className="p-4 rounded-2xl bg-[#faf8f4] border border-[#e3b5a1]/75 space-y-3.5 animate-fade-up">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="text-sm font-black text-[#192039] flex items-center gap-1.5">
                                <Sparkles size={15} className="text-[#c58e75]" />
                                前後 1～2 天近期推薦時段
                              </h3>
                              <p className="text-xs text-slate-500 mt-0.5">
                                先告訴我們：您有需要指定顧問嗎？
                              </p>
                            </div>
                            {dayBlocks.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setShowNearbyRec(false)}
                                className="text-xs font-bold text-slate-400 hover:text-[#192039] px-2 py-1"
                              >
                                收合
                              </button>
                            )}
                          </div>

                          {/* Ask advisor preference */}
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => setRecAdvisorId('any')}
                              className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                                recAdvisorId === 'any'
                                  ? 'bg-[#192039] text-[#e3b5a1] border-[#192039]'
                                  : 'bg-white text-slate-600 border-stone-200 hover:border-[#e3b5a1]'
                              }`}
                            >
                              ✨ 不指定顧問（最快可約）
                            </button>
                            {activeTeamMembers.map((adv) => (
                              <button
                                key={adv.id}
                                type="button"
                                onClick={() => setRecAdvisorId(adv.id)}
                                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                                  recAdvisorId === adv.id
                                    ? 'bg-[#192039] text-[#e3b5a1] border-[#192039]'
                                    : 'bg-white text-slate-600 border-stone-200 hover:border-[#e3b5a1]'
                                }`}
                              >
                                {adv.name}
                              </button>
                            ))}
                          </div>

                          {/* Nearby ±2 days results */}
                          {nearbyRecommendations.nearbyDays.length > 0 ? (
                            <div className="space-y-2.5">
                              {nearbyRecommendations.nearbyDays.map((day) => {
                                const isExpanded = Boolean(expandedRecDates[day.dateStr]);
                                const visibleBlocks = isExpanded
                                  ? day.blocks
                                  : day.blocks.slice(0, 6);
                                const remainingCount = day.blocks.length - visibleBlocks.length;
                                return (
                                  <div
                                    key={day.dateStr}
                                    className="bg-white rounded-xl border border-stone-200/80 p-3 space-y-2"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-xs font-black text-[#192039] tabular-nums">
                                        {day.shortDate} (週{day.weekday})
                                      </span>
                                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#eef2e8] text-[#4a5738]">
                                        {day.relativeLabel}
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                      {visibleBlocks.map((block) => (
                                        <button
                                          key={`${day.dateStr}-${block.startTime}`}
                                          type="button"
                                          onClick={() => handlePickRecommendedSlot(day.dateStr, block)}
                                          className="px-3 py-1.5 rounded-lg bg-[#f6f5f0] hover:bg-[#192039] hover:text-[#e3b5a1] border border-stone-200/80 text-xs font-black text-[#192039] tabular-nums transition-colors"
                                        >
                                          {block.startTime}
                                        </button>
                                      ))}
                                      {remainingCount > 0 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setExpandedRecDates((prev) => ({
                                              ...prev,
                                              [day.dateStr]: true
                                            }))
                                          }
                                          className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-[#6f7b5b] hover:text-[#192039] underline underline-offset-2"
                                        >
                                          還有 {remainingCount} 個時段
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="bg-white rounded-xl border border-stone-200/80 p-3.5 text-center space-y-2.5">
                              <p className="text-xs font-bold text-slate-600">
                                {recAdvisorId !== 'any'
                                  ? '此顧問前後 1～2 天暫無空檔'
                                  : '前後 1～2 天目前皆已額滿'}
                              </p>
                              <div className="flex flex-wrap justify-center gap-2">
                                {recAdvisorId !== 'any' && (
                                  <button
                                    type="button"
                                    onClick={() => setRecAdvisorId('any')}
                                    className="px-3 py-1.5 rounded-xl bg-[#f3ece4] hover:bg-[#e3b5a1]/40 text-[#7c5340] text-xs font-bold border border-[#e3b5a1]/60 transition-colors"
                                  >
                                    改為不指定顧問，查看其他顧問空檔
                                  </button>
                                )}
                                {nearbyRecommendations.nextAvailableDay && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSelectDate(nearbyRecommendations.nextAvailableDay.dateStr)
                                    }
                                    className="px-3 py-1.5 rounded-xl bg-[#192039] text-[#e3b5a1] text-xs font-bold transition-colors tabular-nums"
                                  >
                                    前往最近可預約日期：
                                    {nearbyRecommendations.nextAvailableDay.shortDate} (週
                                    {nearbyRecommendations.nextAvailableDay.weekday})
                                  </button>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Optional compact waitlist toggle */}
                          {studioConfig?.showWaitlistOption !== false && (
                            <div className="pt-1 border-t border-[#e3b5a1]/35 flex justify-end">
                              <button
                                type="button"
                                onClick={() => setShowWaitlistForm((p) => !p)}
                                className="text-xs font-bold text-slate-500 hover:text-[#192039] underline underline-offset-4 transition-colors"
                              >
                                {showWaitlistForm
                                  ? '收合候補登記'
                                  : `⚡ 仍想等 ${selectedDateLabel} 釋出空檔？登記候補通知`}
                              </button>
                            </div>
                          )}

                          {studioConfig?.showWaitlistOption !== false && showWaitlistForm && formData.date && (
                            <div className="p-3 rounded-xl bg-white border border-stone-200/80 space-y-2.5 animate-fade-up">
                              {isWaitlistSubmittedForDate ? (
                                <div className="p-3.5 rounded-xl bg-[#f4faf6] border border-[#06C755]/35 space-y-2.5">
                                  <p className="text-xs sm:text-sm font-black text-[#057a35]">
                                    ✅ 已為您登記候補（尚非正式預約）
                                  </p>
                                  <p className="text-xs font-bold text-[#192039] tabular-nums">
                                    已登記 {waitlistSubmitted.dateLabel}・{waitlistSubmitted.period}
                                    {waitlistSubmitted.advisorName &&
                                    waitlistSubmitted.advisorName !== '不指定顧問'
                                      ? `・${waitlistSubmitted.advisorName}`
                                      : ''}
                                  </p>
                                  <p className="text-xs text-slate-600 leading-relaxed">
                                    目前尚未成立正式預約，若有空檔釋出將優先通知您。建議同步點擊下方 LINE 告訴我們，由專人為您加速協調其他合適時段！
                                  </p>
                                  <a
                                    href={waitlistConciergeLink.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={() => handleLineConciergeClick(waitlistConciergeLink)}
                                    className="w-full py-2.5 px-3 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                                  >
                                    <MessageCircle size={15} className="shrink-0" />
                                    同步用 LINE 告訴我們，專人加速協調
                                  </a>
                                  <div className="text-center">
                                    <button
                                      type="button"
                                      onClick={() => setWaitlistSubmitted(null)}
                                      className="text-[11px] font-bold text-slate-500 hover:text-[#192039] underline underline-offset-2"
                                    >
                                      登記其他時段 / 重新填寫
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <p className="text-xs text-slate-600 leading-relaxed">
                                    填寫聯絡方式與偏好時段，若 {selectedDateLabel || formData.date} 有空檔釋出將優先通知您（此為候補登記，尚非正式預約）：
                                  </p>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <input
                                      type="text"
                                      name="name"
                                      value={formData.name}
                                      onChange={handleInputChange}
                                      placeholder="您的真實姓名 *"
                                      className="p-2.5 rounded-xl bg-[#f6f5f0] border border-stone-200 text-xs font-bold text-[#192039] outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1]"
                                    />
                                    <input
                                      type="text"
                                      name="phone"
                                      value={formData.phone}
                                      onChange={handleInputChange}
                                      placeholder="聯絡電話 / LINE ID *"
                                      className="p-2.5 rounded-xl bg-[#f6f5f0] border border-stone-200 text-xs font-bold text-[#192039] outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1] tabular-nums"
                                    />
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <select
                                      value={waitlistPeriod}
                                      onChange={(e) => setWaitlistPeriod(e.target.value)}
                                      className="p-2.5 rounded-xl bg-[#f6f5f0] border border-stone-200 text-xs font-bold text-[#192039] outline-none"
                                    >
                                      <option value="不限時段">不限時段皆可</option>
                                      <option value="早班時段 (09:00-12:30)">早班時段 (09:00-12:30)</option>
                                      <option value="午班時段 (12:30-18:00)">午班時段 (12:30-18:00)</option>
                                      <option value="晚班時段 (18:00-01:30)">晚班時段 (18:00-01:30)</option>
                                    </select>
                                    <input
                                      type="text"
                                      value={waitlistNote}
                                      onChange={(e) => setWaitlistNote(e.target.value)}
                                      placeholder="方便的時間備註（選填）"
                                      className="p-2.5 rounded-xl bg-[#f6f5f0] border border-stone-200 text-xs outline-none"
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    disabled={isSavingWaitlist}
                                    onClick={handleSubmitWaitlist}
                                    className="w-full py-2 rounded-xl bg-[#192039] hover:bg-[#232d48] text-[#e3b5a1] text-xs font-bold transition-colors disabled:opacity-60"
                                  >
                                    {isSavingWaitlist ? '登記候補中...' : '送出候補登記'}
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {teamLoaded &&
                        studioConfig?.showLineConciergeCard !== false &&
                        !(showWaitlistForm && isWaitlistSubmittedForDate) && (
                        <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-br from-[#f4faf6] via-[#faf9f5] to-[#f6f5f0] border border-[#06C755]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-black text-[#192039]">
                              找不到合適時段或無法預約？
                            </p>
                            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                              直接用官方 LINE 告訴我們您希望的日期與時間，由專人立即為您協調安排！
                            </p>
                          </div>
                          <a
                            href={defaultConciergeLink.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => handleLineConciergeClick(defaultConciergeLink)}
                            className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white text-xs sm:text-sm font-black shadow-sm transition-colors"
                          >
                            <MessageCircle size={16} className="shrink-0" />
                            LINE 專人協調時段
                          </a>
                        </div>
                      )}
                    </section>
                  )}

                  {/* Step 3: Available Advisors (Appears dynamically ONLY after Date + Slot selected) */}
                  {selectedBlock && (
                    <section className="space-y-3 pt-5 border-t border-stone-200/75 animate-fade-up">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-base font-black text-[#192039] flex items-center gap-2">
                          <span className="w-6 h-6 rounded-full bg-[#192039] text-[#e3b5a1] text-xs font-black flex items-center justify-center shrink-0">
                            3
                          </span>
                          選擇此時段可預約顧問
                        </h2>
                        <span className="text-xs font-bold text-slate-500 tabular-nums">
                          {availableAdvisorsForSlot.length} 位可約
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-2">
                        <button
                          type="button"
                          onClick={() => handleSelectAdvisor('any')}
                          className={`text-left p-3 rounded-2xl border-2 transition-all flex items-center gap-3 ${
                            formData.advisorId === 'any'
                              ? 'border-[#192039] bg-[#192039]/[0.04] shadow-sm'
                              : 'border-stone-200/80 bg-[#faf9f6] hover:border-[#e3b5a1]'
                          }`}
                        >
                          <div className="w-11 h-11 rounded-full bg-[#9aa486]/20 border border-[#9aa486]/45 text-[#4a5738] flex items-center justify-center shrink-0">
                            <Sparkles size={18} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-black text-sm text-[#192039]">不指定顧問</span>
                              {formData.advisorId === 'any' && (
                                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#192039] text-[#e3b5a1]">
                                  已選
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-medium text-slate-500 mt-0.5">
                              由系統自動安排此時段顧問
                            </p>
                          </div>
                        </button>

                        {availableAdvisorsForSlot.map((m) =>
                          renderAdvisorCard(m, formData.advisorId === m.id, () =>
                            handleSelectAdvisor(m.id)
                          )
                        )}
                      </div>
                    </section>
                  )}

                  {/* Step 4: Contact Info & Optional Note (Always fillable, highlighted after Step 3) */}
                  <section
                    className={`space-y-4 pt-5 border-t transition-colors ${
                      step4Ready ? 'border-[#9aa486]/60' : 'border-stone-200/75'
                    }`}
                  >
                    <h2 className="text-base font-black text-[#192039] flex items-center gap-2">
                      <span
                        className={`w-6 h-6 rounded-full text-xs font-black flex items-center justify-center shrink-0 transition-colors ${
                          step4Ready
                            ? 'bg-[#192039] text-[#e3b5a1]'
                            : 'bg-stone-200 text-slate-600'
                        }`}
                      >
                        4
                      </span>
                      聯絡資訊與補充備註
                    </h2>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1.5">
                          姓名 *
                        </label>
                        <input
                          type="text"
                          name="name"
                          value={formData.name}
                          onChange={handleInputChange}
                          placeholder="請輸入真實姓名"
                          className="w-full p-3.5 bg-[#f6f5f0] border border-stone-200/80 rounded-2xl text-base outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1] transition-all"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1.5">
                          聯絡電話 / LINE ID *
                        </label>
                        <input
                          type="text"
                          name="phone"
                          value={formData.phone}
                          onChange={handleInputChange}
                          placeholder="09XX... 或 LINE ID"
                          className="w-full p-3.5 bg-[#f6f5f0] border border-stone-200/80 rounded-2xl text-base outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1] transition-all tabular-nums"
                          required
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={rememberDevice !== false}
                          onChange={(e) => setRememberDevice?.(e.target.checked)}
                          className="w-4 h-4 rounded accent-[#192039]"
                        />
                        <span>記住我的姓名與電話於此裝置（共用手機請取消）</span>
                      </label>
                      {handleClearDeviceMemory &&
                        (hasSavedDeviceInfo || formData.name || formData.phone) && (
                          <button
                            type="button"
                            onClick={handleClearDeviceMemory}
                            className="text-xs font-bold text-rose-600 hover:text-rose-700 underline underline-offset-2 transition-colors"
                          >
                            清除此裝置記憶
                          </button>
                        )}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1.5">
                        其他文字備註（選填）
                      </label>
                      <textarea
                        name="needs"
                        value={formData.needs}
                        onChange={handleInputChange}
                        rows="2"
                        placeholder="例如：右肩舉高會緊、曾有舊傷（若上方有用 AI 小幫手已自動帶入）"
                        className="w-full p-3.5 bg-[#f6f5f0] border border-stone-200/80 rounded-2xl text-sm outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1] transition-all resize-none"
                      />
                    </div>
                  </section>

                  {conflictError && (
                    <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-600 rounded-xl text-sm font-bold flex items-center gap-2">
                      <AlertTriangle size={18} className="shrink-0" /> {conflictError}
                    </div>
                  )}

                  {/* Single-row Booking Summary Strip */}
                  {step3Done && (
                    <div className="px-4 py-2.5 rounded-2xl bg-[#f4f7f0] border border-[#9aa486]/40 text-xs sm:text-sm font-bold text-[#192039] flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
                      <UserCheck size={15} className="text-[#6f7b5b] shrink-0" />
                      <span>{selectedPlan.serviceType}</span>
                      <span className="text-[#9aa486]">·</span>
                      <span>
                        {selectedDateLabel} {selectedBlock.displayRange}
                      </span>
                      <span className="text-[#9aa486]">·</span>
                      <span>
                        {formData.advisorId === 'any'
                          ? '不指定顧問'
                          : selectedAdvisorObj?.name || formData.advisorId}
                      </span>
                      {formData.bodyParts.length > 0 && (
                        <>
                          <span className="text-[#9aa486]">·</span>
                          <span className="text-[#5c674c]">
                            {formData.bodyParts.join('、')}
                          </span>
                        </>
                      )}
                    </div>
                  )}

                  <div className="px-3.5 py-2.5 rounded-xl bg-[#faf9f6] border border-stone-200/80 text-xs text-slate-600 leading-relaxed flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <span>
                      🌿 <strong className="text-[#192039]">遲到與異動須知：</strong>
                      遲到仍於原定時間結束（費用照原時段計）；改期／取消請於{' '}
                      {Number(studioConfig?.selfRescheduleMinHours) || 24} 小時前通知。
                    </span>
                    <button
                      type="button"
                      onClick={handleOpenFullDisclaimer}
                      className="text-[#5c674c] hover:text-[#192039] font-bold underline underline-offset-2 shrink-0"
                    >
                      查看完整須知
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting || !canSubmit}
                    className="w-full bg-gradient-to-b from-[#192039] to-[#0b1628] hover:from-[#232d48] hover:to-[#12182b] text-[#e3b5a1] font-black tracking-wide py-4 rounded-2xl border border-[#e3b5a1]/25 shadow-[0_12px_28px_-8px_rgba(11,22,40,0.48)] text-base sm:text-lg transition-all duration-200 active:scale-[0.99] disabled:opacity-50"
                  >
                    {isSubmitting
                      ? '預約確認中...'
                      : !selectedPlan
                        ? '請先選擇「首次來店 / 舊客時長」'
                        : !selectedBlock
                          ? '請先選擇日期與時段'
                          : !isAdvisorValidForSlot
                            ? '請選擇此時段顧問'
                            : !formData.name?.trim() || !formData.phone?.trim()
                              ? '請填寫姓名與聯絡電話'
                              : '確認預約時段'}
                  </button>
                </form>
              </div>
            </div>
          )}
        </>
      )}

      {appMode === 'tracking' && (
        <div className="bg-white rounded-3xl border border-[#e3b5a1]/35 shadow-[0_12px_36px_-10px_rgba(11,22,40,0.2)] p-5 sm:p-7 relative min-h-[400px] animate-fade-up overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#9aa486] via-[#e3b5a1] to-[#9aa486]" />
          <div className="flex items-center justify-between gap-2 mb-4 border-b border-stone-200/75 pb-3.5 pt-1">
            <h2 className="text-lg sm:text-xl font-black flex items-center gap-2 text-[#0b1628] tracking-tight">
              <Calendar size={20} className="text-[#9aa486] shrink-0" /> 運動恢復護照
            </h2>
            <span className="hidden sm:inline-flex text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#f6f5f0] text-slate-500 border border-[#e3b5a1]/40">
              預約查詢・堂數存摺・課後建議
            </span>
          </div>
          <form onSubmit={handleSearchAppt} className="space-y-3 mb-5">
            <div className="bg-[#f2ede3] border border-stone-300/90 rounded-2xl p-3.5 sm:p-4 space-y-2.5">
              {studioConfig?.requirePassportNameVerify !== false && (
                <div>
                  <label className="block text-[11px] font-black text-[#192039] mb-1">
                    預約姓名（或姓氏）
                  </label>
                  <input
                    type="text"
                    value={clientVerifyName}
                    onChange={(e) => {
                      setClientVerifyName?.(e.target.value);
                      if (hasSearched) setHasSearched?.(false);
                    }}
                    placeholder="請輸入預約時的姓名或姓氏"
                    className="w-full min-w-0 px-4 py-3 bg-white border border-stone-300 rounded-xl text-base outline-none focus:ring-2 focus:ring-[#e3b5a1] focus:border-[#192039] font-bold transition-all"
                  />
                </div>
              )}
              <div>
                <label className="block text-[11px] font-black text-[#192039] mb-1">
                  預約手機／市話／會員編號
                </label>
                <input
                  type="text"
                  value={clientSearchPhone}
                  onChange={(e) => {
                    setClientSearchPhone(e.target.value);
                    if (hasSearched) setHasSearched?.(false);
                  }}
                  placeholder="例：0912345678、市話或 SR-0001"
                  className="w-full min-w-0 px-4 py-3 bg-white border border-stone-300 rounded-xl text-base outline-none focus:ring-2 focus:ring-[#e3b5a1] focus:border-[#192039] font-bold transition-all tabular-nums"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={isSearchingAppt}
                className="w-full bg-gradient-to-b from-[#192039] to-[#12182b] hover:from-[#232d48] hover:to-[#192039] text-[#e3b5a1] py-3 px-6 rounded-xl font-black transition-all duration-200 text-sm sm:text-base shadow-sm active:scale-[0.98] disabled:opacity-60 whitespace-nowrap"
              >
                {isSearchingAppt ? '查詢中...' : '雙核對並開啟護照'}
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <p className="text-[11px] font-bold text-slate-500">
                🔒 個資保護：{studioConfig?.requirePassportNameVerify !== false ? '查詢將核對姓名（或姓氏）並自動遮罩門號' : '畫面將自動遮罩門號保護隱私'}
              </p>
              {handleClearDeviceMemory &&
                (hasSavedDeviceInfo || clientSearchPhone || clientVerifyName) && (
                  <button
                    type="button"
                    onClick={handleClearDeviceMemory}
                    className="text-[11px] font-bold text-rose-600 hover:text-rose-700 underline underline-offset-2 transition-colors"
                  >
                    清除此裝置記憶
                  </button>
                )}
            </div>
          </form>

          {hasSearched && !isSearchingAppt && (
            <ClientPassportSection
              searchPhone={clientSearchPhone}
              verifyName={clientVerifyName}
              clientAppts={clientAppts}
              onClientApptsChange={setClientAppts}
              schedules={schedules}
              appointments={appointments}
              next28Days={next28Days}
              studioConfig={studioConfig}
              customerByNormPhone={customerByNormPhone}
              isBoundOverride={trackingLineBound}
              onRebookNow={handleRebookFromPassport}
              onGoToBooking={() => {
                setAppMode('booking');
                if (typeof window !== 'undefined' && window.scrollTo) {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
