import { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle,
  ChevronDown,
  Copy,
  List,
  Moon,
  Plus,
  Sparkles,
  Sun,
  Trash,
  Users,
  X
} from 'lucide-react';
import { ALL_TIME_SLOTS, formatTimeSlots, getDayLabel, getLocalDateStr } from '../utils/shared';

const getSlotsInRange = (startH, endH) =>
  ALL_TIME_SLOTS.filter((s) => {
    const h = parseInt(s.split(':')[0], 10);
    return h >= startH && h < endH;
  });

const SHIFT_PRESETS = [
  { id: 'full', label: '全天', slots: getSlotsInRange(9, 23) },
  { id: 'morning_afternoon', label: '早+午', slots: getSlotsInRange(9, 18) },
  { id: 'afternoon_evening', label: '午+晚', slots: getSlotsInRange(14, 23) },
  { id: 'morning', label: '早班', slots: getSlotsInRange(9, 14) },
  { id: 'afternoon', label: '午班', slots: getSlotsInRange(14, 18) },
  { id: 'evening', label: '晚班', slots: getSlotsInRange(18, 23) }
];

const SHIFT_SECTIONS = [
  {
    key: 'morning',
    title: '早班 (09:00-14:00)',
    icon: Sun,
    startH: 9,
    endH: 14,
    bgColor: 'bg-[#e3b5a1]/25',
    textColor: 'text-[#8e5b46]',
    borderColor: 'border-[#e3b5a1]/50'
  },
  {
    key: 'afternoon',
    title: '午班 (14:00-18:00)',
    icon: Sun,
    startH: 14,
    endH: 18,
    bgColor: 'bg-[#9aa486]/20',
    textColor: 'text-[#556045]',
    borderColor: 'border-[#9aa486]/45'
  },
  {
    key: 'evening',
    title: '晚班 (18:00-22:30)',
    icon: Moon,
    startH: 18,
    endH: 23,
    bgColor: 'bg-[#192039]/10',
    textColor: 'text-[#192039]',
    borderColor: 'border-[#192039]/25'
  }
];

const WEEKDAY_HEADERS = ['日', '一', '二', '三', '四', '五', '六'];

const parseDateParts = (dateStr) => {
  const [y, m, d] = String(dateStr || '').split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return {
    year: y,
    month: m,
    day: d,
    dayOfWeek: dt.getDay()
  };
};

