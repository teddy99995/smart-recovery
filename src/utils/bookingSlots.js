import {
  formatTimeSlots,
  getDayLabel,
  BODY_PARTS,
  SUITE_URLS,
  normalizeContact,
  sortTimeSlots,
  parseBusinessClockMinutes,
  getBusinessSlotDateTime
} from './shared';

export const BOOKING_PLANS = {
  FIRST_40: {
    key: 'first_40',
    isFirstTime: 'yes',
    hasExtra30: false,
    durationMinutes: 40,
    requiredSlots: 2,
    shortLabel: '首次評估＋調理 40 分鐘',
    serviceType: '首次評估＋調理 (40分鐘)'
  },
  FIRST_70: {
    key: 'first_70',
    isFirstTime: 'yes',
    hasExtra30: true,
    durationMinutes: 70,
    requiredSlots: 3,
    shortLabel: '首次評估＋調理 70 分鐘 (含加時30分)',
    serviceType: '首次評估＋調理 (40分鐘＋加時30分鐘)'
  },
  RETURN_30: {
    key: 'return_30',
    isFirstTime: 'no',
    hasExtra30: false,
    durationMinutes: 30,
    requiredSlots: 1,
    shortLabel: '舊客調理 30 分鐘',
    serviceType: '運動恢復調理 (30分鐘)'
  },
  RETURN_60: {
    key: 'return_60',
    isFirstTime: 'no',
    hasExtra30: false,
    durationMinutes: 60,
    requiredSlots: 2,
    shortLabel: '舊客調理 60 分鐘',
    serviceType: '運動恢復調理 (60分鐘)'
  },
  RETURN_90: {
    key: 'return_90',
    isFirstTime: 'no',
    hasExtra30: true,
    durationMinutes: 90,
    requiredSlots: 3,
    shortLabel: '舊客調理 90 分鐘 (60分＋加時30分)',
    serviceType: '運動恢復調理 (60分鐘＋加時30分鐘)'
  }
};

// Backward-compatible alias
BOOKING_PLANS.FIRST_TIME = BOOKING_PLANS.FIRST_40;

const PLAN_BY_KEY = {
  first_40: BOOKING_PLANS.FIRST_40,
  first_70: BOOKING_PLANS.FIRST_70,
  return_30: BOOKING_PLANS.RETURN_30,
  return_60: BOOKING_PLANS.RETURN_60,
  return_90: BOOKING_PLANS.RETURN_90
};

export function getBookingPlanByKey(key) {
  return PLAN_BY_KEY[key] || null;
}

export function resolveBookingPlan(isFirstTime, durationMinutes) {
  const dur = Number(durationMinutes);
  if (isFirstTime === 'yes') {
    return dur === 70 ? BOOKING_PLANS.FIRST_70 : BOOKING_PLANS.FIRST_40;
  }
  if (isFirstTime === 'no') {
    if (dur === 30) return BOOKING_PLANS.RETURN_30;
    if (dur === 60) return BOOKING_PLANS.RETURN_60;
    if (dur === 90) return BOOKING_PLANS.RETURN_90;
  }
  return null;
}

export function getRequiredSlotsForBooking(isFirstTime, durationMinutes) {
  const dur = Number(durationMinutes);
  if (dur >= 70) return 3;
  if (isFirstTime === 'yes' || dur === 60) return 2;
  return 1;
}

const BODY_PART_KEYWORDS = [
  { part: '肩頸', keywords: ['肩', '頸', '脖', '落枕', '斜方', '上斜方'] },
  { part: '上背/下背', keywords: ['背', '腰', '膏肓', '下背', '上背', '豎脊', '閃到'] },
  { part: '骨盆/髖', keywords: ['骨盆', '髖', '臀', '屁股', '鼠蹊', '梨狀', '薦椎', '坐骨'] },
  { part: '大腿', keywords: ['大腿', '股四頭', '腿後', '膕旁', '股二頭', '內收', '髂脛束', 'itb'] },
  { part: '膝蓋', keywords: ['膝', '髕骨', '跑者膝'] },
  { part: '小腿/腳踝', keywords: ['小腿', '腳踝', '足底', '阿基里斯', '腳底', '跟腱', '踝', '足弓'] },
  { part: '手臂/手腕', keywords: ['手', '腕', '肘', '前臂', '網球肘', '高爾夫球肘', '滑鼠手'] }
];

