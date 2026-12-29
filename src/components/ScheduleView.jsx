import { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  List,
  Moon,
  Pencil,
  Plus,
  Sparkles,
  Sun,
  Trash,
  Users,
  X
} from 'lucide-react';
import { formatTimeSlots, getDayLabel, getLocalDateStr, getSlotsInMinuteRange } from '../utils/shared';

const SHIFT_PRESETS = [
  {
    id: 'full',
    label: '全天',
    badgeLabel: '全天',
    badgeClass: 'bg-[#9aa486]/25 text-[#475437]',
    slots: getSlotsInMinuteRange(9 * 60, 25 * 60 + 30)
  },
  {
    id: 'morning_afternoon',
    label: '早+午',
    badgeLabel: '早午',
    badgeClass: 'bg-[#e3b5a1]/35 text-[#7c5340]',
    slots: getSlotsInMinuteRange(9 * 60, 18 * 60)
  },
  {
    id: 'afternoon_evening',
    label: '午+晚',
    badgeLabel: '午晚',
    badgeClass: 'bg-[#192039]/12 text-[#192039]',
    slots: getSlotsInMinuteRange(12 * 60 + 30, 25 * 60 + 30)
  },
  {
    id: 'morning',
    label: '早班',
    badgeLabel: '早班',
    badgeClass: 'bg-[#e3b5a1]/30 text-[#8e5b46]',
    slots: getSlotsInMinuteRange(9 * 60, 12 * 60 + 30)
  },
  {
    id: 'afternoon',
    label: '午班',
    badgeLabel: '午班',
    badgeClass: 'bg-[#9aa486]/20 text-[#556045]',
    slots: getSlotsInMinuteRange(12 * 60 + 30, 18 * 60)
  },
  {
    id: 'evening',
    label: '晚班',
    badgeLabel: '晚班',
    badgeClass: 'bg-[#192039]/10 text-[#192039]',
    slots: getSlotsInMinuteRange(18 * 60, 25 * 60 + 30)
  }
];

const SHIFT_SECTIONS = [
  {
    key: 'morning',
    shortLabel: '早',
    title: '早班 (09:00-12:30)',
    icon: Sun,
    startMin: 9 * 60,
    endMin: 12 * 60 + 30,
    bgColor: 'bg-[#e3b5a1]/25',
    textColor: 'text-[#8e5b46]',
    borderColor: 'border-[#e3b5a1]/50'
  },
  {
    key: 'afternoon',
    shortLabel: '午',
    title: '午班 (12:30-18:00)',
    icon: Sun,
    startMin: 12 * 60 + 30,
    endMin: 18 * 60,
    bgColor: 'bg-[#9aa486]/20',
    textColor: 'text-[#556045]',
    borderColor: 'border-[#9aa486]/45'
  },
  {
    key: 'evening',
    shortLabel: '晚',
    title: '晚班 (18:00-01:30)',
    icon: Moon,
    startMin: 18 * 60,
    endMin: 25 * 60 + 30,
    bgColor: 'bg-[#192039]/10',
    textColor: 'text-[#192039]',
    borderColor: 'border-[#192039]/25'
  }
];

const WEEKDAY_HEADERS = ['日', '一', '二', '三', '四', '五', '六'];

const parseYmd = (ymd) => {
  const [y, m, d] = String(ymd || '').split('-').map(Number);
  const year = y || 1970;
  const month = m || 1;
  const day = d || 1;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return {
    year,
    month,
    day,
    dayOfWeek: dt.getUTCDay()
  };
};