const slotsEqual = (a, b) => {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((s) => setA.has(s));
};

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
  next28Days,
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
  // 全部可折疊區皆預設收合
  const [isVisibilityOpen, setIsVisibilityOpen] = useState(false);
  const [openShiftSections, setOpenShiftSections] = useState({
    morning: false,
    afternoon: false,
    evening: false
  });
  const [isMultiDayOpen, setIsMultiDayOpen] = useState(false);
  const [multiDayTab, setMultiDayTab] = useState('calendar'); // 'calendar' | 'range'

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

  const scheduledDateSet = useMemo(
    () => new Set((advisorFutureSchedules || []).map((s) => s.date)),
    [advisorFutureSchedules]
  );

  const calendarMeta = useMemo(() => {
    if (!Array.isArray(next28Days) || next28Days.length === 0) {
      return { cells: [], monthRangeLabel: '' };
    }
    const first = parseDateParts(next28Days[0]);
    const last = parseDateParts(next28Days[next28Days.length - 1]);
    const leadingBlanks = first.dayOfWeek;
    const cells = Array.from({ length: leadingBlanks }, () => null);
    next28Days.forEach((dateStr, idx) => {
      const parts = parseDateParts(dateStr);
      cells.push({
        dateStr,
        ...parts,
        isMonthStart: idx === 0 || parts.day === 1,
        isToday: idx === 0
      });
    });
    const remainder = cells.length % 7;
    if (remainder !== 0) {
      const trailingBlanks = 7 - remainder;
      for (let i = 0; i < trailingBlanks; i += 1) {
        cells.push(null);
      }
    }
    const monthRangeLabel =
      first.month === last.month
        ? `${first.month} 月`
        : `${first.month} 月 ～ ${last.month} 月`;
    return { cells, monthRangeLabel };
  }, [next28Days]);

  const handleToggleWeekdayColumn = (dayOfWeek) => {
    const selectableDates = (next28Days || []).filter((dateStr) => {
      if (dateStr === scheduleDate) return false;
      return parseDateParts(dateStr).dayOfWeek === dayOfWeek;
    });
    if (selectableDates.length === 0) return;
    setAdditionalDates((prev) => {
      const allSelected = selectableDates.every((d) => prev.includes(d));
      if (allSelected) {
        return prev.filter((d) => !selectableDates.includes(d));
      }
      return Array.from(new Set([...prev, ...selectableDates])).sort();
    });
  };

  const applyPreset = (slots) => {
    if (typeof setSelectedSlots === 'function') {
      setSelectedSlots([...slots]);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 p-4 sm:p-6 animate-fade-up">
      {/* 左側：精簡排班工作台 */}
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

        {/* 2. 顧問、日期與複製上週快捷列 */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <select
              value={scheduleAdvisorId}
              onChange={(e) => setScheduleAdvisorId(e.target.value)}
              className="px-3.5 py-2.5 bg-[#faf9f6] border border-stone-200/85 rounded-xl font-bold text-sm text-[#192039] outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039]"
            >
              {teamMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={scheduleDate}
              onChange={(e) => setScheduleDate(e.target.value)}
              className="px-3.5 py-2.5 bg-[#faf9f6] border border-stone-200/85 rounded-xl font-bold text-sm text-[#192039] outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039] tabular-nums"
              min={getLocalDateStr()}
            />
          </div>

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

        {/* 3. 常用班型一鍵套用 */}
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
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                selectedSlots.length === 0
                  ? 'bg-stone-200/80 text-slate-600 border-stone-300'
                  : 'bg-rose-50 hover:bg-rose-100 text-rose-600 border-rose-200/80'
              }`}
            >
              清空
            </button>
          </div>

          <p className="text-[11px] font-semibold text-slate-500 tabular-nums leading-relaxed">
            {formattedSelectedRange
              ? `目前時段：${formattedSelectedRange}`
              : '目前尚未選擇時段（直接儲存將清除該日班表）'}
          </p>
        </div>

        {/* 4. 細項時段微調（早／午／晚皆預設收合） */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-black text-slate-500">細項時段微調（按需展開）</span>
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
            const sectionSlots = getSlotsInRange(sec.startH, sec.endH);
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
                        handleSectionSelect(sec.startH, sec.endH);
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

        {/* 5. 快速同步多日排班（預設收合，展開後 28 天點選／日期區間雙小頁切換） */}
        <div className="rounded-2xl border border-stone-200/85 bg-[#faf9f6] overflow-hidden">
          <button
            type="button"
            onClick={() => setIsMultiDayOpen((prev) => !prev)}
            aria-expanded={isMultiDayOpen}
            className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-black/[0.02] transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-white border border-stone-200/80 flex items-center justify-center shrink-0">
                <Copy size={14} className="text-[#8e5b46]" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-black text-[#192039]">
                  同步套用至其他日期（選填）
                </div>
                <div className="text-[11px] font-bold text-slate-500 tabular-nums">
                  {additionalDates.length > 0
                    ? `將同步套用至 ${1 + additionalDates.length} 天（含主排班日）`
                    : '目前僅儲存當日・點此展開批次多日套用'}
                </div>
              </div>
            </div>
            <ChevronDown
              size={15}
              className={`text-slate-400 shrink-0 transition-transform duration-200 ${
                isMultiDayOpen ? 'rotate-180 text-[#192039]' : ''
              }`}
            />
          </button>

          {isMultiDayOpen && (
            <div className="px-4 pb-4 pt-3 border-t border-stone-200/70 space-y-3">
              <div className="inline-flex bg-stone-200/75 p-1 rounded-xl border border-stone-200/80">
                <button
                  type="button"
                  onClick={() => setMultiDayTab('calendar')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    multiDayTab === 'calendar'
                      ? 'bg-[#192039] text-[#e3b5a1] shadow-xs'
                      : 'text-slate-600 hover:text-[#192039]'
                  }`}
                >
                  日曆點選 (28天)
                </button>
                <button
                  type="button"
                  onClick={() => setMultiDayTab('range')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    multiDayTab === 'range'
                      ? 'bg-[#192039] text-[#e3b5a1] shadow-xs'
                      : 'text-slate-600 hover:text-[#192039]'
                  }`}
                >
                  日期區間匯入
                </button>
              </div>

              {multiDayTab === 'range' ? (
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="flex flex-1 gap-2">
                    <input
                      type="date"
                      value={rangeStartDate}
                      onChange={(e) => setRangeStartDate(e.target.value)}
                      min={getLocalDateStr()}
                      className="px-3 py-2 bg-white border border-stone-200/80 rounded-xl text-xs font-bold text-[#192039] focus:ring-2 focus:ring-[#e3b5a1]/60 outline-none w-full tabular-nums"
                    />
                    <input
                      type="date"
                      value={rangeEndDate}
                      onChange={(e) => setRangeEndDate(e.target.value)}
                      min={rangeStartDate || getLocalDateStr()}
                      className="px-3 py-2 bg-white border border-stone-200/80 rounded-xl text-xs font-bold text-[#192039] focus:ring-2 focus:ring-[#e3b5a1]/60 outline-none w-full tabular-nums"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleBatchAddRange}
                    className="bg-[#e3b5a1] hover:bg-[#d8a58f] text-[#192039] px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1 shadow-xs whitespace-nowrap"
                  >
                    <Plus size={14} /> 區間全選
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl bg-white border border-stone-200/85 p-2.5 sm:p-3.5 space-y-2 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                    <span className="text-xs sm:text-sm font-black text-[#192039] tabular-nums">
                      {calendarMeta.monthRangeLabel}
                    </span>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] font-bold text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <span className="px-1 rounded bg-[#e3b5a1]/35 text-[#8e5b46] font-black">主</span>
                        主排班日
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#9aa486]" />
                        已有班表
                      </span>
                      <span className="text-slate-400">點上方星期可整欄全選</span>
                    </div>
                  </div>

                  {/* 7 欄星期標題列（點擊可整欄切換全選／取消） */}
                  <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                    {WEEKDAY_HEADERS.map((label, dayIdx) => {
                      const isWeekend = dayIdx === 0 || dayIdx === 6;
                      const colDates = (next28Days || []).filter(
                        (d) => d !== scheduleDate && parseDateParts(d).dayOfWeek === dayIdx
                      );
                      const colAllSelected =
                        colDates.length > 0 && colDates.every((d) => additionalDates.includes(d));
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => handleToggleWeekdayColumn(dayIdx)}
                          disabled={colDates.length === 0}
                          title={
                            colDates.length === 0
                              ? '此欄無可選日期'
                              : colAllSelected
                                ? `取消全選所有週${label}`
                                : `一鍵全選所有週${label}`
                          }
                          className={`py-1.5 rounded-lg text-[11px] font-black text-center transition-all border disabled:opacity-40 disabled:cursor-not-allowed ${
                            colAllSelected
                              ? 'bg-[#192039] text-[#e3b5a1] border-[#192039]'
                              : isWeekend
                                ? 'bg-[#faf6f1] text-[#8e5b46] border-[#e3b5a1]/40 hover:border-[#e3b5a1]'
                                : 'bg-[#f6f5f0] text-[#192039] border-stone-200/80 hover:border-[#9aa486]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  {/* 固定 7 欄日曆格（手機與桌機皆對齊星期欄位） */}
                  <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                    {calendarMeta.cells.map((cell, idx) => {
                      if (!cell) {
                        return (
                          <div
                            key={`blank-${idx}`}
                            aria-hidden="true"
                            className="min-h-[46px] sm:min-h-[50px] rounded-xl bg-stone-100/50"
                          />
                        );
                      }
                      const isMainDate = cell.dateStr === scheduleDate;
                      const isSelected = additionalDates.includes(cell.dateStr);
                      const isWeekend = cell.dayOfWeek === 0 || cell.dayOfWeek === 6;
                      const hasShift = scheduledDateSet.has(cell.dateStr);
                      const topLabel = cell.isMonthStart
                        ? `${cell.month}月`
                        : cell.isToday
                          ? '今'
                          : '';

                      return (
                        <button
                          key={cell.dateStr}
                          type="button"
                          onClick={() => toggleExtraDate(cell.dateStr)}
                          disabled={isMainDate}
                          aria-label={`${cell.month}月${cell.day}日 週${WEEKDAY_HEADERS[cell.dayOfWeek]}${isMainDate ? '（主排班日）' : ''}`}
                          className={`min-h-[46px] sm:min-h-[50px] py-1 px-0.5 rounded-xl border flex flex-col items-center justify-between transition-all tabular-nums ${
                            isMainDate
                              ? 'bg-[#e3b5a1]/30 border-[#e3b5a1] text-[#192039] cursor-default'
                              : isSelected
                                ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] shadow-xs active:scale-[0.97]'
                                : isWeekend
                                  ? 'bg-[#faf6f1] border-stone-200/85 text-[#8e5b46] hover:border-[#e3b5a1] active:scale-[0.97]'
                                  : 'bg-white border-stone-200/85 text-[#192039] hover:border-[#9aa486] active:scale-[0.97]'
                          }`}
                        >
                          <span
                            className={`text-[9px] font-bold leading-none h-2.5 ${
                              isSelected
                                ? 'text-[#e3b5a1]/85'
                                : cell.isMonthStart
                                  ? 'text-[#8e5b46]'
                                  : 'text-slate-400'
                            }`}
                          >
                            {topLabel}
                          </span>
                          <span className="text-xs sm:text-sm font-black leading-none">
                            {cell.day}
                          </span>
                          <span className="h-2.5 flex items-center justify-center">
                            {isMainDate ? (
                              <span className="text-[9px] font-black leading-none text-[#7c5340]">
                                主
                              </span>
                            ) : hasShift ? (
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isSelected ? 'bg-[#e3b5a1]' : 'bg-[#9aa486]'
                                }`}
                              />
                            ) : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {additionalDates.length > 0 && (
                <div className="flex flex-wrap gap-1.5 p-3 bg-white rounded-xl border border-stone-200/80">
                  <div className="text-[11px] text-[#192039] font-bold w-full flex justify-between items-center mb-0.5 tabular-nums">
                    <span>已選同步日期 ({additionalDates.length} 天)：</span>
                    <button
                      type="button"
                      onClick={() => setAdditionalDates([])}
                      className="text-rose-500 hover:underline"
                    >
                      全部清空
                    </button>
                  </div>
                  {additionalDates.map((d) => (
                    <span
                      key={d}
                      className="bg-[#faf9f6] border border-stone-200/80 text-[#192039] px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 tabular-nums"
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
        </div>

        {/* 6. 儲存按鈕 */}
        <button
          type="button"
          onClick={handleSaveSchedule}
          disabled={isSavingSchedule || !scheduleDate || !scheduleAdvisorId}
          className="mt-auto w-full bg-gradient-to-b from-[#192039] to-[#12182b] hover:from-[#232d48] hover:to-[#192039] disabled:opacity-60 text-[#e3b5a1] font-black py-3.5 rounded-xl transition-all shadow-md border border-[#e3b5a1]/25 tracking-wide flex justify-center items-center gap-2 text-sm tabular-nums"
        >
          <CheckCircle size={17} />
          <span>
            {isSavingSchedule
              ? '儲存排班中...'
              : `儲存這 ${1 + additionalDates.length} 天的排班（${selectedSlots.length} 格時段）`}
          </span>
        </button>
      </div>

      {/* 右側：精簡班表總覽（點擊直接載入左側編輯） */}
      <div className="xl:col-span-5 bg-[#f6f5f0] rounded-2xl border border-stone-200/80 p-4 sm:p-5 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.06)] flex flex-col max-h-[680px]">
        <div className="flex items-center justify-between gap-2 mb-3.5 border-b border-stone-200/80 pb-3">
          <div className="flex items-center gap-2 min-w-0">
            <List size={17} className="text-[#8e5b46] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black text-[#192039] truncate">
                班表總覽（{selectedAdvisorName}）
              </h3>
              <p className="text-[11px] font-semibold text-slate-400">
                點擊任一日期即可載入左側修改
              </p>
            </div>
          </div>
          <span className="shrink-0 text-[11px] bg-[#192039] text-[#e3b5a1] px-2.5 py-1 rounded-full font-bold tabular-nums">
            未來 {advisorFutureSchedules.length} 天
          </span>
        </div>

        <div className="flex-1 overflow-y-auto pr-1 space-y-2 custom-scrollbar">
          {advisorFutureSchedules.length === 0 ? (
            <div className="text-center text-slate-400 py-24 flex flex-col items-center">
              <Calendar size={42} className="opacity-20 mb-3" />
              <p className="font-bold text-xs">目前尚無未來的排班</p>
            </div>
          ) : (
            advisorFutureSchedules.map((sched) => {
              const isEditingThisDay = sched.date === scheduleDate;
              const dayInfo = getDayLabel(sched.date);
              return (
                <div
                  key={sched.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setScheduleDate(sched.date)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setScheduleDate(sched.date);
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