export function inferBodyPartsAndPlanFallback({
  text = '',
  isFirstTimeHint = '',
  currentBodyParts = []
} = {}) {
  const raw = String(text || '').trim();
  const lower = raw.toLowerCase();

  const detectedSet = new Set(
    (Array.isArray(currentBodyParts) ? currentBodyParts : []).filter((p) =>
      BODY_PARTS.includes(p)
    )
  );

  BODY_PART_KEYWORDS.forEach(({ part, keywords }) => {
    if (keywords.some((kw) => lower.includes(kw))) {
      detectedSet.add(part);
    }
  });

  const bodyParts = BODY_PARTS.filter((p) => detectedSet.has(p));

  const mentionsFirstTime = /首次|第一次|初診|初次|沒來過|沒去過|新客/.test(raw);
  const mentionsReturn = /舊客|回訪|來過|之前有來|常來/.test(raw);
  const mentionsExtra = /加時|90\s*分|70\s*分|全身|大保養|深度|多處|一次完整/.test(raw);

  const isFirst =
    mentionsFirstTime || (!mentionsReturn && isFirstTimeHint === 'yes');

  let planKey;
  if (isFirst) {
    planKey = bodyParts.length > 2 || mentionsExtra ? 'first_70' : 'first_40';
  } else if (mentionsReturn || isFirstTimeHint === 'no') {
    if (mentionsExtra) {
      planKey = 'return_90';
    } else if (bodyParts.length > 2) {
      planKey = 'return_60';
    } else {
      planKey = 'return_30';
    }
  } else {
    planKey = bodyParts.length > 2 || mentionsExtra ? 'first_70' : 'first_40';
  }

  return { bodyParts, planKey };
}

export function addDaysToDateStr(dateStr, deltaDays) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function addMinutesToClock(hhmm, minutes) {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm)) return '';
  const [h, m] = hhmm.split(':').map(Number);
  const total = h * 60 + m + Number(minutes || 0);
  const clamped = Math.max(0, total);
  const eh = Math.floor(clamped / 60) % 24;
  const em = clamped % 60;
  return `${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}`;
}

export function formatBookingTimeRange(slots, durationMinutes) {
  if (!Array.isArray(slots) || slots.length === 0) return '';
  const sorted = sortTimeSlots(slots);
  const dur = Number(durationMinutes);
  if (dur > 0 && dur % 30 !== 0 && sorted.length >= 1) {
    const start = String(sorted[0]).split('-')[0];
    const end = addMinutesToClock(start, dur);
    if (start && end) return `${start}-${end}`;
  }
  return formatTimeSlots(sorted);
}

export function findContiguousSlotBlocks(openSlots, requiredSlots = 1, durationMinutes = 30) {
  const count = Math.max(1, Number(requiredSlots) || 1);
  const dur = Number(durationMinutes);
  const sorted = sortTimeSlots([...new Set(openSlots || [])]);
  const blocks = [];

  for (let i = 0; i <= sorted.length - count; i++) {
    const slice = sorted.slice(i, i + count);
    let contiguous = true;
    for (let j = 0; j < slice.length - 1; j++) {
      const endA = String(slice[j]).split('-')[1];
      const startB = String(slice[j + 1]).split('-')[0];
      if (!endA || endA !== startB) {
        contiguous = false;
        break;
      }
    }
    if (!contiguous) continue;

    const startTime = String(slice[0]).split('-')[0];
    const lastEnd = String(slice[slice.length - 1]).split('-')[1];
    const endTime =
      dur > 0 && dur % 30 !== 0 ? addMinutesToClock(startTime, dur) : lastEnd;
    blocks.push({
      startTime,
      endTime,
      displayRange: `${startTime}-${endTime}`,
      slots: slice
    });
  }

  return blocks;
}

