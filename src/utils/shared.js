export const SUITE_URLS = {
  recovery: 'https://smart-recovery-studio.vercel.app',
  medical: 'https://smart-recovery-chart.vercel.app',
  ledger: 'https://smart-recovery-ledger.vercel.app'
};

export const SESSION_STORAGE_KEY = 'smart_suite_session';
export const SESSION_PRICE = 1600;

export const BODY_PARTS = ['肩頸', '上背/下背', '骨盆/髖', '大腿', '膝蓋', '小腿/腳踝', '手臂/手腕'];
export const TAG_OPTIONS = ['⭐ VIP', '⚠️ 常遲到', '💪 怕痛', '🤰 孕婦', '🤫 需要安靜', '常客', '需輕柔', '健談', '奧客'];

export const SERVICE_TYPES = [
  "運動後疲勞恢復",
  "深層肌肉與筋膜放鬆",
  "動作控制與體態調整",
  "銀髮族活動力促進",
  "專項運動表現優化",
  "日常肌力與體能訓練",
  "身體大保養",
  "其他（詳情請打在備註）"
];

export const BUSINESS_DAY_CUTOFF_HOUR = 6;

export const generateAllSlots = () => {
  const slots = [];
  for (let totalMin = 9 * 60; totalMin < 25 * 60 + 30; totalMin += 30) {
    const sh = Math.floor(totalMin / 60) % 24;
    const sm = totalMin % 60;
    const nextTotal = totalMin + 30;
    const eh = Math.floor(nextTotal / 60) % 24;
    const em = nextTotal % 60;
    const startStr = `${String(sh).padStart(2, '0')}:${String(sm).padStart(2, '0')}`;
    const endStr = `${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}`;
    slots.push(`${startStr}-${endStr}`);
  }
  return slots;
};

export const ALL_TIME_SLOTS = generateAllSlots();

export const parseBusinessClockMinutes = (hhmm) => {
  const match = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return Number.MAX_SAFE_INTEGER;
  let h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  if (h < BUSINESS_DAY_CUTOFF_HOUR) h += 24;
  return h * 60 + m;
};

export const getSlotStartMinutes = (slot) => {
  const firstSegment = String(slot || '').split(',')[0] || '';
  const startRaw = firstSegment.split('-')[0]?.trim() || '';
  return parseBusinessClockMinutes(startRaw);
};

export const compareSlots = (a, b) => {
  const diff = getSlotStartMinutes(a) - getSlotStartMinutes(b);
  return diff !== 0 ? diff : String(a || '').localeCompare(String(b || ''));
};

export const sortTimeSlots = (slots = []) =>
  Array.isArray(slots) ? [...slots].sort(compareSlots) : [];

export const getSlotsInMinuteRange = (startMinutes, endMinutes) =>
  ALL_TIME_SLOTS.filter((slot) => {
    const startMin = getSlotStartMinutes(slot);
    return startMin >= startMinutes && startMin < endMinutes;
  });

export const getBusinessSlotDateTime = (dateStr, hhmm) => {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return new Date(NaN);
  const match = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return new Date(NaN);
  let h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  let dayOffset = 0;
  if (h >= 24) {
    dayOffset = Math.floor(h / 24);
    h %= 24;
  } else if (h < BUSINESS_DAY_CUTOFF_HOUR) {
    dayOffset = 1;
  }
  const [y, mo, d] = dateStr.split('-').map(Number);
  const dtUtc = new Date(Date.UTC(y, mo - 1, d + dayOffset));
  const targetDate = `${dtUtc.getUTCFullYear()}-${String(dtUtc.getUTCMonth() + 1).padStart(2, '0')}-${String(dtUtc.getUTCDate()).padStart(2, '0')}`;
  return new Date(`${targetDate}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+08:00`);
};

export const normalizeContact = (val = '') =>
  String(val)
    .replace(/[０-９]/g, d => String.fromCharCode(d.charCodeAt(0) - 0xfee0))
    .replace(/[\s\-()]/g, '')
    .trim();

