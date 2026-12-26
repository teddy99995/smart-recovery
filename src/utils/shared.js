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

export const generateAllSlots = () => {
  const slots = [];
  for (let h = 9; h <= 22; h++) {
    const startH = String(h).padStart(2, '0');
    const nextH = String(h + 1).padStart(2, '0');
    slots.push(`${startH}:00-${startH}:30`);
    if (h !== 22) {
      slots.push(`${startH}:30-${nextH}:00`);
    }
  }
  return slots;
};

export const ALL_TIME_SLOTS = generateAllSlots();

export const normalizeContact = (val = '') =>
  String(val)
    .replace(/[０-９]/g, d => String.fromCharCode(d.charCodeAt(0) - 0xfee0))
    .replace(/[\s\-()]/g, '')
    .trim();

export const getLocalDateStr = (dateObj = new Date()) => {
  const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
  if (isNaN(d.getTime())) return '';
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
  const sorted = [...slots].sort();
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

export const generateGoogleCalendarLink = (dateStr, timeStr, service, advisor) => {
  if (!dateStr || !timeStr) return '#';
  try {
    const firstRange = timeStr.split(',')[0].trim();
    const startTime = firstRange.split('-')[0].replace(':', '');
    const endTime = firstRange.split('-')[1].replace(':', '');
    const cleanDate = dateStr.replace(/-/g, '');
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`Smart Recovery: ${service}`)}&dates=${cleanDate}T${startTime}00/${cleanDate}T${endTime}00&details=${encodeURIComponent(`顧問: ${advisor}`)}`;
  } catch {
    return '#';
  }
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

export const buildTomorrowReminderText = (appt, customer) => {
  const normPhone = normalizeContact(appt?.phone || '');
  const isFirstTime = appt?.isFirstTime === 'yes' || appt?.customerType === '首次評估';
  const needsIntake = isFirstTime && !customer?.signature;
  const intakeLink = needsIntake
    ? `${SUITE_URLS.medical}/intake?name=${encodeURIComponent(appt?.name || '')}&phone=${encodeURIComponent(normPhone)}`
    : '';
  const dayLabel = appt?.date ? getDayLabel(appt.date) : '';
  const timeText = appt?.exactDisplayTime || appt?.timeSlots?.[0] || '預約時段';

  const lines = [
    '【智理運動恢復｜明日預約提醒】',
    `Hi ${appt?.name || '您好'}，提醒您明天有預約喔！✨`,
    `📅 日期：${appt?.date || ''} ${dayLabel}`.trim(),
    `⏰ 時間：${timeText}`,
    `💆 項目：${appt?.serviceType || '運動恢復服務'}`,
    '📍 貼心提醒：建議提早 5–10 分鐘抵達放鬆一下，若行程有異動請提前透過 LINE 告訴我們喔！'
  ];

  if (intakeLink) {
    lines.push(`📝 首次來訪可先填寫報到與服務同意書（現場免等待）：\n${intakeLink}`);
  }

  lines.push('期待明天見面！🌿');
  return lines.join('\n');
};