export function getAdvisorOpenBlocksForDate({
  advisorId,
  dateStr,
  schedules = [],
  appointments = [],
  requiredSlots = 1,
  durationMinutes = 30,
  todayStr,
  nowMs
}) {
  if (!advisorId || !dateStr) return [];
  if (todayStr && dateStr < todayStr) return [];

  const dailySchedule = schedules.find((s) => s.advisorId === advisorId && s.date === dateStr);
  if (!Array.isArray(dailySchedule?.slots) || dailySchedule.slots.length === 0) return [];

  const bookedSet = new Set();
  appointments.forEach((a) => {
    if (a.advisorId === advisorId && a.date === dateStr && a.status !== '已取消') {
      (a.timeSlots || []).forEach((sl) => bookedSet.add(sl));
    }
  });

  const openSlots = dailySchedule.slots.filter((sl) => {
    if (bookedSet.has(sl)) return false;
    if (todayStr && dateStr === todayStr && typeof nowMs === 'number') {
      const startHHMM = String(sl).split('-')[0] || '';
      if (/^\d{1,2}:\d{2}$/.test(startHHMM)) {
        const slotDt = getBusinessSlotDateTime(dateStr, startHHMM);
        if (!Number.isNaN(slotDt.getTime()) && slotDt.getTime() <= nowMs) {
          return false;
        }
      }
    }
    return true;
  });

  return findContiguousSlotBlocks(openSlots, requiredSlots, durationMinutes);
}

export function getAggregatedDayAvailability({
  dateStr,
  advisors = [],
  schedules = [],
  appointments = [],
  requiredSlots = 1,
  durationMinutes = 30,
  todayStr,
  nowMs,
  filterAdvisorId = 'any'
}) {
  if (!dateStr || !Array.isArray(advisors) || advisors.length === 0) return [];
  const targetAdvisors =
    filterAdvisorId && filterAdvisorId !== 'any'
      ? advisors.filter((m) => m.id === filterAdvisorId)
      : advisors;

  const blockMap = new Map();

  targetAdvisors.forEach((advisor) => {
    const blocks = getAdvisorOpenBlocksForDate({
      advisorId: advisor.id,
      dateStr,
      schedules,
      appointments,
      requiredSlots,
      durationMinutes,
      todayStr,
      nowMs
    });

    blocks.forEach((block) => {
      if (!blockMap.has(block.startTime)) {
        blockMap.set(block.startTime, {
          ...block,
          availableAdvisors: [advisor]
        });
      } else {
        const existing = blockMap.get(block.startTime);
        if (!existing.availableAdvisors.some((m) => m.id === advisor.id)) {
          existing.availableAdvisors.push(advisor);
        }
      }
    });
  });

  return Array.from(blockMap.values()).sort(
    (a, b) => parseBusinessClockMinutes(a.startTime) - parseBusinessClockMinutes(b.startTime)
  );
}

export function getQuickDatePills({
  todayStr,
  daysCount = 10,
  advisors = [],
  schedules = [],
  appointments = [],
  requiredSlots = 1,
  durationMinutes = 30,
  nowMs
}) {
  if (!todayStr) return [];
  const tomorrowStr = addDaysToDateStr(todayStr, 1);
  const pills = [];

  for (let i = 0; i < daysCount; i++) {
    const dateStr = addDaysToDateStr(todayStr, i);
    const { date, weekday } = getDayLabel(dateStr);
    const dayBlocks = getAggregatedDayAvailability({
      dateStr,
      advisors,
      schedules,
      appointments,
      requiredSlots,
      durationMinutes,
      todayStr,
      nowMs,
      filterAdvisorId: 'any'
    });
    pills.push({
      dateStr,
      shortDate: date,
      weekday,
      isToday: dateStr === todayStr,
      isTomorrow: dateStr === tomorrowStr,
      availableCount: dayBlocks.length
    });
  }

  return pills;
}