export const getLocalDateStr = (dateObj = new Date()) => {
  const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
  if (isNaN(d.getTime())) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Taipei',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(d);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (y && m && day) return `${y}-${m}-${day}`;
  } catch {
    // fallback below
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const getLocalMonthStr = (dateObj = new Date()) => {
  return getLocalDateStr(dateObj).substring(0, 7);
};

export const extractRecordDateStr = (record) => {
  if (!record) return '';
  if (typeof record.dateStr === 'string' && /^\d{4}-\d{2}-\d{2}/.test(record.dateStr)) {
    return record.dateStr.substring(0, 10);
  }
  const raw = record.date || record.timestamp || record.createdAt || '';
  if (!raw) return '';
  if (typeof raw === 'string') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const parsed = new Date(raw);
    if (!isNaN(parsed.getTime())) return getLocalDateStr(parsed);
    if (raw.length >= 10) return raw.substring(0, 10);
  }
  if (typeof raw === 'object' && typeof raw.toDate === 'function') {
    return getLocalDateStr(raw.toDate());
  }
  return '';
};

export const formatDateTimeLocal = (isoOrDate) => {
  const d = isoOrDate ? new Date(isoOrDate) : new Date();
  if (isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${y}-${m}-${day}T${hh}:${mm}:${ss}`;
};

export const formatTimeSlots = (slots) => {
  if (!slots || slots.length === 0) return '';
  const sorted = sortTimeSlots(slots);
  const merged = [];
  let currentStart = sorted[0].split('-')[0];
  let currentEnd = sorted[0].split('-')[1];
  for (let i = 1; i < sorted.length; i++) {
    const [nextStart, nextEnd] = sorted[i].split('-');
    if (currentEnd === nextStart) {
      currentEnd = nextEnd;
    } else {
      merged.push(`${currentStart}-${currentEnd}`);
      currentStart = nextStart;
      currentEnd = nextEnd;
    }
  }
  merged.push(`${currentStart}-${currentEnd}`);
  return merged.join(', ');
};

const parseSlotBounds = (dateStr, timeStr) => {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, mo, d] = dateStr.split('-').map(Number);
  const formatCompactDate = (dayOffset) => {
    const dt = new Date(Date.UTC(y, mo - 1, d + dayOffset));
    return `${dt.getUTCFullYear()}${String(dt.getUTCMonth() + 1).padStart(2, '0')}${String(dt.getUTCDate()).padStart(2, '0')}`;
  };
  const formatCompactTime = (totalMin) => {
    const norm = ((totalMin % 1440) + 1440) % 1440;
    const h = Math.floor(norm / 60);
    const m = norm % 60;
    return `${String(h).padStart(2, '0')}${String(m).padStart(2, '0')}00`;
  };
  const firstRange = String(timeStr || '').split(',')[0].trim();
  const parts = firstRange.split('-');
  const startRaw = (parts[0] || '').trim();
  if (!/^\d{1,2}:\d{2}$/.test(startRaw)) {
    const baseDate = formatCompactDate(0);
    return {
      cleanStartDate: baseDate,
      cleanEndDate: baseDate,
      startCompact: '100000',
      endCompact: '110000'
    };
  }
  const startMin = parseBusinessClockMinutes(startRaw);
  const endRaw = (parts[1] || '').trim();
  let endMin;
  if (/^\d{1,2}:\d{2}$/.test(endRaw)) {
    endMin = parseBusinessClockMinutes(endRaw);
    if (endMin <= startMin) endMin += 1440;
  } else {
    endMin = startMin + 60;
  }
  return {
    cleanStartDate: formatCompactDate(Math.floor(startMin / 1440)),
    cleanEndDate: formatCompactDate(Math.floor(endMin / 1440)),
    startCompact: formatCompactTime(startMin),
    endCompact: formatCompactTime(endMin)
  };
};

export const generateGoogleCalendarLink = (dateStr, timeStr, service, advisor) => {
  if (!dateStr) return '#';
  try {
    const bounds = parseSlotBounds(dateStr, timeStr);
    if (!bounds) return '#';
    const title = `智理運動恢復 Smart Recovery｜${service || '運動恢復服務'}`;
    const details = `顧問：${advisor || '指派顧問'}\n服務項目：${service || '運動恢復服務'}\n聯絡電話：0976-647-376\nIG：@_SMART.RECOVERY`;
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${bounds.cleanStartDate}T${bounds.startCompact}/${bounds.cleanEndDate}T${bounds.endCompact}&ctz=Asia/Taipei&details=${encodeURIComponent(details)}`;
  } catch {
    return '#';
  }
};

