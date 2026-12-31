import { useState, useMemo } from 'react';
import {
  CalendarPlus,
  Clock,
  Copy,
  Check,
  MessageCircle,
  Link2,
  Search,
  UserPlus,
  AlertTriangle,
  Phone,
  Sparkles,
  UserCheck,
  X
} from 'lucide-react';
import {
  getLocalDateStr,
  getDayLabel,
  copyToClipboard,
  sortTimeSlots,
  canonicalContactId,
  isMobilePhone,
  isLandlinePhone,
  isMemberCodeId,
  formatClientContactDisplay,
  getContactTypeMeta,
  generateNextMemberCode,
  buildPrimaryAdvisorByPhone
} from '../utils/shared';
import { showToast } from '../utils/uiFeedback';
import {
  BOOKING_PLANS,
  REBOOK_PLAN_LIST,
  getBookingPlanByKey,
  getRequiredSlotsForBooking,
  formatBookingTimeRange,
  getAppointmentDurationMinutes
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

const formatPhoneParts = (raw) => {
  const full = formatClientContactDisplay(raw);
  const clean = canonicalContactId(raw);
  if (/^09\d{8}$/.test(clean)) {
    return {
      full,
      prefix: `${clean.slice(0, 4)}-${clean.slice(4, 6)}`,
      last4: clean.slice(6)
    };
  }
  if (/^SR(\d{4,})$/.test(clean)) {
    return {
      full,
      prefix: 'SR-',
      last4: clean.slice(2)
    };
  }
  if (full.length > 4) {
    return {
      full,
      prefix: full.slice(0, -4),
      last4: full.slice(-4)
    };
  }
  return { full, prefix: '', last4: full };
};

const extractBirthYear = (birthday) => {
  const m = String(birthday || '').match(/(\d{4})/);
  return m ? m[1] : '';
};

const getReturningPlanForDuration = (preferredDuration) => {
  if (preferredDuration === 30) return BOOKING_PLANS.RETURN_30;
  if (preferredDuration === 90) return BOOKING_PLANS.RETURN_90;
  return BOOKING_PLANS.RETURN_60;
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
  customers = [],
  customerByNormPhone = {},
  appointments = [],
  isRebooking,
  onSubmit,
  rebookSuccessInfo = null,
  onClearSuccess
}) {
  const [copiedType, setCopiedType] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [forcedNewClient, setForcedNewClient] = useState(false);
  const [planTouchedByUser, setPlanTouchedByUser] = useState(false);

  const primaryAdvisorByPhone = useMemo(
    () => buildPrimaryAdvisorByPhone(customers, appointments, teamMembers),
    [customers, appointments, teamMembers]
  );

  const directoryData = useMemo(() => {
    const map = new Map();
    customers.forEach((c) => {
      const norm = canonicalContactId(c.phone || c.id || '');
      if (!norm) return;
      const holderNorm = canonicalContactId(c.sharedPackageHolderPhone || '');
      const holderCust = holderNorm ? customerByNormPhone[holderNorm] : null;
      const primaryAdv = primaryAdvisorByPhone[norm] || null;
      map.set(norm, {
        norm,
        name: String(c.name || '').trim() || '未命名客戶',
        phone: c.phone || c.id || norm,
        noPhone: Boolean(c.noPhone || isMemberCodeId(norm)),
        guardianName: String(c.guardianName || '').trim(),
        guardianPhone: canonicalContactId(c.guardianPhone || ''),
        birthday: String(c.birthday || '').trim(),
        remainingSessions: Number(c.remainingSessions || 0),
        sharedHolderName: holderCust?.name || c.sharedPackageHolderName || '',
        lineBound: Boolean(c.lineUserId),
        birthYear: extractBirthYear(c.birthday),
        primaryAdvisorId: primaryAdv?.id || '',
        primaryAdvisorName: primaryAdv?.name || '',
        visitCount: 0,
        lastDate: String(c.lastVisitDate || ''),
        lastAdvisorId: '',
        lastAdvisorName: '',
        lastDurationMinutes: 0
      });
    });

    appointments.forEach((a) => {
      if (!a || a.status === '已取消') return;
      const norm = canonicalContactId(a.phone || '');
      if (!norm) return;
      const apptDate = String(a.date || '');
      const apptDur = getAppointmentDurationMinutes(a) || 0;
      const primaryAdv = primaryAdvisorByPhone[norm] || null;
      const existing = map.get(norm);
      if (!existing) {
        map.set(norm, {
          norm,
          name: String(a.name || '').trim() || '預約客戶',
          phone: a.phone || norm,
          noPhone: Boolean(a.noPhone || isMemberCodeId(norm)),
          guardianName: String(a.guardianName || '').trim(),
          guardianPhone: canonicalContactId(a.guardianPhone || ''),
          birthday: String(a.birthday || '').trim(),
          remainingSessions: 0,
          sharedHolderName: '',
          lineBound: false,
          birthYear: extractBirthYear(a.birthday),
          primaryAdvisorId: primaryAdv?.id || a.advisorId || '',
          primaryAdvisorName: primaryAdv?.name || a.advisorName || '',
          visitCount: 1,
          lastDate: apptDate,
          lastAdvisorId: a.advisorId || '',
          lastAdvisorName: a.advisorName || '',
          lastDurationMinutes: apptDur
        });
      } else {
        existing.visitCount += 1;
        if (!existing.guardianName && a.guardianName) existing.guardianName = String(a.guardianName).trim();
        if (!existing.guardianPhone && a.guardianPhone) existing.guardianPhone = canonicalContactId(a.guardianPhone);
        if (!existing.birthday && a.birthday) {
          existing.birthday = String(a.birthday).trim();
          existing.birthYear = extractBirthYear(a.birthday);
        }
        if (apptDate && apptDate >= (existing.lastDate || '')) {
          existing.lastDate = apptDate;
          if (a.advisorId) existing.lastAdvisorId = a.advisorId;
          if (a.advisorName) existing.lastAdvisorName = a.advisorName;
          if (apptDur > 0) existing.lastDurationMinutes = apptDur;
        }
      }
    });

    const list = Array.from(map.values()).sort((a, b) =>
      String(b.lastDate || '').localeCompare(String(a.lastDate || ''))
    );

    const nameCounts = new Map();
    list.forEach((item) => {
      const key = item.name.trim().toLowerCase();
      if (!key) return;
      nameCounts.set(key, (nameCounts.get(key) || 0) + 1);
    });

    return { list, byNorm: map, nameCounts };
  }, [customers, customerByNormPhone, appointments, primaryAdvisorByPhone]);

  const liveMatches = useMemo(() => {
    const qRaw = String(searchInput || '').trim();
    if (!qRaw) return [];
    const qLower = qRaw.toLowerCase();
    const qCanon = canonicalContactId(qRaw).toLowerCase();
    const qDigits = qRaw.replace(/\D/g, '');

    const filtered = directoryData.list.filter((item) => {
      const nameHit = item.name.toLowerCase().includes(qLower);
      const idHit = item.norm.toLowerCase().includes(qCanon);
      const digitHit = qDigits.length > 0 && item.norm.includes(qDigits);
      const guardianNameHit = item.guardianName && item.guardianName.toLowerCase().includes(qLower);
      const guardianPhoneHit =
        qDigits.length > 0 && item.guardianPhone && item.guardianPhone.includes(qDigits);
      const advisorHit = item.primaryAdvisorName && item.primaryAdvisorName.toLowerCase().includes(qLower);
      return nameHit || idHit || digitHit || guardianNameHit || guardianPhoneHit || advisorHit;
    });

    return filtered
      .sort((a, b) => {
        const aExact = a.norm.toLowerCase() === qCanon || a.name.toLowerCase() === qLower ? 0 : 1;
        const bExact = b.norm.toLowerCase() === qCanon || b.name.toLowerCase() === qLower ? 0 : 1;
        if (aExact !== bExact) return aExact - bExact;
        const aStarts =
          a.name.toLowerCase().startsWith(qLower) || (qDigits && a.norm.endsWith(qDigits)) ? 0 : 1;
        const bStarts =
          b.name.toLowerCase().startsWith(qLower) || (qDigits && b.norm.endsWith(qDigits)) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return String(b.lastDate || '').localeCompare(String(a.lastDate || ''));
      })
      .slice(0, 12);
  }, [directoryData, searchInput]);

  const nameMatchesForHint = useMemo(() => {
    const rawName = String(rebookCustomer?.name || '').trim();
    if (!rawName || rawName === '現場客') return [];
    const lower = rawName.toLowerCase();
    return directoryData.list.filter((item) => item.name.toLowerCase().includes(lower));
  }, [directoryData, rebookCustomer?.name]);

  const hasDuplicateNamesInMatches = useMemo(() => {
    const seen = new Set();
    for (let i = 0; i < liveMatches.length; i += 1) {
      const key = liveMatches[i].name.trim().toLowerCase();
      if (!key) continue;
      if ((directoryData.nameCounts.get(key) || 0) > 1 || seen.has(key)) return true;
      seen.add(key);
    }
    return false;
  }, [liveMatches, directoryData.nameCounts]);

  if (!isOpen) return null;

  const bookableAdvisors = (teamMembers || []).filter((m) => m.role !== 'staff');
  const trimmedName = String(rebookCustomer?.name || '').trim();
  const isPlaceholderName = trimmedName === '現場客';
  const canonInputPhone = canonicalContactId(rebookCustomer?.phone || '');
  const isNoPhoneMode = Boolean(rebookCustomer?.noPhone || isMemberCodeId(canonInputPhone));
  const isFullMobileInput = isMobilePhone(canonInputPhone);
  const isLandlineInput = isLandlinePhone(canonInputPhone);
  const isKnownIdFormat = isFullMobileInput || isLandlineInput || isMemberCodeId(canonInputPhone);
  const exactPhoneClient = isKnownIdFormat ? directoryData.byNorm.get(canonInputPhone) || null : null;
  const isNamePhoneMismatch = Boolean(
    exactPhoneClient &&
      trimmedName &&
      !isPlaceholderName &&
      trimmedName.toLowerCase() !== exactPhoneClient.name.toLowerCase()
  );

  const isAutoNewClient =
    !exactPhoneClient &&
    (forcedNewClient ||
      isNoPhoneMode ||
      isFullMobileInput ||
      isLandlineInput ||
      (Boolean(trimmedName) &&
        !isPlaceholderName &&
        !canonInputPhone &&
        nameMatchesForHint.length === 0));

  const showDropdown = searchOpen && searchInput.trim().length > 0;

  const handleCopyText = async (text, type, toastMsg) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedType(type);
      showToast(toastMsg, 'success');
      setTimeout(() => setCopiedType(''), 2500);
    }
  };

  const applyAutoPlan = (targetMode, preferredDuration = 0, forceOverride = false) => {
    if (!forceOverride && planTouchedByUser) return;
    const targetPlan =
      targetMode === 'returning'
        ? getReturningPlanForDuration(preferredDuration)
        : BOOKING_PLANS.FIRST_40;

    setRebookFormData((prev) => {
      if (
        prev.planKey === targetPlan.key &&
        prev.isFirstTime === targetPlan.isFirstTime &&
        Number(prev.durationMinutes) === targetPlan.durationMinutes
      ) {
        return prev;
      }
      const prevSlots = sortTimeSlots(prev.timeSlots);
      let nextSlots = [];
      if (prevSlots.length > 0) {
        const autoRun = getContiguousRunFrom(
          prevSlots[0],
          rebookAvailableSlots,
          targetPlan.requiredSlots
        );
        nextSlots = autoRun || [];
      }
      return {
        ...prev,
        planKey: targetPlan.key,
        isFirstTime: targetPlan.isFirstTime,
        durationMinutes: targetPlan.durationMinutes,
        service: targetPlan.serviceType,
        timeSlots: nextSlots
      };
    });
  };

  const handlePickExistingCustomer = (item) => {
    setRebookCustomer({
      name: item.name,
      phone: item.norm,
      noPhone: Boolean(item.noPhone || isMemberCodeId(item.norm)),
      guardianName: item.guardianName || '',
      guardianPhone: item.guardianPhone || '',
      birthday: item.birthday || ''
    });
    setSearchInput('');
    setSearchOpen(false);
    setForcedNewClient(false);
    applyAutoPlan('returning', item.lastDurationMinutes);
    const preferredAdvisor = item.primaryAdvisorId || item.lastAdvisorId;
    if (
      !rebookFormData.consultant &&
      preferredAdvisor &&
      bookableAdvisors.some((m) => m.id === preferredAdvisor)
    ) {
      setRebookFormData((prev) => ({ ...prev, consultant: preferredAdvisor }));
    }
  };

  const handleToggleNoPhone = () => {
    if (isNoPhoneMode) {
      setRebookCustomer((prev) => ({
        ...prev,
        phone: isMemberCodeId(prev.phone) ? '' : prev.phone,
        noPhone: false
      }));
      return;
    }
    const nextCode = generateNextMemberCode(directoryData.list.map((i) => i.norm));
    setRebookCustomer((prev) => ({
      ...prev,
      phone: nextCode,
      noPhone: true
    }));
    setSearchOpen(false);
    setSearchInput('');
    setForcedNewClient(true);
    applyAutoPlan('new');
    showToast(`已自動配發長輩專屬會員號：${formatClientContactDisplay(nextCode)}`, 'info');
  };

  const handleNameChange = (val) => {
    setRebookCustomer((prev) => ({ ...prev, name: val }));
    setForcedNewClient(false);

    const nextTrim = val.trim();
    if (!nextTrim || nextTrim === '現場客') return;
    if (exactPhoneClient) return;

    const lower = nextTrim.toLowerCase();
    const anyHit = directoryData.list.some((item) => item.name.toLowerCase().includes(lower));
    if (!anyHit && !isKnownIdFormat) {
      applyAutoPlan('new');
    }
  };

  const handlePhoneChange = (val) => {
    const canon = canonicalContactId(val);
    setRebookCustomer((prev) => ({
      ...prev,
      phone: val,
      noPhone: isMemberCodeId(canon)
    }));
    setForcedNewClient(false);

    if (isMobilePhone(canon) || isLandlinePhone(canon) || isMemberCodeId(canon)) {
      const matched = directoryData.byNorm.get(canon);
      if (matched) {
        applyAutoPlan('returning', matched.lastDurationMinutes);
      } else {
        applyAutoPlan('new');
      }
    }
  };

  const handleChooseNewWithSameName = () => {
    const qRaw = searchInput.trim();
    const qCanon = canonicalContactId(qRaw);
    setForcedNewClient(true);
    setSearchOpen(false);
    setSearchInput('');
    setPlanTouchedByUser(false);
    setRebookCustomer((prev) => ({
      ...prev,
      name: qRaw && !isKnownIdFormat && !/^\d+$/.test(qCanon) ? qRaw : prev.name,
      phone: exactPhoneClient ? '' : isMobilePhone(qCanon) || isLandlinePhone(qCanon) ? qCanon : prev.phone,
      noPhone: false
    }));
    applyAutoPlan('new', 0, true);
    showToast('已標記為新客（首次評估），請確認姓名並輸入聯絡電話或點擊「長輩無手機」', 'info');
  };

  const handleClearCustomerFields = () => {
    setRebookCustomer({
      name: '',
      phone: '',
      noPhone: false,
      guardianName: '',
      guardianPhone: '',
      birthday: ''
    });
    setSearchInput('');
    setSearchOpen(false);
    setForcedNewClient(false);
    setPlanTouchedByUser(false);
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
      `📋 預約項目：${rebookSuccessInfo.service}`
    ];
    if (isMemberCodeId(rebookSuccessInfo.phone)) {
      messageLines.push(`🪪 會員編號：${formatClientContactDisplay(rebookSuccessInfo.phone)}`);
    }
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
        className="fixed inset-0 bg-[#070d18]/80 backdrop-blur-sm flex justify-center items-end sm:items-center z-[240] p-0 sm:p-4"
        onClick={onClose}
      >
        <div
          className="bg-[#e6e0d4] text-[#192039] rounded-t-[28px] sm:rounded-3xl w-full sm:max-w-md shadow-[0_-20px_50px_rgba(0,0,0,0.6)] sm:shadow-2xl border-t sm:border border-[#e3b5a1]/35 relative max-h-[92dvh] flex flex-col overflow-hidden animate-sheet-up sm:animate-fade-up"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="brand-card-surface text-white px-5 sm:px-6 pt-3 pb-4 border-b border-[#e3b5a1]/25 shrink-0">
            <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-black flex items-center gap-2 tracking-tight">
                <Check size={18} className="text-emerald-400" /> 代客預約成功
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/85 hover:text-[#e3b5a1] flex items-center justify-center transition-colors"
                aria-label="關閉"
              >
                ✕
              </button>
            </div>
            <div className="brand-hairline w-full mt-3 opacity-80" />
          </div>

          <div className="p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 overflow-y-auto custom-scrollbar space-y-4">
            <div className="bg-emerald-50 border border-emerald-300/90 rounded-2xl p-3.5 space-y-1.5 shadow-sm">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-sm font-black text-emerald-900">
                  ✅ 已寫入戰情室與日曆提醒
                </p>
                {isFirst && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#faf2ed] border border-[#e3b5a1] text-[#8e5b46] text-[11px] font-black">
                    <Sparkles size={11} /> 已自動標記新客
                  </span>
                )}
              </div>
              <p className="text-xs font-bold text-emerald-800 tabular-nums">
                {rebookSuccessInfo.name}・{dateLabel} {rebookSuccessInfo.exactDisplayTime}（{rebookSuccessInfo.advisorName}）
              </p>
              {isMemberCodeId(rebookSuccessInfo.phone) && (
                <p className="text-[11px] font-black text-[#192039] tabular-nums">
                  🪪 長輩專屬會員號：{formatClientContactDisplay(rebookSuccessInfo.phone)}（可抄於實體名片方便下次查詢）
                </p>
              )}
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
              <pre className="whitespace-pre-wrap font-sans text-xs bg-white border border-stone-300/90 rounded-xl p-3.5 text-slate-700 leading-relaxed max-h-56 overflow-y-auto custom-scrollbar shadow-sm">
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
                    '已複製 LINE 確認訊息，直接貼回 LINE 傳給客戶或家屬即可！'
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
                  className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-[#faf9f6] border border-stone-300/90 text-[#192039] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors shadow-sm"
                >
                  {copiedType === 'link' ? <Check size={14} className="text-emerald-600" /> : <Link2 size={14} className="text-[#9aa486]" />}
                  {copiedType === 'link' ? '已複製專屬行前評估連結' : '僅複製專屬行前評估連結'}
                </button>
              )}
            </div>

            <div className="pt-3 border-t border-stone-300/80 flex justify-between items-center gap-3">
              {onClearSuccess ? (
                <button
                  type="button"
                  onClick={() => {
                    setCopiedType('');
                    setSearchInput('');
                    setSearchOpen(false);
                    setForcedNewClient(false);
                    setPlanTouchedByUser(false);
                    onClearSuccess();
                  }}
                  className="px-4 py-2.5 bg-white border border-stone-300/90 text-slate-700 rounded-xl hover:bg-stone-100 transition-colors text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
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
    setPlanTouchedByUser(true);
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
      className="fixed inset-0 bg-[#070d18]/80 backdrop-blur-sm flex justify-center items-end sm:items-center z-[240] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#e6e0d4] text-[#192039] rounded-t-[28px] sm:rounded-3xl w-full sm:max-w-lg shadow-[0_-20px_50px_rgba(0,0,0,0.6)] sm:shadow-2xl border-t sm:border border-[#e3b5a1]/35 relative max-h-[92dvh] flex flex-col overflow-hidden animate-sheet-up sm:animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="brand-card-surface text-white px-5 sm:px-6 pt-3 pb-4 border-b border-[#e3b5a1]/25 shrink-0">
          <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-black flex items-center gap-2 tracking-tight">
              <CalendarPlus size={18} className="text-[#e3b5a1]" /> 內部代客預約
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/85 hover:text-[#e3b5a1] flex items-center justify-center transition-colors"
              aria-label="關閉"
            >
              ✕
            </button>
          </div>
          <div className="brand-hairline w-full mt-3 opacity-80" />
        </div>

        <div className="p-4 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 overflow-y-auto custom-scrollbar space-y-4">
          {/* 單一整合搜尋 + 姓名／手機雙核對卡片（上姓名・下手機／市話／長輩會員號） */}
          <div className="bg-white p-3.5 rounded-2xl border border-stone-300/90 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-black text-[#192039]">
                <Search size={13} className="text-[#8e5b46]" />
                搜尋舊客或直接填寫新客
              </span>
              {(rebookCustomer.name || rebookCustomer.phone || searchInput) && (
                <button
                  type="button"
                  onClick={handleClearCustomerFields}
                  className="inline-flex items-center gap-0.5 text-[11px] font-bold text-slate-500 hover:text-rose-600 px-2 py-0.5 rounded-lg hover:bg-rose-50 transition-colors"
                >
                  <X size={12} /> 清除
                </button>
              )}
            </div>

            {/* 單一整合搜尋欄 */}
            <div className="relative">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8e5b46] pointer-events-none"
              />
              <input
                type="text"
                value={searchInput}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="輸入姓名、手機、市話或會員編號（例：林、0912、SR-0001）"
                className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-[#faf4ee] focus:bg-white text-[#192039] text-sm font-bold outline-none focus:ring-2 focus:ring-[#e3b5a1] border border-[#e3b5a1]/70 placeholder:text-slate-400 placeholder:font-medium transition-colors"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-[#192039]"
                  aria-label="清除搜尋文字"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* 即時搜尋下拉結果（名字大一點、電話小一點、旁邊小小標註主顧問歸屬） */}
            {showDropdown && (
              <div className="border border-stone-300 rounded-2xl overflow-hidden bg-[#f6f5f0] shadow-md">
                {hasDuplicateNamesInMatches && (
                  <div className="px-3 py-2 bg-amber-50 border-b border-amber-300/80 flex items-center gap-1.5 text-[11px] font-bold text-amber-900">
                    <AlertTriangle size={13} className="text-amber-700 shrink-0" />
                    <span>發現同名客戶，請核對手機末 4 碼、主顧問或上次來訪日</span>
                  </div>
                )}

                {liveMatches.length === 0 ? (
                  <div className="px-3 py-4 text-center text-xs font-bold text-slate-500 bg-white">
                    資料庫找不到符合「{searchInput.trim()}」的舊客
                  </div>
                ) : (
                  <div className="max-h-60 overflow-y-auto divide-y divide-stone-200 custom-scrollbar">
                    {liveMatches.map((item) => {
                      const phoneParts = formatPhoneParts(item.phone);
                      const typeMeta = getContactTypeMeta(item.norm);
                      const isDupName =
                        (directoryData.nameCounts.get(item.name.trim().toLowerCase()) || 0) > 1;
                      return (
                        <button
                          key={item.norm}
                          type="button"
                          onClick={() => handlePickExistingCustomer(item)}
                          className="w-full text-left px-3.5 py-2.5 bg-white hover:bg-[#faf2ed] transition-colors flex items-center justify-between gap-2.5"
                        >
                          <div className="min-w-0 space-y-0.5">
                            {/* 第一行：名字較大 + 輔助狀態標籤 */}
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[15px] font-black text-[#192039] leading-tight truncate">
                                {item.name}
                              </span>
                              {isDupName && (
                                <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                                  同名
                                </span>
                              )}
                              {typeMeta.badge && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#f2ede3] text-[#192039] border border-stone-300">
                                  {typeMeta.badge}
                                </span>
                              )}
                              {item.remainingSessions > 0 ? (
                                <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300/80 tabular-nums">
                                  剩 {item.remainingSessions} 堂
                                </span>
                              ) : item.sharedHolderName ? (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#f3f5ee] text-[#3f4c30] border border-[#9aa486]/50">
                                  共用：{item.sharedHolderName}
                                </span>
                              ) : null}
                              {item.lineBound && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-50 text-[#057a35] border border-[#06C755]/30">
                                  LINE
                                </span>
                              )}
                            </div>

                            {/* 第二行：手機號碼小一點 + 緊鄰主顧問歸屬小字註記 */}
                            <div className="flex items-center flex-wrap gap-1.5">
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 tabular-nums">
                                <Phone size={10} className="text-slate-400 shrink-0" />
                                {phoneParts.prefix}
                                <strong className="text-[#192039] font-black bg-[#f2ede3] px-1 rounded">
                                  {phoneParts.last4}
                                </strong>
                              </span>
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#f2ede3] text-[#7c5340] border border-stone-300/80 shrink-0">
                                主顧問：{item.primaryAdvisorName || '未指派'}
                              </span>
                            </div>

                            {(item.visitCount > 0 || item.lastDate || item.birthYear || item.guardianPhone) && (
                              <div className="flex items-center flex-wrap gap-x-2 text-[10px] font-semibold text-slate-500 tabular-nums">
                                {item.visitCount > 0 && <span>來訪 {item.visitCount} 次</span>}
                                {item.lastDate && <span>上次 {item.lastDate}</span>}
                                {item.birthYear && <span>{item.birthYear} 年生</span>}
                                {item.guardianPhone && (
                                  <span>家屬 {formatClientContactDisplay(item.guardianPhone)}</span>
                                )}
                              </div>
                            )}
                          </div>
                          <span className="px-2.5 py-1.5 rounded-xl bg-[#192039] text-[#e3b5a1] text-[11px] font-black shrink-0">
                            帶入
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleChooseNewWithSameName}
                  className="w-full px-3 py-2.5 bg-[#faf2ed] hover:bg-[#f3e4da] border-t border-[#e3b5a1]/70 text-xs font-black text-[#8e5b46] flex items-center justify-center gap-1.5 transition-colors"
                >
                  <UserPlus size={14} />
                  <span>
                    非以上舊客，以新客「{searchInput.trim()}」建立（自動標記首次評估）
                  </span>
                </button>
              </div>
            )}

            {/* 上下堆疊雙核對欄位（上：姓名 → 下：手機／市話／會員編號） */}
            <div className="space-y-2.5 pt-1 border-t border-stone-200/80">
              <div>
                <label className="block text-[11px] font-bold mb-1 text-slate-600">
                  客人姓名 <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#f2ede3] focus:bg-white text-[#192039] text-sm font-bold outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039] border border-stone-300/90 transition-colors"
                  value={rebookCustomer.name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="請輸入客人真實姓名或稱呼"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
                  <label className="block text-[11px] font-bold text-slate-600">
                    聯絡電話／市話／長輩會員編號
                  </label>
                  <button
                    type="button"
                    onClick={handleToggleNoPhone}
                    className={`text-[11px] font-black px-2 py-0.5 rounded-lg border transition-colors ${
                      isNoPhoneMode
                        ? 'bg-[#192039] text-[#e3b5a1] border-[#192039]'
                        : 'bg-[#f2ede3] hover:bg-[#e8e0d2] text-[#7c5340] border-[#d8c8b6]'
                    }`}
                  >
                    {isNoPhoneMode ? '✓ 已配發長輩會員號（改回手機）' : '👴 長輩無手機（自動配號）'}
                  </button>
                </div>
                <input
                  type="text"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#f2ede3] focus:bg-white text-[#192039] text-sm font-bold outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039] border border-stone-300/90 tabular-nums transition-colors"
                  value={rebookCustomer.phone}
                  onChange={(e) => handlePhoneChange(e.target.value)}
                  placeholder="09xxxxxxxx、市話（02...）或 SR-0001"
                />
                {isLandlineInput && (
                  <p className="text-[11px] font-bold text-slate-600 mt-1">
                    📞 市話號碼：預約提醒將改以電話／現場口頭確認。
                  </p>
                )}
              </div>

              {/* 長輩無手機模式：可選填家屬聯絡資訊與生日雙核對 */}
              {isNoPhoneMode && (
                <div className="bg-[#faf6ef] border border-[#e3b5a1]/80 rounded-xl p-3 space-y-2">
                  <p className="text-[11px] font-black text-[#7c5340]">
                    🪪 無手機長輩專屬欄位（選填，供家屬聯繫與同名核對）
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={rebookCustomer.guardianName || ''}
                      onChange={(e) =>
                        setRebookCustomer((prev) => ({ ...prev, guardianName: e.target.value }))
                      }
                      placeholder="家屬姓名（例：兒子林先生）"
                      className="w-full px-3 py-2 rounded-lg bg-white text-[#192039] text-xs font-bold border border-stone-300 focus:border-[#192039] outline-none"
                    />
                    <input
                      type="tel"
                      value={rebookCustomer.guardianPhone || ''}
                      onChange={(e) =>
                        setRebookCustomer((prev) => ({ ...prev, guardianPhone: e.target.value }))
                      }
                      placeholder="家屬手機（例：0912...）"
                      className="w-full px-3 py-2 rounded-lg bg-white text-[#192039] text-xs font-bold border border-stone-300 focus:border-[#192039] outline-none tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                      出生年月日（選填，若遇同名長輩可協助雙核對）
                    </label>
                    <input
                      type="date"
                      value={rebookCustomer.birthday || ''}
                      onChange={(e) =>
                        setRebookCustomer((prev) => ({ ...prev, birthday: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-white text-[#192039] text-xs font-bold border border-stone-300 focus:border-[#192039] outline-none tabular-nums"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* 即時雙核對狀態條 */}
            {isNamePhoneMismatch ? (
              <div className="bg-rose-50 border border-rose-300 rounded-xl px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-black text-rose-800 flex items-center gap-1">
                    <AlertTriangle size={14} className="shrink-0" />
                    姓名與此號碼原登記客檔不符！
                  </p>
                  <p className="text-[11px] font-semibold text-rose-700 mt-0.5">
                    此號碼屬於「{exactPhoneClient.name}」（主顧問：{exactPhoneClient.primaryAdvisorName || '未指派'}），請確認是否輸入錯誤。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handlePickExistingCustomer(exactPhoneClient)}
                  className="px-2.5 py-1 rounded-lg bg-[#192039] text-[#e3b5a1] text-[11px] font-black shrink-0"
                >
                  帶回「{exactPhoneClient.name}」
                </button>
              </div>
            ) : exactPhoneClient ? (
              <div className="bg-[#f3f5ee] border border-[#9aa486]/65 rounded-xl px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-black text-[#3f4c30] flex-wrap">
                    <UserCheck size={14} className="text-[#5e6e48] shrink-0" />
                    <span className="truncate">
                      已核對為舊客：{exactPhoneClient.name}
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white text-[#7c5340] border border-stone-300/80">
                      主顧問：{exactPhoneClient.primaryAdvisorName || '未指派'}
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold text-[#4a5738] tabular-nums mt-0.5">
                    {exactPhoneClient.visitCount > 0 ? `來訪 ${exactPhoneClient.visitCount} 次 · ` : ''}
                    剩 {exactPhoneClient.remainingSessions} 堂
                    {exactPhoneClient.lastDate ? ` · 上次 ${exactPhoneClient.lastDate}` : ''}
                  </p>
                </div>
                {trimmedName !== exactPhoneClient.name && (
                  <button
                    type="button"
                    onClick={() => handlePickExistingCustomer(exactPhoneClient)}
                    className="px-2.5 py-1 rounded-lg bg-[#192039] text-[#e3b5a1] text-[11px] font-black shrink-0"
                  >
                    帶入姓名
                  </button>
                )}
              </div>
            ) : isAutoNewClient ? (
              <div className="bg-[#faf2ed] border border-[#e3b5a1] rounded-xl px-3 py-2.5 flex items-start gap-2">
                <Sparkles size={15} className="text-[#8e5b46] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-black text-[#8e5b46]">
                    ✨ 新客戶・已自動標記為「首次評估」
                  </p>
                  <p className="text-[11px] font-semibold text-[#7c5340] mt-0.5">
                    {isNoPhoneMode
                      ? '已自動配發會員編號並同步建立客檔（不影響LINE推播）。'
                      : '送出預約時將自動寫入新客標記，並產生預填基本資料的行前評估連結。'}
                  </p>
                </div>
              </div>
            ) : !showDropdown && !isPlaceholderName && trimmedName && !canonInputPhone && nameMatchesForHint.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setSearchInput(trimmedName);
                  setSearchOpen(true);
                }}
                className="w-full text-left bg-amber-50 hover:bg-amber-100 border border-amber-300/90 rounded-xl px-3 py-2 text-[11px] font-bold text-amber-900 flex items-center gap-1.5 transition-colors"
              >
                <AlertTriangle size={13} className="text-amber-700 shrink-0" />
                <span>
                  資料庫有 {nameMatchesForHint.length} 位符合「{trimmedName}」的舊客，點此核對手機與主顧問；若為新客請輸入電話或配號
                </span>
              </button>
            ) : null}
          </div>

          {/* Plan Selection (synced with 30/40/60/70/90 booking plans) */}
          <div className="space-y-2.5 bg-white p-3.5 rounded-2xl border border-stone-300/90 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-bold text-[#192039]">
                選擇方案與時長 *
              </label>
              <span className="text-[11px] font-black text-[#5c674c] bg-[#f4f7f0] border border-[#9aa486]/45 px-2 py-0.5 rounded-full tabular-nums inline-flex items-center gap-1">
                <Clock size={11} /> 佔 {requiredSlots} 節
              </span>
            </div>

            <div>
              <span className="block text-[10px] font-bold text-slate-500 mb-1.5">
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
                          : 'bg-[#f2ede3] text-[#192039] border-stone-300/80 hover:border-[#9aa486]'
                      }`}
                    >
                      <div className="text-xs font-black leading-tight">{shortText}</div>
                      <div
                        className={`text-[10px] font-bold mt-0.5 ${
                          active ? 'text-white/75' : 'text-slate-500'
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
              <span className="block text-[10px] font-bold text-slate-500 mb-1.5">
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
                          : 'bg-[#f2ede3] text-[#192039] border-stone-300/80 hover:border-[#e3b5a1]'
                      }`}
                    >
                      <div className="text-xs font-black leading-tight">{shortText}</div>
                      <div
                        className={`text-[10px] font-bold mt-0.5 ${
                          active ? 'text-white/75' : 'text-slate-500'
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
                className="w-full p-2.5 rounded-xl bg-white text-[#192039] text-sm font-semibold outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039] border border-stone-300/90 shadow-sm"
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
                className="w-full p-2.5 rounded-xl bg-white text-[#192039] text-sm font-semibold outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039] border border-stone-300/90 shadow-sm tabular-nums"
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
              <div className="text-[13px] text-slate-500 bg-white p-3.5 rounded-xl text-center border border-dashed border-stone-300">
                請先確認上方「顧問」與「日期」
              </div>
            ) : rebookAvailableSlots.length === 0 ? (
              <div className="text-[13px] text-rose-600 bg-rose-50 p-3.5 rounded-xl text-center border border-rose-300 font-semibold">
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
                          : 'bg-white text-slate-700 border-stone-300/90 hover:border-[#e3b5a1] hover:bg-[#faf2ed]'
                      }`}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
            )}
            {selectedSlots.length > 0 && selectedSlots.length !== requiredSlots && (
              <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-300/90 rounded-lg px-2.5 py-1.5 mt-2">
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
              className="w-full p-2.5 rounded-xl bg-white text-[#192039] text-xs sm:text-sm font-medium outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039] border border-stone-300/90 shadow-sm"
              value={rebookFormData.needs || ''}
              onChange={(e) =>
                setRebookFormData({ ...rebookFormData, needs: e.target.value })
              }
              placeholder="選填，例如：LINE 詢問右肩緊繃（新客可留白由行前表填寫）"
            />
          </div>

          <div className="pt-4 border-t border-stone-300/80 flex justify-end gap-3">
            <button
              type="button"
              className="px-4 py-2.5 bg-white border border-stone-300/90 text-slate-700 rounded-xl hover:bg-stone-100 transition-colors text-sm font-bold shadow-sm"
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