function getRelativeDayTag(dateStr, anchorDateStr, todayStr, delta) {
  const tomorrowStr = addDaysToDateStr(todayStr, 1);
  const dayAfterStr = addDaysToDateStr(todayStr, 2);

  if (dateStr === todayStr) return '今天';
  if (dateStr === tomorrowStr) return '明天';
  if (dateStr === dayAfterStr) return '後天';
  if (anchorDateStr !== todayStr) {
    if (delta === -2) return '前兩天';
    if (delta === -1) return '前一天';
    if (delta === 1) return '隔天';
    if (delta === 2) return '後兩天';
    if (delta === 3) return '後三天';
  }
  return delta > 0 ? `+${delta}天` : `${delta}天`;
}

export function getNearbyRecommendations({
  anchorDateStr,
  todayStr,
  maxDateStr = '',
  advisors = [],
  schedules = [],
  appointments = [],
  requiredSlots = 1,
  durationMinutes = 30,
  nowMs,
  filterAdvisorId = 'any'
}) {
  const baseDate = anchorDateStr || todayStr;
  if (!baseDate || !todayStr) {
    return { nearbyDays: [], nextAvailableDay: null };
  }

  const candidateDeltas = baseDate === todayStr ? [1, 2, 3] : [-2, -1, 1, 2];
  const nearbyDays = [];
  const checkedDates = new Set([baseDate]);

  candidateDeltas.forEach((delta) => {
    const dateStr = addDaysToDateStr(baseDate, delta);
    if (!dateStr || dateStr < todayStr || (maxDateStr && dateStr > maxDateStr) || checkedDates.has(dateStr)) return;
    checkedDates.add(dateStr);

    const blocks = getAggregatedDayAvailability({
      dateStr,
      advisors,
      schedules,
      appointments,
      requiredSlots,
      durationMinutes,
      todayStr,
      nowMs,
      filterAdvisorId
    });

    if (blocks.length > 0) {
      const { date, weekday } = getDayLabel(dateStr);
      nearbyDays.push({
        dateStr,
        shortDate: date,
        weekday,
        relativeLabel: getRelativeDayTag(dateStr, baseDate, todayStr, delta),
        blocks
      });
    }
  });

  nearbyDays.sort((a, b) => a.dateStr.localeCompare(b.dateStr));

  let nextAvailableDay = null;
  if (nearbyDays.length === 0) {
    for (let offset = 3; offset <= 14; offset++) {
      const dateStr = addDaysToDateStr(baseDate, offset);
      if (!dateStr || dateStr < todayStr || (maxDateStr && dateStr > maxDateStr) || checkedDates.has(dateStr)) continue;
      checkedDates.add(dateStr);

      const blocks = getAggregatedDayAvailability({
        dateStr,
        advisors,
        schedules,
        appointments,
        requiredSlots,
        durationMinutes,
        todayStr,
        nowMs,
        filterAdvisorId
      });

      if (blocks.length > 0) {
        const { date, weekday } = getDayLabel(dateStr);
        nextAvailableDay = {
          dateStr,
          shortDate: date,
          weekday,
          blocks
        };
        break;
      }
    }
  }

  return { nearbyDays, nextAvailableDay };
}

export const REBOOK_PLAN_LIST = [
  BOOKING_PLANS.RETURN_30,
  BOOKING_PLANS.RETURN_60,
  BOOKING_PLANS.RETURN_90,
  BOOKING_PLANS.FIRST_40,
  BOOKING_PLANS.FIRST_70
];

export function areSlotsContiguous(slots) {
  if (!Array.isArray(slots) || slots.length <= 1) return true;
  const sorted = sortTimeSlots(slots);
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const endA = String(sorted[i]).split('-')[1];
    const startB = String(sorted[i + 1]).split('-')[0];
    if (!endA || endA !== startB) return false;
  }
  return true;
}