export const generateStaffGoogleCalendarLink = (appt) => {
  if (!appt?.date) return '#';
  try {
    const timeStr = appt.exactDisplayTime || formatTimeSlots(appt.timeSlots) || appt.timeSlots?.[0] || '';
    const bounds = parseSlotBounds(appt.date, timeStr);
    if (!bounds) return '#';
    const title = `【智理】${appt.name || '個案'} - ${appt.serviceType || '運動恢復'}`;
    const details = [
      `客戶姓名：${appt.name || '未填寫'}`,
      `聯絡方式：${appt.phone || '未填寫'}`,
      `負責顧問：${appt.advisorName || '未指派'}`,
      `服務項目：${appt.serviceType || '一般服務'}`,
      appt.needs ? `需求備註：${appt.needs}` : ''
    ]
      .filter(Boolean)
      .join('\n');
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${bounds.cleanStartDate}T${bounds.startCompact}/${bounds.cleanEndDate}T${bounds.endCompact}&ctz=Asia/Taipei&details=${encodeURIComponent(details)}`;
  } catch {
    return '#';
  }
};

const escapeIcsText = (text = '') =>
  String(text)
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');

export const exportAppointmentsToIcs = (appointments = [], filename = '智理預約行程.ics') => {
  const validAppts = appointments.filter((a) => a?.date && a.status !== '已取消');
  if (validAppts.length === 0) return false;

  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Smart Recovery//Booking Calendar//ZH',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:智理運動恢復預約行程',
    'X-WR-TIMEZONE:Asia/Taipei'
  ];

  validAppts.forEach((appt) => {
    const timeStr = appt.exactDisplayTime || formatTimeSlots(appt.timeSlots) || appt.timeSlots?.[0] || '';
    const bounds = parseSlotBounds(appt.date, timeStr);
    if (!bounds) return;
    const summary = `【智理】${appt.name || '個案'} - ${appt.serviceType || '運動恢復'}`;
    const desc = [
      `客戶：${appt.name || ''}`,
      `電話：${appt.phone || ''}`,
      `顧問：${appt.advisorName || ''}`,
      `項目：${appt.serviceType || ''}`,
      appt.needs ? `備註：${appt.needs}` : ''
    ]
      .filter(Boolean)
      .join('\n');

    lines.push(
      'BEGIN:VEVENT',
      `UID:smart-recovery-${appt.id || `${bounds.cleanStartDate}-${bounds.startCompact}`}@smartrecovery.studio`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART;TZID=Asia/Taipei:${bounds.cleanStartDate}T${bounds.startCompact}`,
      `DTEND;TZID=Asia/Taipei:${bounds.cleanEndDate}T${bounds.endCompact}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(desc)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:前一天提醒：記得傳 LINE 提醒明天預約的個案！',
      'TRIGGER:-P1D',
      'END:VALARM',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:30 分鐘後有智理預約個案',
      'TRIGGER:-PT30M',
      'END:VALARM',
      'END:VEVENT'
    );
  });

  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
};

export const exportSingleClientApptToIcs = ({
  name = '',
  date = '',
  time = '',
  service = '',
  advisor = '',
  mapsUrl = ''
}) => {
  if (!date) return false;
  const bounds = parseSlotBounds(date, time);
  if (!bounds) return false;

  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const summary = `智理運動恢復｜${service || '動作評估與恢復'}`;
  const locationText = '智理運動恢復 Smart Recovery';
  const desc = [
    name ? `預約人：${name}` : '',
    `顧問：${advisor || '智理顧問'}`,
    `項目：${service || '運動恢復服務'}`,
    mapsUrl ? `導航：${mapsUrl}` : '',
    '聯絡電話：0976-647-376',
    'IG：@_SMART.RECOVERY'
  ]
    .filter(Boolean)
    .join('\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Smart Recovery//Client Booking//ZH',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-TIMEZONE:Asia/Taipei',
    'BEGIN:VEVENT',
    `UID:sr-client-${bounds.cleanStartDate}-${bounds.startCompact}@smartrecovery.studio`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART;TZID=Asia/Taipei:${bounds.cleanStartDate}T${bounds.startCompact}`,
    `DTEND;TZID=Asia/Taipei:${bounds.cleanEndDate}T${bounds.endCompact}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `LOCATION:${escapeIcsText(locationText)}`,
    `DESCRIPTION:${escapeIcsText(desc)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:提醒：明天有智理運動恢復預約',
    'TRIGGER:-P1D',
    'END:VALARM',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:提醒：2 小時後有智理運動恢復預約',
    'TRIGGER:-PT2H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ];

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `智理預約_${date}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
};

export const getDayLabel = (dateStr) => {
  const [y, m, day] = dateStr.split('-').map(Number);
  const d = new Date(y, m - 1, day);
  const days = ['日', '一', '二', '三', '四', '五', '六'];
  return { date: `${d.getMonth() + 1}/${d.getDate()}`, weekday: days[d.getDay()] };
};

export const copyToClipboard = async (text) => {
  if (!text) return false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to textarea fallback
  }
  try {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.opacity = '0';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textArea);
    return ok;
  } catch {
    return false;
  }
};

export const sortTeamMembers = (members = []) => {
  return [...members].sort((a, b) => {
    const orderA = typeof a?.sortOrder === 'number' && !Number.isNaN(a.sortOrder)
      ? a.sortOrder
      : Number.MAX_SAFE_INTEGER;
    const orderB = typeof b?.sortOrder === 'number' && !Number.isNaN(b.sortOrder)
      ? b.sortOrder
      : Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) return orderA - orderB;
    if (a?.id === 'ted') return -1;
    if (b?.id === 'ted') return 1;
    if (a?.role === 'admin' && b?.role !== 'admin') return -1;
    if (b?.role === 'admin' && a?.role !== 'admin') return 1;
    return String(a?.id || '').localeCompare(String(b?.id || ''));
  });
};

export const buildTomorrowReminderText = (appt, customer, options = {}) => {
  const cleanId = canonicalContactId(appt?.phone || '');
  const isMemberCode = isMemberCodeId(cleanId);
  const isLandline = isLandlinePhone(cleanId);
  const isElderNoPhone = Boolean(appt?.noPhone || customer?.noPhone || isMemberCode);
  const guardianName = String(appt?.guardianName || customer?.guardianName || '').trim();
  const guardianPhone = normalizeContact(appt?.guardianPhone || customer?.guardianPhone || '');
  const useGuardianTone =
    Boolean(options?.forGuardian) ||
    ((isElderNoPhone || isLandline) && Boolean(guardianName || guardianPhone));

  const isFirstTime = appt?.isFirstTime === 'yes' || appt?.customerType === '首次評估';
  const needsIntake = isFirstTime && !appt?.intakeCompleted && !customer?.signature;
  const intakeLink = needsIntake
    ? `${SUITE_URLS.medical}/intake?name=${encodeURIComponent(appt?.name || '')}&phone=${encodeURIComponent(cleanId)}`
    : '';
  const dayInfo = appt?.date ? getDayLabel(appt.date) : null;
  const dayLabel = dayInfo?.weekday ? `(週${dayInfo.weekday})` : '';
  const timeText = appt?.exactDisplayTime || appt?.timeSlots?.[0] || '預約時段';

  const lines = [
    '【智理運動恢復｜明日預約提醒】',
    useGuardianTone
      ? `Hi ${guardianName ? `${guardianName} 您好` : '家屬您好'}，提醒您明天有幫【${appt?.name || '貴賓'}】預約運動恢復服務喔！✨`
      : `Hi ${appt?.name || '您好'}，提醒您明天有預約喔！✨`,
  ];

  if (useGuardianTone && isMemberCode) {
    lines.push(`🪪 會員編號：${formatClientContactDisplay(cleanId)}`);
  }

  lines.push(
    `📅 日期：${appt?.date || ''} ${dayLabel}`.trim(),
    `⏰ 時間：${timeText}`,
    `💆 項目：${appt?.serviceType || '運動恢復服務'}`,
    useGuardianTone
      ? '📍 貼心提醒：明日陪同前往時建議提早 5–10 分鐘抵達，現場出示會員編號或告知姓名即可快速報到；若行程有異動請提前透過 LINE 或致電告訴我們喔！'
      : '📍 貼心提醒：建議提早 5–10 分鐘抵達放鬆一下，若行程有異動請提前透過 LINE 告訴我們喔！'
  );

  if (intakeLink) {
    lines.push(`📝 首次來訪可先線上預填行前評估與服務同意書（現場免等待）：\n${intakeLink}`);
  }

  if (!useGuardianTone) {
    lines.push('📍 明日抵達工作室現場後，請掃描櫃檯立牌完成到店報到，期待與您見面！🌿');
  } else {
    lines.push('期待明日與您及貴賓見面！🌿');
  }

  if (!useGuardianTone && !customer?.lineUserId && isMobilePhone(cleanId)) {
    lines.push(`💬 順手回覆「綁定 ${cleanId}」，未來預約前一日系統就會自動提醒您喔！`);
  }
  if (!customer?.lineUserId && isMemberCode) {
    lines.push(
      `💬 家屬亦可於官方 LINE 回覆「綁定 ${formatClientContactDisplay(cleanId)}」，日後預約前一日系統將自動提醒您喔！`
    );
  }

  return lines.join('\n');
};

export const ADVISOR_SPECIALTY_PRESETS = [
  '跑者下肢恢復',
  '肩頸深層釋放',
  '重訓動作優化',
  '久坐體態舒緩',
  '核心與骨盆平衡',
  '球類運動恢復',
  '高爾夫旋轉伸展',
  '筋膜結構平衡'
];

export const SERVICE_CARD_META = {
  '運動後疲勞恢復': {
    badge: '人氣首選',
    durationHint: '60 分鐘建議',
    tagline: '賽後與高強度訓練後的肌肉張力釋放與循環加速'
  },
  '深層肌肉與筋膜放鬆': {
    badge: '深層釋放',
    durationHint: '60–90 分鐘',
    tagline: '針對肩頸背腰與久坐緊繃肌群進行深層舒緩調整'
  },
  '動作控制與體態調整': {
    badge: '進階調整',
    durationHint: '60 分鐘建議',
    tagline: '評估日常與運動代償模式，找回流暢活動角度'
  },
  '銀髮族活動力促進': {
    badge: '溫和守護',
    durationHint: '60 分鐘建議',
    tagline: '低負擔漸進式伸展與關節活動引導，維持生活品質'
  },
  '專項運動表現優化': {
    badge: '運動專項',
    durationHint: '60–90 分鐘',
    tagline: '依跑步、重訓、球類與高爾夫需求規劃專屬恢復策略'
  },
  '日常肌力與體能訓練': {
    badge: '一對一引導',
    durationHint: '60 分鐘建議',
    tagline: '建立核心穩定度與日常動作肌力，降低不適反覆發生'
  },
  '身體大保養': {
    badge: '全面重啟',
    durationHint: '90 分鐘推薦',
    tagline: '全身主要肌群與筋膜系統完整梳理，推薦定期保養'
  },
  '其他（詳情請打在備註）': {
    badge: '彈性安排',
    durationHint: '依需求討論',
    tagline: '有特殊部位或綜合需求，歡迎於上方備註告訴我們'
  }
};

export const getHoursUntilAppt = (appt) => {
  if (!appt?.date || !/^\d{4}-\d{2}-\d{2}$/.test(appt.date)) return -Infinity;
  const sortedSlots = sortTimeSlots(appt.timeSlots);
  const rawSlot = sortedSlots[0] || appt.exactDisplayTime || appt.gasTime || '';
  const match = String(rawSlot).match(/(\d{1,2}):(\d{2})/);
  const hh = match ? String(match[1]).padStart(2, '0') : '10';
  const mm = match ? match[2] : '00';
  const dt = getBusinessSlotDateTime(appt.date, `${hh}:${mm}`);
  if (isNaN(dt.getTime())) return -Infinity;
  return (dt.getTime() - Date.now()) / 3600000;
};

export const CONCIERGE_TAG_OPTIONS = [
  { id: 'pressure_deep', label: '💆 力道：深層有感', shortLabel: '力道：深層', group: 'pressure' },
  { id: 'pressure_medium', label: '💆 力道：適中均衡', shortLabel: '力道：適中', group: 'pressure' },
  { id: 'pressure_gentle', label: '💆 力道：輕柔舒緩', shortLabel: '力道：輕柔', group: 'pressure' },
  { id: 'need_blanket', label: '🧣 怕冷需加毯', shortLabel: '怕冷加毯', group: 'comfort' },
  { id: 'prefer_quiet', label: '🤫 偏好安靜休息', shortLabel: '偏好安靜', group: 'comfort' },
  { id: 'warm_water', label: '🍵 習慣飲用溫水', shortLabel: '飲用溫水', group: 'comfort' },
  { id: 'warn_before_deep', label: '💬 加強前先提醒', shortLabel: '加強先提醒', group: 'comfort' },
  { id: 'ticklish_sensitive', label: '🪶 局部敏感怕癢', shortLabel: '敏感怕癢', group: 'comfort' }
];

export const toggleConciergeTagList = (currentList = [], tagId) => {
  const target = CONCIERGE_TAG_OPTIONS.find((t) => t.id === tagId);
  if (!target) return Array.isArray(currentList) ? currentList : [];
  const base = Array.isArray(currentList) ? currentList : [];
  if (base.includes(tagId)) {
    return base.filter((id) => id !== tagId);
  }
  if (target.group === 'pressure') {
    const pressureIds = new Set(
      CONCIERGE_TAG_OPTIONS.filter((t) => t.group === 'pressure').map((t) => t.id)
    );
    return [...base.filter((id) => !pressureIds.has(id)), tagId];
  }
  return [...base, tagId];
};

export const resolveConciergeTagLabels = (tagIds = []) => {
  if (!Array.isArray(tagIds) || tagIds.length === 0) return [];
  const idSet = new Set(tagIds.filter((id) => typeof id === 'string' && id.trim()));
  const known = CONCIERGE_TAG_OPTIONS.filter((opt) => idSet.has(opt.id));
  const knownIds = new Set(known.map((opt) => opt.id));
  const unknown = [...idSet]
    .filter((id) => !knownIds.has(id))
    .map((id) => ({ id, label: id, shortLabel: id, group: 'custom' }));
  return [...known, ...unknown];
};

// ---------------------------------------------------------------------------
// 聯絡方式標準化、長輩無手機會員號（SR-xxxx）、市話與主要顧問歸屬判定
// ---------------------------------------------------------------------------
export const canonicalContactId = (val = '') => {
  const clean = normalizeContact(val);
  if (/^SR\d{4,}$/i.test(clean)) return clean.toUpperCase();
  return clean;
};

export const isMobilePhone = (val = '') => /^09\d{8}$/.test(canonicalContactId(val));

export const isLandlinePhone = (val = '') => /^0[2-8]\d{7,8}$/.test(canonicalContactId(val));

export const isMemberCodeId = (val = '') => /^SR\d{4,}$/.test(canonicalContactId(val));

export const isValidClientContactId = (val = '') =>
  isMobilePhone(val) || isLandlinePhone(val) || isMemberCodeId(val);

export const formatClientContactDisplay = (val = '') => {
  const clean = canonicalContactId(val);
  if (/^09\d{8}$/.test(clean)) {
    return `${clean.slice(0, 4)}-${clean.slice(4, 7)}-${clean.slice(7)}`;
  }
  if (/^SR(\d{4,})$/.test(clean)) {
    return `SR-${clean.slice(2)}`;
  }
  if (/^02\d{8}$/.test(clean)) {
    return `02-${clean.slice(2, 6)}-${clean.slice(6)}`;
  }
  if (/^0[3-8]\d{7,8}$/.test(clean)) {
    return `${clean.slice(0, 2)}-${clean.slice(2)}`;
  }
  return String(val || clean || '');
};

export const getContactTypeMeta = (val = '') => {
  if (isMobilePhone(val)) return { type: 'mobile', badge: '' };
  if (isLandlinePhone(val)) return { type: 'landline', badge: '📞 市話' };
  if (isMemberCodeId(val)) return { type: 'member_code', badge: '🪪 無手機會員號' };
  return { type: 'other', badge: '' };
};

export const generateNextMemberCode = (existingIds = []) => {
  let maxNum = 0;
  existingIds.forEach((raw) => {
    const clean = canonicalContactId(raw);
    const m = /^SR(\d+)$/.exec(clean);
    if (m) {
      const n = Number(m[1]);
      if (!Number.isNaN(n) && n > maxNum) maxNum = n;
    }
  });
  return `SR${String(maxNum + 1).padStart(4, '0')}`;
};

export const buildPrimaryAdvisorByPhone = (
  customers = [],
  appointments = [],
  teamMembers = []
) => {
  const advisorNameMap = new Map();
  (teamMembers || []).forEach((m) => {
    if (m?.id) advisorNameMap.set(m.id, m.name || m.id);
  });

  const result = {};
  (customers || []).forEach((c) => {
    const key = canonicalContactId(c?.phone || c?.id || '');
    if (!key) return;
    if (c?.primaryAdvisorId) {
      result[key] = {
        id: c.primaryAdvisorId,
        name: advisorNameMap.get(c.primaryAdvisorId) || c.primaryAdvisorName || c.primaryAdvisorId
      };
    } else if (c?.primaryAdvisorName) {
      result[key] = { id: '', name: c.primaryAdvisorName };
    }
  });

  const statsByPhone = new Map();
  (appointments || []).forEach((a) => {
    if (!a || a.status === '已取消') return;
    const key = canonicalContactId(a.phone || '');
    const advId = String(a.advisorId || '').trim();
    if (!key || !advId || advId === 'any') return;
    if (result[key]) return;
    if (!statsByPhone.has(key)) statsByPhone.set(key, new Map());
    const advMap = statsByPhone.get(key);
    const cur = advMap.get(advId) || {
      count: 0,
      lastDate: '',
      name: advisorNameMap.get(advId) || a.advisorName || advId
    };
    cur.count += 1;
    const dStr = String(a.date || '');
    if (dStr >= cur.lastDate) {
      cur.lastDate = dStr;
      if (a.advisorName && !advisorNameMap.has(advId)) cur.name = a.advisorName;
    }
    advMap.set(advId, cur);
  });

  statsByPhone.forEach((advMap, key) => {
    let bestId = '';
    let best = null;
    advMap.forEach((info, advId) => {
      if (
        !best ||
        info.count > best.count ||
        (info.count === best.count && info.lastDate > best.lastDate)
      ) {
        best = info;
        bestId = advId;
      }
    });
    if (best && bestId) {
      result[key] = { id: bestId, name: best.name };
    }
  });

  return result;
};