const formatYmd = (year, month, day) =>
  `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

const addDaysYmd = (ymd, deltaDays) => {
  const { year, month, day } = parseYmd(ymd);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
};

const buildMonthOptions = (todayStr, maxDateStr) => {
  const start = parseYmd(todayStr);
  const end = parseYmd(maxDateStr);
  const options = [];
  let y = start.year;
  let m = start.month;
  while (y < end.year || (y === end.year && m <= end.month)) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    options.push({
      key,
      year: y,
      month: m,
      label: `${y} 年 ${m} 月`
    });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return options;
};

const buildMonthGrid = (year, month, todayStr, maxDateStr) => {
  const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells = Array.from({ length: firstDow }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateStr = formatYmd(year, month, day);
    const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    cells.push({
      dateStr,
      year,
      month,
      day,
      dayOfWeek,
      isToday: dateStr === todayStr,
      isDisabled: dateStr < todayStr || dateStr > maxDateStr
    });
  }
  const remainder = cells.length % 7;
  if (remainder !== 0) {
    const trailing = 7 - remainder;
    for (let i = 0; i < trailing; i += 1) {
      cells.push(null);
    }
  }
  return cells;
};

const slotsEqual = (a, b) => {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((s) => setA.has(s));
};

const getShiftBadge = (slots) => {
  if (!Array.isArray(slots) || slots.length === 0) return null;
  const matched = SHIFT_PRESETS.find((p) => slotsEqual(slots, p.slots));
  if (matched) {
    return {
      label: matched.badgeLabel,
      title: `${matched.label}（${formatTimeSlots(slots)}）`,
      className: matched.badgeClass
    };
  }
  const hrs = slots.length * 0.5;
  const label = Number.isInteger(hrs) ? `${hrs}h` : `${hrs.toFixed(1)}h`;
  return {
    label,
    title: `加班／自訂（${hrs} 小時：${formatTimeSlots(slots)}）`,
    className: 'bg-[#e3b5a1]/45 text-[#7c5340]'
  };
};

function ShiftSectionsAccordion({
  selectedSlots,
  openShiftSections,
  toggleShiftSection,
  allShiftsOpen,
  toggleAllShifts,
  handleSectionSelect,
  toggleAdminSlot
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between px-0.5">
        <span className="text-[11px] font-black text-slate-500">早／午／晚細項（按需展開）</span>
        <button
          type="button"
          onClick={toggleAllShifts}
          className="text-[11px] font-bold text-[#8e5b46] hover:text-[#192039] transition-colors"
        >
          {allShiftsOpen ? '全部收合' : '展開全部時段'}
        </button>
      </div>

      {SHIFT_SECTIONS.map((sec) => {
        const Icon = sec.icon;
        const sectionSlots = getSlotsInMinuteRange(sec.startMin, sec.endMin);
        const selectedInSection = sectionSlots.filter((s) => selectedSlots.includes(s)).length;
        const allSelected = sectionSlots.length > 0 && selectedInSection === sectionSlots.length;
        const isOpen = openShiftSections[sec.key];

        return (
          <div
            key={sec.key}
            className={`rounded-2xl border ${sec.borderColor} bg-[#faf9f6] overflow-hidden transition-all`}
          >
            <div
              role="button"
              tabIndex={0}
              onClick={() => toggleShiftSection(sec.key)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggleShiftSection(sec.key);
                }
              }}
              aria-expanded={isOpen}
              className="px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-black/[0.02] transition-colors select-none"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className={`text-xs sm:text-sm font-black flex items-center gap-1.5 ${sec.textColor} tabular-nums`}>
                  <Icon size={14} /> {sec.title}
                </span>
                <span
                  className={`text-[10px] font-black px-2 py-0.5 rounded-full tabular-nums ${
                    selectedInSection > 0
                      ? 'bg-[#9aa486]/20 text-[#475437]'
                      : 'bg-white text-slate-400 border border-stone-200/80'
                  }`}
                >
                  {selectedInSection}/{sectionSlots.length}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSectionSelect(sec.startMin, sec.endMin);
                  }}
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-lg transition-all ${
                    allSelected
                      ? 'bg-white border border-stone-200/80 text-slate-500 hover:bg-stone-100'
                      : `${sec.bgColor} ${sec.textColor} hover:opacity-90`
                  }`}
                >
                  {allSelected ? '取消全選' : '全選'}
                </button>
                <ChevronDown
                  size={15}
                  className={`text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180 text-[#192039]' : ''}`}
                />
              </div>
            </div>

            {isOpen && (
              <div className="px-3.5 pb-3.5 pt-2 border-t border-stone-200/60 grid grid-cols-2 sm:grid-cols-4 gap-2">
                {sectionSlots.map((slot) => {
                  const isSelected = selectedSlots.includes(slot);
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => toggleAdminSlot(slot)}
                      className={`py-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1 tabular-nums ${
                        isSelected
                          ? 'bg-[#9aa486]/18 border-[#9aa486] text-[#192039] shadow-2xs'
                          : 'bg-white border-stone-200/80 text-slate-500 hover:border-[#e3b5a1] hover:text-[#192039]'
                      }`}
                    >
                      {isSelected && <CheckCircle size={13} className="text-[#9aa486]" />} {slot}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function ScheduleView({
  isBossOrAdmin,
  teamMembers,
  activeAdvisors,
  handleToggleAdvisor,
  scheduleAdvisorId,
  setScheduleAdvisorId,
  scheduleDate,
  setScheduleDate,
  selectedSlots,
  setSelectedSlots,
  handleSectionSelect,
  toggleAdminSlot,
  rangeStartDate,
  setRangeStartDate,
  rangeEndDate,
  setRangeEndDate,
  handleBatchAddRange,
  additionalDates,
  setAdditionalDates,
  toggleExtraDate,
  handleSaveSchedule,
  isSavingSchedule,
  handleCopyLastWeekSingleDay,
  handleCopyLastWeekFullWeek,
  advisorFutureSchedules,
  handleDeleteFullDay
}) {
  const [todayStr] = useState(() => getLocalDateStr());
  const maxScheduleDateStr = useMemo(() => addDaysYmd(todayStr, 365), [todayStr]);
  const todayMonthKey = todayStr.slice(0, 7);

  // 模式切換：以月曆排班為主、單日微調為副
  const [editorMode, setEditorMode] = useState('calendar'); // 'calendar' | 'single'
  const [viewMonthKey, setViewMonthKey] = useState(() => getLocalDateStr().slice(0, 7));
  const [overviewFilter, setOverviewFilter] = useState('month'); // 'month' | 'all'

  // 全部可折疊區皆預設收合
  const [isVisibilityOpen, setIsVisibilityOpen] = useState(false);
  const [isCustomSlotsOpen, setIsCustomSlotsOpen] = useState(false);
  const [openShiftSections, setOpenShiftSections] = useState({
    morning: false,
    afternoon: false,
    evening: false
  });
  const [isRangeImportOpen, setIsRangeImportOpen] = useState(false);
  const [isSelectedListOpen, setIsSelectedListOpen] = useState(false);

  const toggleShiftSection = (key) => {
    setOpenShiftSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const allShiftsOpen = Object.values(openShiftSections).every(Boolean);
  const toggleAllShifts = () => {
    const next = !allShiftsOpen;
    setOpenShiftSections({ morning: next, afternoon: next, evening: next });
  };

  const activeCount = useMemo(
    () => teamMembers.filter((m) => activeAdvisors.includes(m.id)).length,
    [teamMembers, activeAdvisors]
  );

  const selectedAdvisorName =
    teamMembers.find((m) => m.id === scheduleAdvisorId)?.name || '未選擇';

  const activePresetId = useMemo(() => {
    if (selectedSlots.length === 0) return 'clear';
    const matched = SHIFT_PRESETS.find((p) => slotsEqual(selectedSlots, p.slots));
    return matched ? matched.id : '';
  }, [selectedSlots]);

  const formattedSelectedRange = useMemo(
    () => (selectedSlots.length > 0 ? formatTimeSlots(selectedSlots) : ''),
    [selectedSlots]
  );

  const sectionCountsSummary = useMemo(() => {
    return SHIFT_SECTIONS.map((sec) => {
      const secSlots = getSlotsInMinuteRange(sec.startMin, sec.endMin);
      const count = secSlots.filter((s) => selectedSlots.includes(s)).length;
      return `${sec.shortLabel} ${count}/${secSlots.length}`;
    }).join(' · ');
  }, [selectedSlots]);

  const advisorScheduleMap = useMemo(() => {
    const map = new Map();
    (advisorFutureSchedules || []).forEach((s) => {
      if (s?.date && Array.isArray(s.slots) && s.slots.length > 0) {
        map.set(s.date, s.slots);
      }
    });
    return map;
  }, [advisorFutureSchedules]);

  const monthScheduledCounts = useMemo(() => {
    const counts = new Map();
    (advisorFutureSchedules || []).forEach((s) => {
      if (s?.date && s.date.length >= 7) {
        const key = s.date.slice(0, 7);
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    });
    return counts;
  }, [advisorFutureSchedules]);

  const monthOptions = useMemo(
    () => buildMonthOptions(todayStr, maxScheduleDateStr),
    [todayStr, maxScheduleDateStr]
  );

  const currentMonthIndex = useMemo(() => {
    const idx = monthOptions.findIndex((opt) => opt.key === viewMonthKey);
    return idx >= 0 ? idx : 0;
  }, [monthOptions, viewMonthKey]);

  const activeMonthObj = monthOptions[currentMonthIndex] || monthOptions[0];
  const activeMonthScheduledCount = monthScheduledCounts.get(activeMonthObj.key) || 0;

  const monthCells = useMemo(
    () => buildMonthGrid(activeMonthObj.year, activeMonthObj.month, todayStr, maxScheduleDateStr),
    [activeMonthObj.year, activeMonthObj.month, todayStr, maxScheduleDateStr]
  );

  const selectableMonthDates = useMemo(
    () => monthCells.filter((c) => c && !c.isDisabled).map((c) => c.dateStr),
    [monthCells]
  );

  const monthWeekdayDates = useMemo(
    () =>
      monthCells
        .filter((c) => c && !c.isDisabled && c.dayOfWeek >= 1 && c.dayOfWeek <= 5)
        .map((c) => c.dateStr),
    [monthCells]
  );

  const monthWeekendDates = useMemo(
    () =>
      monthCells
        .filter((c) => c && !c.isDisabled && (c.dayOfWeek === 0 || c.dayOfWeek === 6))
        .map((c) => c.dateStr),
    [monthCells]
  );

  const monthUnscheduledDates = useMemo(
    () => selectableMonthDates.filter((d) => !advisorScheduleMap.has(d)),
    [selectableMonthDates, advisorScheduleMap]
  );

  const displayedOverviewSchedules = useMemo(() => {
    const list = advisorFutureSchedules || [];
    if (overviewFilter === 'month') {
      return list.filter((s) => s.date.startsWith(activeMonthObj.key));
    }
    return list;
  }, [advisorFutureSchedules, overviewFilter, activeMonthObj.key]);

  const selectedMonthSpanCount = useMemo(
    () => new Set((additionalDates || []).map((d) => d.slice(0, 7))).size,
    [additionalDates]
  );

  const selectedDateSet = useMemo(() => new Set(additionalDates || []), [additionalDates]);

  const singleDayInfo = useMemo(
    () => (scheduleDate ? getDayLabel(scheduleDate) : null),
    [scheduleDate]
  );

  const applyPreset = (slots) => {
    if (typeof setSelectedSlots === 'function') {
      setSelectedSlots([...slots]);
    }
  };

  const handleSwitchMode = (nextMode) => {
    setEditorMode(nextMode);
    if (nextMode === 'single') {
      const targetDate =
        scheduleDate && scheduleDate >= todayStr && scheduleDate <= maxScheduleDateStr
          ? scheduleDate
          : todayStr;
      setScheduleDate(targetDate);
      setViewMonthKey(targetDate.slice(0, 7));
    }
  };

  const handleOpenSingleDay = (dateStr) => {
    if (!dateStr) return;
    setScheduleDate(dateStr);
    setViewMonthKey(dateStr.slice(0, 7));
    setEditorMode('single');
  };

  const handleStepMonth = (delta) => {
    const nextIdx = Math.max(0, Math.min(monthOptions.length - 1, currentMonthIndex + delta));
    setViewMonthKey(monthOptions[nextIdx].key);
  };

  const toggleDateGroup = (targetDates) => {
    if (!Array.isArray(targetDates) || targetDates.length === 0) return;
    setAdditionalDates((prev) => {
      const allSelected = targetDates.every((d) => prev.includes(d));
      if (allSelected) {
        return prev.filter((d) => !targetDates.includes(d));
      }
      return Array.from(new Set([...prev, ...targetDates])).sort();
    });
  };

  const handleToggleWeekdayColumn = (dayOfWeek) => {
    const colDates = monthCells
      .filter((c) => c && !c.isDisabled && c.dayOfWeek === dayOfWeek)
      .map((c) => c.dateStr);
    toggleDateGroup(colDates);
  };

  const handleToggleMonthGroup = (groupType) => {
    if (groupType === 'weekday') {
      toggleDateGroup(monthWeekdayDates);
    } else if (groupType === 'weekend') {
      toggleDateGroup(monthWeekendDates);
    } else if (groupType === 'unscheduled') {
      toggleDateGroup(monthUnscheduledDates);
    }
  };

  const allWeekdaysSelected =
    monthWeekdayDates.length > 0 && monthWeekdayDates.every((d) => selectedDateSet.has(d));
  const allWeekendsSelected =
    monthWeekendDates.length > 0 && monthWeekendDates.every((d) => selectedDateSet.has(d));
  const allUnscheduledSelected =
    monthUnscheduledDates.length > 0 && monthUnscheduledDates.every((d) => selectedDateSet.has(d));

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 p-4 sm:p-6 animate-fade-up">
      {/* 左側：月曆優先排班工作台 */}
      <div className="xl:col-span-7 bg-white p-4 sm:p-6 rounded-2xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] border border-stone-200/80 flex flex-col gap-4">
        {/* 1. 顧問前台顯示狀態（預設收合） */}
        {isBossOrAdmin && (
          <div className="rounded-2xl border border-stone-200/80 bg-[#faf9f6] overflow-hidden">
            <button
              type="button"
              onClick={() => setIsVisibilityOpen((prev) => !prev)}
              aria-expanded={isVisibilityOpen}
              className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-black/[0.02] transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-white border border-stone-200/80 flex items-center justify-center shrink-0">
                  <Users size={15} className="text-[#9aa486]" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black text-[#192039] truncate">
                    顧問前台顯示狀態
                  </div>
                  <div className="text-[11px] font-bold text-slate-500 tabular-nums">
                    已開放預約 {activeCount} / {teamMembers.length} 位
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 shrink-0">
                <span>{isVisibilityOpen ? '收合' : '調整'}</span>
                <ChevronDown
                  size={15}
                  className={`transition-transform duration-200 ${isVisibilityOpen ? 'rotate-180 text-[#192039]' : ''}`}
                />
              </span>
            </button>

            {isVisibilityOpen && (
              <div className="px-4 pb-4 pt-2 border-t border-stone-200/70 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {teamMembers.map((m) => {
                  const isActive = activeAdvisors.includes(m.id);
                  return (
                    <div
                      key={m.id}
                      className="flex items-center justify-between bg-white px-3.5 py-2.5 rounded-xl border border-stone-200/80"
                    >
                      <span className="text-xs font-bold text-[#192039] truncate">{m.name}</span>
                      <button
                        type="button"
                        onClick={() => handleToggleAdvisor(m.id)}
                        className={`relative w-10 h-5 rounded-full transition-colors flex items-center px-0.5 shrink-0 ${
                          isActive ? 'bg-[#9aa486]' : 'bg-stone-300'
                        }`}
                        aria-label={`切換 ${m.name} 前台顯示狀態`}
                      >
                        <div
                          className={`w-4 h-4 bg-white rounded-full transition-transform shadow-sm ${
                            isActive ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 2. 顧問選擇 ＋ 主／副模式切換列 */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <select
            value={scheduleAdvisorId}
            onChange={(e) => setScheduleAdvisorId(e.target.value)}
            aria-label="選擇排班顧問"
            className="flex-1 px-3.5 py-2.5 bg-[#faf9f6] border border-stone-200/85 rounded-xl font-bold text-sm text-[#192039] outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039]"
          >
            {teamMembers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>

          <div className="inline-flex bg-stone-200/70 p-1 rounded-xl border border-stone-200/80 shrink-0">
            <button
              type="button"
              onClick={() => handleSwitchMode('calendar')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-black transition-all ${
                editorMode === 'calendar'
                  ? 'bg-[#192039] text-[#e3b5a1] shadow-xs'
                  : 'text-slate-600 hover:text-[#192039]'
              }`}
            >
              <Calendar size={13} />
              <span>日曆排班</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('single')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-black transition-all ${
                editorMode === 'single'
                  ? 'bg-[#192039] text-[#e3b5a1] shadow-xs'
                  : 'text-slate-600 hover:text-[#192039]'
              }`}
            >
              <Pencil size={13} />
              <span>單日微調</span>
            </button>
          </div>
        </div>

        {/* 3. 主模式：月曆排班（一年內任意月份） */}
        {editorMode === 'calendar' ? (
          <>
            {/* 步驟一：選擇要套用的班型 */}
            <div className="rounded-2xl border border-[#e3b5a1]/50 bg-gradient-to-br from-[#faf8f4] to-[#f6f5f0] p-3.5 sm:p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black text-[#192039] inline-flex items-center gap-1.5">
                  <Sparkles size={13} className="text-[#8e5b46]" />
                  步驟一 · 選擇要套用的班型
                </span>
                <span className="text-[11px] font-bold text-[#556045] bg-white border border-stone-200/80 px-2.5 py-0.5 rounded-full tabular-nums">
                  {selectedSlots.length > 0 ? `已選 ${selectedSlots.length} 格時段` : '休假 / 清空模式'}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {SHIFT_PRESETS.map((preset) => {
                  const isMatch = activePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.slots)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-all active:scale-[0.98] ${
                        isMatch
                          ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] shadow-xs'
                          : 'bg-white text-[#192039] border-stone-200/90 hover:border-[#e3b5a1]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => applyPreset([])}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-all active:scale-[0.98] ${
                    selectedSlots.length === 0
                      ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                      : 'bg-rose-50 hover:bg-rose-100 text-rose-600 border-rose-200/80'
                  }`}
                >
                  休假 / 清空
                </button>
              </div>

              <p className="text-[11px] font-semibold text-slate-500 tabular-nums leading-relaxed">
                {formattedSelectedRange
                  ? `套用時段：${formattedSelectedRange}`
                  : '目前已選「休假 / 清空」模式 — 儲存時將清除勾選日期的既有班表'}
              </p>

              {/* 加班／自訂半小時微調（預設收合） */}
              <div className="rounded-xl border border-stone-200/80 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => setIsCustomSlotsOpen((prev) => !prev)}
                  aria-expanded={isCustomSlotsOpen}
                  className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-black/[0.015] transition-colors"
                >
                  <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-[11px] font-black text-[#192039]">
                      加班／自訂半小時時段微調
                    </span>
                    <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                      {sectionCountsSummary}
                    </span>
                  </div>
                  <ChevronDown
                    size={14}
                    className={`text-slate-400 shrink-0 transition-transform duration-200 ${
                      isCustomSlotsOpen ? 'rotate-180 text-[#192039]' : ''
                    }`}
                  />
                </button>

                {isCustomSlotsOpen && (
                  <div className="px-3 pb-3 pt-2 border-t border-stone-200/70">
                    <ShiftSectionsAccordion
                      selectedSlots={selectedSlots}
                      openShiftSections={openShiftSections}
                      toggleShiftSection={toggleShiftSection}
                      allShiftsOpen={allShiftsOpen}
                      toggleAllShifts={toggleAllShifts}
                      handleSectionSelect={handleSectionSelect}
                      toggleAdminSlot={toggleAdminSlot}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* 步驟二：月曆排班主視圖（一年內任意月份） */}
            <div className="rounded-2xl border border-stone-200/85 bg-[#faf9f6] p-3 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black text-[#192039] inline-flex items-center gap-1.5">
                  <Calendar size={13} className="text-[#8e5b46]" />
                  步驟二 · 月曆排班（一年內任意月份）
                </span>
                <span className="text-[11px] font-bold text-[#475437] bg-[#9aa486]/18 px-2.5 py-0.5 rounded-full tabular-nums">
                  本月已排 {activeMonthScheduledCount} 天
                </span>
              </div>

              {/* 月份切換列 */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-stone-200/85 rounded-xl p-1.5">
                <button
                  type="button"
                  onClick={() => handleStepMonth(-1)}
                  disabled={currentMonthIndex <= 0}
                  aria-label="上一個月"
                  className="w-8 h-8 rounded-lg border border-stone-200/80 bg-[#faf9f6] hover:bg-[#e3b5a1]/25 text-[#192039] flex items-center justify-center transition-colors disabled:opacity-35 disabled:cursor-not-allowed shrink-0"
                >
                  <ChevronLeft size={16} />
                </button>

                <div className="flex-1 flex items-center justify-center gap-2 min-w-0">
                  <select
                    value={activeMonthObj.key}
                    onChange={(e) => setViewMonthKey(e.target.value)}
                    aria-label="選擇排班月份"
                    className="bg-transparent font-black text-xs sm:text-sm text-[#192039] outline-none cursor-pointer tabular-nums text-center max-w-full"
                  >
                    {monthOptions.map((opt) => {
                      const count = monthScheduledCounts.get(opt.key) || 0;
                      return (
                        <option key={opt.key} value={opt.key}>
                          {opt.label}（已排 {count} 天）
                        </option>
                      );
                    })}
                  </select>

                  {activeMonthObj.key !== todayMonthKey && (
                    <button
                      type="button"
                      onClick={() => setViewMonthKey(todayMonthKey)}
                      className="px-2 py-0.5 rounded-md bg-[#faf6f1] border border-[#e3b5a1]/60 text-[10px] font-black text-[#7c5340] hover:bg-[#e3b5a1]/25 transition-colors shrink-0"
                    >
                      回到本月
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleStepMonth(1)}
                  disabled={currentMonthIndex >= monthOptions.length - 1}
                  aria-label="下一個月"
                  className="w-8 h-8 rounded-lg border border-stone-200/80 bg-[#faf9f6] hover:bg-[#e3b5a1]/25 text-[#192039] flex items-center justify-center transition-colors disabled:opacity-35 disabled:cursor-not-allowed shrink-0"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              {/* 快速圈選工具列 */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleToggleMonthGroup('weekday')}
                  disabled={monthWeekdayDates.length === 0}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all disabled:opacity-40 ${
                    allWeekdaysSelected
                      ? 'bg-[#192039] text-[#e3b5a1] border-[#192039]'
                      : 'bg-white text-[#192039] border-stone-200/90 hover:border-[#9aa486]'
                  }`}
                >
                  {allWeekdaysSelected ? '取消本月平日' : '選本月平日'}
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleMonthGroup('weekend')}
                  disabled={monthWeekendDates.length === 0}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all disabled:opacity-40 ${
                    allWeekendsSelected
                      ? 'bg-[#192039] text-[#e3b5a1] border-[#192039]'
                      : 'bg-white text-[#8e5b46] border-[#e3b5a1]/50 hover:border-[#e3b5a1]'
                  }`}
                >
                  {allWeekendsSelected ? '取消本月週末' : '選本月週末'}
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleMonthGroup('unscheduled')}
                  disabled={monthUnscheduledDates.length === 0}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all disabled:opacity-40 ${
                    allUnscheduledSelected
                      ? 'bg-[#192039] text-[#e3b5a1] border-[#192039]'
                      : 'bg-white text-[#556045] border-[#9aa486]/50 hover:border-[#9aa486]'
                  }`}
                >
                  {allUnscheduledSelected ? '取消本月未排' : '選本月未排'}
                </button>
                {additionalDates.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setAdditionalDates([])}
                    className="ml-auto px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/80 transition-colors tabular-nums"
                  >
                    清空已選 ({additionalDates.length})
                  </button>
                )}
              </div>

              {/* 7 欄星期標題列（週日為首，點擊可整欄全選／取消） */}
              <div className="space-y-1.5">
                <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                  {WEEKDAY_HEADERS.map((label, dayIdx) => {
                    const isWeekend = dayIdx === 0 || dayIdx === 6;
                    const colDates = monthCells
                      .filter((c) => c && !c.isDisabled && c.dayOfWeek === dayIdx)
                      .map((c) => c.dateStr);
                    const colAllSelected =
                      colDates.length > 0 && colDates.every((d) => selectedDateSet.has(d));
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => handleToggleWeekdayColumn(dayIdx)}
                        disabled={colDates.length === 0}
                        title={
                          colDates.length === 0
                            ? '此月該欄無可選日期'
                            : colAllSelected
                              ? `取消全選本月所有週${label}`
                              : `一鍵全選本月所有週${label}`
                        }
                        className={`py-1.5 rounded-lg text-[11px] font-black text-center transition-all border disabled:opacity-35 disabled:cursor-not-allowed ${
                          colAllSelected
                            ? 'bg-[#192039] text-[#e3b5a1] border-[#192039]'
                            : isWeekend
                              ? 'bg-[#faf6f1] text-[#8e5b46] border-[#e3b5a1]/45 hover:border-[#e3b5a1]'
                              : 'bg-white text-[#192039] border-stone-200/80 hover:border-[#9aa486]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                {/* 7 欄月曆格 */}
                <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                  {monthCells.map((cell, idx) => {
                    if (!cell) {
                      return (
                        <div
                          key={`blank-${idx}`}
                          aria-hidden="true"
                          className="min-h-[54px] sm:min-h-[60px] rounded-xl bg-stone-100/50"
                        />
                      );
                    }
                    const isSelected = selectedDateSet.has(cell.dateStr);
                    const isWeekend = cell.dayOfWeek === 0 || cell.dayOfWeek === 6;
                    const existingSlots = advisorScheduleMap.get(cell.dateStr);
                    const shiftBadge = getShiftBadge(existingSlots);
                    const cellTitle = cell.isDisabled
                      ? `${cell.dateStr} 週${WEEKDAY_HEADERS[cell.dayOfWeek]}（超出可排班範圍）`
                      : existingSlots
                        ? `${cell.dateStr} 週${WEEKDAY_HEADERS[cell.dayOfWeek]}・目前：${formatTimeSlots(existingSlots)}`
                        : `${cell.dateStr} 週${WEEKDAY_HEADERS[cell.dayOfWeek]}・目前未排班／休假`;

                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        onClick={() => toggleExtraDate(cell.dateStr)}
                        disabled={cell.isDisabled}
                        title={cellTitle}
                        aria-label={cellTitle}
                        aria-pressed={isSelected}
                        className={`min-h-[54px] sm:min-h-[60px] p-1.5 rounded-xl border flex flex-col items-stretch justify-between transition-all tabular-nums ${
                          cell.isDisabled
                            ? 'bg-stone-100/65 border-stone-200/50 text-stone-300 cursor-not-allowed'
                            : isSelected
                              ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] ring-2 ring-[#e3b5a1]/70 shadow-xs active:scale-[0.97]'
                              : isWeekend
                                ? 'bg-[#faf6f1] border-stone-200/85 text-[#8e5b46] hover:border-[#e3b5a1] active:scale-[0.97]'
                                : 'bg-white border-stone-200/85 text-[#192039] hover:border-[#9aa486] active:scale-[0.97]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-0.5 leading-none">
                          <span className="text-xs sm:text-sm font-black">{cell.day}</span>
                          {cell.isToday && (
                            <span
                              className={`text-[9px] font-black px-1 py-0.5 rounded leading-none ${
                                isSelected
                                  ? 'bg-[#e3b5a1] text-[#192039]'
                                  : 'bg-[#e3b5a1]/35 text-[#7c5340]'
                              }`}
                            >
                              今
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-center mt-auto">
                          {cell.isDisabled ? (
                            <span className="text-[9px] font-bold text-stone-300 leading-none">—</span>
                          ) : shiftBadge ? (
                            <span
                              className={`w-full text-center text-[9px] sm:text-[10px] font-black px-0.5 py-0.5 rounded-md leading-tight truncate ${
                                isSelected
                                  ? 'bg-[#e3b5a1]/25 text-[#e3b5a1]'
                                  : shiftBadge.className
                              }`}
                            >
                              {shiftBadge.label}
                            </span>
                          ) : (
                            <span
                              className={`text-[9px] sm:text-[10px] font-bold leading-none ${
                                isSelected ? 'text-[#e3b5a1]/70' : 'text-slate-300'
                              }`}
                            >
                              休
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <p className="text-[10px] font-bold text-slate-400 text-center sm:text-left leading-relaxed">
                已排班顯示班型／時數 · 休＝未排班 · 點星期標題可整欄全選，支援跨月累計勾選
              </p>
            </div>

            {/* 已選日期明細（有勾選時顯示，預設收合） */}
            {additionalDates.length > 0 && (
              <div className="rounded-2xl border border-[#192039]/20 bg-[#faf9f6] overflow-hidden">
                <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setIsSelectedListOpen((prev) => !prev)}
                    aria-expanded={isSelectedListOpen}
                    className="flex-1 flex items-center gap-2 text-left min-w-0"
                  >
                    <span className="text-xs font-black text-[#192039] tabular-nums">
                      已勾選 {additionalDates.length} 天
                      {selectedMonthSpanCount > 1 && (
                        <span className="ml-1.5 text-[11px] font-bold text-[#8e5b46]">
                          · 橫跨 {selectedMonthSpanCount} 個月
                        </span>
                      )}
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-slate-400 shrink-0">
                      <span>{isSelectedListOpen ? '收合' : '展開明細'}</span>
                      <ChevronDown
                        size={14}
                        className={`transition-transform duration-200 ${
                          isSelectedListOpen ? 'rotate-180 text-[#192039]' : ''
                        }`}
                      />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdditionalDates([])}
                    className="text-[11px] font-bold text-rose-500 hover:underline shrink-0"
                  >
                    全部清空
                  </button>
                </div>

                {isSelectedListOpen && (
                  <div className="px-4 pb-3 pt-2 border-t border-stone-200/70 flex flex-wrap gap-1.5 max-h-40 overflow-y-auto custom-scrollbar">
                    {additionalDates.map((d) => (
                      <span
                        key={d}
                        className="bg-white border border-stone-200/80 text-[#192039] px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 tabular-nums"
                      >
                        {d}
                        <button
                          type="button"
                          onClick={() => setAdditionalDates(additionalDates.filter((x) => x !== d))}
                          className="text-rose-400 hover:text-rose-600"
                          aria-label={`移除 ${d}`}
                        >
                          <X size={11} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 日期區間快速選取（預設收合） */}
            <div className="rounded-2xl border border-stone-200/80 bg-[#faf9f6] overflow-hidden">
              <button
                type="button"
                onClick={() => setIsRangeImportOpen((prev) => !prev)}
                aria-expanded={isRangeImportOpen}
                className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-black/[0.02] transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-xs font-black text-[#192039]">日期區間快速選取（選填）</div>
                  <div className="text-[11px] font-bold text-slate-400">
                    一次圈選連假或整段期間（今日起一年內）
                  </div>
                </div>
                <ChevronDown
                  size={15}
                  className={`text-slate-400 shrink-0 transition-transform duration-200 ${
                    isRangeImportOpen ? 'rotate-180 text-[#192039]' : ''
                  }`}
                />
              </button>

              {isRangeImportOpen && (
                <div className="px-4 pb-3.5 pt-2.5 border-t border-stone-200/70 flex flex-col sm:flex-row gap-2">
                  <div className="flex flex-1 gap-2">
                    <input
                      type="date"
                      value={rangeStartDate}
                      onChange={(e) => setRangeStartDate(e.target.value)}
                      min={todayStr}
                      max={maxScheduleDateStr}
                      aria-label="區間開始日期"
                      className="px-3 py-2 bg-white border border-stone-200/80 rounded-xl text-xs font-bold text-[#192039] focus:ring-2 focus:ring-[#e3b5a1]/60 outline-none w-full tabular-nums"
                    />
                    <input
                      type="date"
                      value={rangeEndDate}
                      onChange={(e) => setRangeEndDate(e.target.value)}
                      min={rangeStartDate || todayStr}
                      max={maxScheduleDateStr}
                      aria-label="區間結束日期"
                      className="px-3 py-2 bg-white border border-stone-200/80 rounded-xl text-xs font-bold text-[#192039] focus:ring-2 focus:ring-[#e3b5a1]/60 outline-none w-full tabular-nums"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleBatchAddRange}
                    className="bg-[#e3b5a1] hover:bg-[#d8a58f] text-[#192039] px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1 shadow-xs whitespace-nowrap"
                  >
                    <Plus size={14} /> 加入選取
                  </button>
                </div>
              )}
            </div>

            {/* 主模式儲存按鈕 */}
            <button
              type="button"
              onClick={() => handleSaveSchedule(additionalDates)}
              disabled={isSavingSchedule || !scheduleAdvisorId || additionalDates.length === 0}
              className="mt-auto w-full bg-gradient-to-b from-[#192039] to-[#12182b] hover:from-[#232d48] hover:to-[#192039] disabled:opacity-55 text-[#e3b5a1] font-black py-3.5 rounded-xl transition-all shadow-md border border-[#e3b5a1]/25 tracking-wide flex justify-center items-center gap-2 text-sm tabular-nums"
            >
              <CheckCircle size={17} />
              <span>
                {isSavingSchedule
                  ? '儲存排班中...'
                  : additionalDates.length === 0
                    ? '請先在月曆上點選日期'
                    : selectedSlots.length === 0
                      ? `將這 ${additionalDates.length} 天設為休假（清除班表）`
                      : `套用並儲存這 ${additionalDates.length} 天的排班（${selectedSlots.length} 格時段）`}
              </span>
            </button>
          </>
        ) : (
          /* 4. 副模式：單日微調 */
          <>
            <div className="space-y-2.5 rounded-2xl border border-stone-200/80 bg-[#faf9f6] p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-[#192039] inline-flex items-center gap-1.5">
                  <Pencil size={13} className="text-[#8e5b46]" />
                  單日精細微調
                </span>
                {singleDayInfo?.weekday && (
                  <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-white border border-stone-200/80 text-[#7c5340]">
                    週{singleDayInfo.weekday}
                  </span>
                )}
              </div>

              <input
                type="date"
                value={scheduleDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setScheduleDate(val);
                  if (val && val.length >= 7) {
                    setViewMonthKey(val.slice(0, 7));
                  }
                }}
                min={todayStr}
                max={maxScheduleDateStr}
                aria-label="選擇單日微調日期"
                className="w-full px-3.5 py-2.5 bg-white border border-stone-200/85 rounded-xl font-bold text-sm text-[#192039] outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039] tabular-nums"
              />

              {(handleCopyLastWeekSingleDay || handleCopyLastWeekFullWeek) && (
                <div className="flex flex-wrap gap-2">
                  {handleCopyLastWeekSingleDay && (
                    <button
                      type="button"
                      onClick={handleCopyLastWeekSingleDay}
                      disabled={isSavingSchedule || !scheduleDate || !scheduleAdvisorId}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#faf6f1] hover:bg-[#e3b5a1]/25 border border-[#e3b5a1]/60 text-[#7c5340] text-xs font-bold transition-colors disabled:opacity-50"
                    >
                      <Copy size={12} /> 複製上週同日
                    </button>
                  )}
                  {handleCopyLastWeekFullWeek && (
                    <button
                      type="button"
                      onClick={handleCopyLastWeekFullWeek}
                      disabled={isSavingSchedule || !scheduleDate || !scheduleAdvisorId}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#192039] hover:bg-[#232d48] text-[#e3b5a1] text-xs font-bold transition-colors shadow-xs disabled:opacity-50"
                    >
                      <Calendar size={12} /> 一鍵複製上週 7 天
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[#e3b5a1]/50 bg-gradient-to-br from-[#faf8f4] to-[#f6f5f0] p-3.5 sm:p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black text-[#192039] inline-flex items-center gap-1.5">
                  <Sparkles size={13} className="text-[#8e5b46]" />
                  常用班型一鍵套用
                </span>
                <span className="text-[11px] font-bold text-[#556045] bg-white border border-stone-200/80 px-2.5 py-0.5 rounded-full tabular-nums">
                  {selectedSlots.length > 0 ? `已選 ${selectedSlots.length} 格` : '休假 / 未排班'}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {SHIFT_PRESETS.map((preset) => {
                  const isMatch = activePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.slots)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-all active:scale-[0.98] ${
                        isMatch
                          ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] shadow-xs'
                          : 'bg-white text-[#192039] border-stone-200/90 hover:border-[#e3b5a1]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => applyPreset([])}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-all ${
                    selectedSlots.length === 0
                      ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                      : 'bg-rose-50 hover:bg-rose-100 text-rose-600 border-rose-200/80'
                  }`}
                >
                  清空
                </button>
              </div>

              <p className="text-[11px] font-semibold text-slate-500 tabular-nums leading-relaxed">
                {formattedSelectedRange
                  ? `目前時段：${formattedSelectedRange}`
                  : '目前尚未選擇時段（直接儲存將清除此日班表）'}
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-black text-slate-500 px-0.5">細項時段微調</div>
              <ShiftSectionsAccordion
                selectedSlots={selectedSlots}
                openShiftSections={openShiftSections}
                toggleShiftSection={toggleShiftSection}
                allShiftsOpen={allShiftsOpen}
                toggleAllShifts={toggleAllShifts}
                handleSectionSelect={handleSectionSelect}
                toggleAdminSlot={toggleAdminSlot}
              />
            </div>

            {/* 副模式儲存按鈕 */}
            <button
              type="button"
              onClick={() => handleSaveSchedule([scheduleDate])}
              disabled={isSavingSchedule || !scheduleDate || !scheduleAdvisorId}
              className="mt-auto w-full bg-gradient-to-b from-[#192039] to-[#12182b] hover:from-[#232d48] hover:to-[#192039] disabled:opacity-55 text-[#e3b5a1] font-black py-3.5 rounded-xl transition-all shadow-md border border-[#e3b5a1]/25 tracking-wide flex justify-center items-center gap-2 text-sm tabular-nums"
            >
              <CheckCircle size={17} />
              <span>
                {isSavingSchedule
                  ? '儲存排班中...'
                  : selectedSlots.length === 0
                    ? '將此日設為休假（清除班表）'
                    : `儲存 ${scheduleDate} 排班（${selectedSlots.length} 格時段）`}
              </span>
            </button>
          </>
        )}
      </div>

      {/* 右側：班表總覽（點擊任一日期直接進入單日微調） */}
      <div className="xl:col-span-5 bg-[#f6f5f0] rounded-2xl border border-stone-200/80 p-4 sm:p-5 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.06)] flex flex-col max-h-[760px]">
        <div className="space-y-3 mb-3.5 border-b border-stone-200/80 pb-3">
          <div className="flex items-center gap-2 min-w-0">
            <List size={17} className="text-[#8e5b46] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black text-[#192039] truncate">
                班表總覽（{selectedAdvisorName}）
              </h3>
              <p className="text-[11px] font-semibold text-slate-400">
                點擊任一日期直接進入單日微調
              </p>
            </div>
          </div>

          <div className="inline-flex w-full bg-stone-200/75 p-1 rounded-xl border border-stone-200/80">
            <button
              type="button"
              onClick={() => setOverviewFilter('month')}
              className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-black transition-all tabular-nums ${
                overviewFilter === 'month'
                  ? 'bg-[#192039] text-[#e3b5a1] shadow-xs'
                  : 'text-slate-600 hover:text-[#192039]'
              }`}
            >
              當月 ({activeMonthScheduledCount})
            </button>
            <button
              type="button"
              onClick={() => setOverviewFilter('all')}
              className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-black transition-all tabular-nums ${
                overviewFilter === 'all'
                  ? 'bg-[#192039] text-[#e3b5a1] shadow-xs'
                  : 'text-slate-600 hover:text-[#192039]'
              }`}
            >
              全部未來 ({advisorFutureSchedules.length})
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto pr-1 space-y-2 custom-scrollbar">
          {displayedOverviewSchedules.length === 0 ? (
            <div className="text-center text-slate-400 py-24 flex flex-col items-center">
              <Calendar size={42} className="opacity-20 mb-3" />
              <p className="font-bold text-xs">
                {overviewFilter === 'month'
                  ? `${activeMonthObj.label}尚無排班紀錄`
                  : '目前尚無未來的排班'}
              </p>
            </div>
          ) : (
            displayedOverviewSchedules.map((sched) => {
              const isEditingThisDay = editorMode === 'single' && sched.date === scheduleDate;
              const dayInfo = getDayLabel(sched.date);
              const shiftBadge = getShiftBadge(sched.slots);
              return (
                <div
                  key={sched.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleOpenSingleDay(sched.date)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleOpenSingleDay(sched.date);
                    }
                  }}
                  className={`bg-white px-3.5 py-3 rounded-xl border flex items-center justify-between gap-2.5 cursor-pointer transition-all relative overflow-hidden ${
                    isEditingThisDay
                      ? 'border-[#192039] ring-1 ring-[#e3b5a1] shadow-sm'
                      : 'border-stone-200/80 hover:border-[#e3b5a1]'
                  }`}
                >
                  <div
                    className={`absolute left-0 top-0 bottom-0 w-1 ${
                      isEditingThisDay ? 'bg-[#192039]' : 'bg-[#9aa486]'
                    }`}
                  />
                  <div className="pl-2 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-black text-[#192039] text-xs sm:text-sm tabular-nums">
                        {sched.date}
                      </span>
                      {dayInfo?.weekday && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#f6f5f0] text-slate-500">
                          週{dayInfo.weekday}
                        </span>
                      )}
                      {shiftBadge && (
                        <span
                          className={`text-[10px] font-black px-1.5 py-0.5 rounded ${shiftBadge.className}`}
                        >
                          {shiftBadge.label}
                        </span>
                      )}
                      {isEditingThisDay && (
                        <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-[#192039] text-[#e3b5a1]">
                          編輯中
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 font-medium leading-relaxed truncate mt-0.5 tabular-nums">
                      {formatTimeSlots(sched.slots)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteFullDay(sched.id, sched.date);
                    }}
                    className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#faf9f6] text-slate-400 hover:bg-rose-50 hover:text-rose-500 transition-colors border border-stone-200/80 hover:border-rose-200 shrink-0"
                    title="刪除這天的班表"
                    aria-label={`刪除 ${sched.date} 的班表`}
                  >
                    <Trash size={14} />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