export function getAppointmentDurationMinutes(appt) {
  const explicit = Number(appt?.durationMinutes);
  if (explicit > 0) return explicit;

  const serviceText = String(appt?.serviceType || '');
  const addMatch = serviceText.match(/(\d+)\s*分鐘?\s*[＋+]\s*加時\s*(\d+)/);
  if (addMatch) {
    const sum = Number(addMatch[1]) + Number(addMatch[2]);
    if (sum > 0) return sum;
  }

  const singleMatch = serviceText.match(/(\d+)\s*分/);
  if (singleMatch) {
    const mins = Number(singleMatch[1]);
    if (mins > 0) return mins;
  }

  if (appt?.isFirstTime === 'yes' || appt?.customerType === '首次評估') {
    return 40;
  }

  const slotCount = Array.isArray(appt?.timeSlots) && appt.timeSlots.length > 0
    ? appt.timeSlots.length
    : 1;
  return slotCount * 30;
}

export function isAppointmentExtraTime(appt) {
  const dur = getAppointmentDurationMinutes(appt);
  return dur === 70 || dur === 90 || String(appt?.serviceType || '').includes('加時');
}

const findMenuPrice = (list, regex) => {
  if (!Array.isArray(list)) return null;
  for (const item of list) {
    const name = String(item?.name || '');
    const price = Number(item?.price);
    if (regex.test(name) && Number.isFinite(price) && price > 0) {
      return price;
    }
  }
  return null;
};

export function resolveQuickCheckoutPrice(appt, priceList) {
  const services = Array.isArray(priceList?.services) ? priceList.services : [];
  const addons = Array.isArray(priceList?.addons) ? priceList.addons : [];

  const base60 = findMenuPrice(services, /60\s*分|標準單堂|標準/) ?? 1600;
  const first40 = findMenuPrice(services, /首次|初診|40\s*分/) ?? 2000;
  const return30 = findMenuPrice(services, /30\s*分|半小時|局部/) ?? Math.round(base60 / 2);
  const extra30 =
    findMenuPrice(addons, /加時|30\s*分/) ??
    findMenuPrice(services, /加時/) ??
    return30;

  const dur = getAppointmentDurationMinutes(appt);
  const isFirst = appt?.customerType === '首次評估' || appt?.isFirstTime === 'yes';
  const hasExtra30 = isAppointmentExtraTime(appt);

  let price;
  if (isFirst && dur >= 70) {
    price =
      findMenuPrice(services, /首次.*70|70\s*分/) ??
      first40 + extra30 * Math.max(1, Math.ceil((dur - 40) / 30));
  } else if (isFirst) {
    price = first40;
  } else if (dur <= 30) {
    price = return30;
  } else if (dur <= 60) {
    price = base60;
  } else if (dur === 90) {
    price = findMenuPrice(services, /90\s*分/) ?? base60 + extra30;
  } else {
    price = base60 + extra30 * Math.max(1, Math.ceil((dur - 60) / 30));
  }

  const label =
    appt?.serviceType ||
    (isFirst ? `首次評估＋調理 (${dur}分鐘)` : `運動恢復調理 (${dur}分鐘)`);

  return {
    price,
    durationMinutes: dur,
    hasExtra30,
    label
  };
}

export function buildIntakeUrl({ name = '', phone = '', bodyParts = [], painLevel, needs = '' } = {}) {
  const params = new URLSearchParams();
  const cleanName = String(name || '').trim();
  const cleanPhone = normalizeContact(phone || '');
  if (cleanName) params.set('name', cleanName);
  if (cleanPhone) params.set('phone', cleanPhone);

  const validParts = Array.isArray(bodyParts)
    ? bodyParts.map((p) => String(p || '').trim()).filter(Boolean)
    : [];
  if (validParts.length > 0) {
    params.set('areas', validParts.join(','));
  }

  const painNum = Number(painLevel);
  if (Number.isFinite(painNum) && painNum >= 1 && painNum <= 10) {
    params.set('pain', String(Math.round(painNum)));
  }

  const cleanNeeds = String(needs || '').trim().slice(0, 300);
  if (cleanNeeds) {
    params.set('note', cleanNeeds);
  }

  const qs = params.toString();
  return `${SUITE_URLS.medical}/intake${qs ? `?${qs}` : ''}`;
}

