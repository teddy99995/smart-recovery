import { showToast } from '../utils/uiFeedback';
import { useMemo } from 'react';
import { Download } from 'lucide-react';
import { ALL_TIME_SLOTS, getLocalDateStr, exportAppointmentsToIcs, normalizeContact, sortTimeSlots, getSlotStartMinutes } from '../utils/shared';
import { getAppointmentDurationMinutes, isAppointmentExtraTime } from '../utils/bookingSlots';

const SLOT_HEIGHT = 48;
const START_HOUR = 9;

export default function CalendarView({
  calViewMode,
  setCalViewMode,
  calBaseDate,
  setCalBaseDate,
  calTargetAdvisor,
  setCalTargetAdvisor,
  isBossOrAdmin,
  currentUser,
  teamMembers,
  appointments,
  schedules,
  customerByNormPhone = {},
  currentTimeLine,
  onEmptySlotClick,
  onAppointmentClick
}) {
  const canViewAllTeam =
    isBossOrAdmin !== undefined
      ? Boolean(isBossOrAdmin) || currentUser?.role === 'staff'
      : currentUser?.role === 'admin' || currentUser?.role === 'staff' || currentUser?.id === 'ted';

  const calendarDays = useMemo(() => {
    const dates = [];
    const base = new Date(calBaseDate);
    if (calViewMode === 'day') {
      dates.push(base);
    } else {
      const day = base.getDay();
      for (let i = 0; i < 7; i++) {
        const d = new Date(base);
        d.setDate(base.getDate() - day + i);
        dates.push(d);
      }
    }
    return dates;
  }, [calBaseDate, calViewMode]);

  const handleShiftDate = (delta) => {
    const next = new Date(calBaseDate);
    next.setDate(next.getDate() + delta);
    setCalBaseDate(next);
  };

  const handleExportIcs = () => {
    const todayStr = getLocalDateStr();
    const upcoming = (appointments || []).filter((a) => {
      if (!a.date || a.date < todayStr || a.status === '已取消') return false;
      if (!canViewAllTeam && currentUser?.id && a.advisorId !== currentUser.id) return false;
      if (canViewAllTeam && calTargetAdvisor && calTargetAdvisor !== 'all' && a.advisorId !== calTargetAdvisor) {
        return false;
      }
      return true;
    });
    const ok = exportAppointmentsToIcs(upcoming, `智理預約行程_${todayStr}.ics`);
    if (!ok) {
      showToast('目前沒有今日或未來的有效預約可供匯出。');
    }
  };

  return (
    <div className="space-y-4 p-4 md:p-6 animate-in fade-in h-full flex flex-col min-h-[750px]">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b border-stone-200/80 pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setCalBaseDate(new Date())}
            className="px-4 py-2 bg-white border border-stone-200/80 rounded-xl text-sm font-bold text-[#192039] hover:bg-[#f6f5f0] hover:border-[#e3b5a1] transition-colors shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)]"
          >
            今天
          </button>
          <div className="flex bg-[#f6f5f0] border border-stone-200/80 rounded-xl p-1">
            <button
              type="button"
              onClick={() => handleShiftDate(calViewMode === 'week' ? -7 : -1)}
              className="px-2.5 py-1 rounded-lg text-[#192039] hover:bg-white hover:shadow-sm transition-all font-bold"
            >
              &lt;
            </button>
            <button
              type="button"
              onClick={() => handleShiftDate(calViewMode === 'week' ? 7 : 1)}
              className="px-2.5 py-1 rounded-lg text-[#192039] hover:bg-white hover:shadow-sm transition-all font-bold"
            >
              &gt;
            </button>
          </div>
          <h3 className="text-lg font-extrabold text-[#192039] min-w-[150px] tracking-tight tabular-nums">
            {calBaseDate.toLocaleString('zh-TW', { month: 'long', year: 'numeric' })}
          </h3>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap w-full lg:w-auto">
          <button
            type="button"
            onClick={handleExportIcs}
            className="px-3.5 py-2.5 bg-white hover:bg-[#f6f5f0] border border-stone-200/80 hover:border-[#e3b5a1] rounded-xl text-xs sm:text-sm font-bold text-[#192039] flex items-center gap-1.5 transition-all shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] shrink-0"
            title="匯出含前一天自動提醒的 .ics 檔，可匯入 Google 日曆與 Apple 行事曆"
          >
            <Download size={15} className="text-[#9aa486]" />
            <span>匯出 Google/Apple 日曆</span>
          </button>
          {canViewAllTeam && (
            <select
              value={calTargetAdvisor}
              onChange={(e) => setCalTargetAdvisor(e.target.value)}
              className="p-2.5 text-sm font-bold border border-stone-200/80 rounded-xl outline-none bg-white text-[#192039] shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] focus:ring-2 focus:ring-[#e3b5a1]/60 flex-1 lg:flex-none"
            >
              <option value="all">👥 查看全團隊</option>
              {teamMembers
                .filter((m) => m.role !== 'staff')
                .map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
            </select>
          )}
          <div className="flex bg-[#f6f5f0] border border-stone-200/80 rounded-xl p-1 shrink-0">
            <button
              type="button"
              onClick={() => setCalViewMode('week')}
              className={`px-4 py-1.5 rounded-lg text-sm font-bold transition-all ${
                calViewMode === 'week'
                  ? 'bg-[#192039] shadow-sm text-[#e3b5a1]'
                  : 'text-slate-500 hover:text-[#192039]'
              }`}
            >
              週
            </button>
            <button
              type="button"
              onClick={() => setCalViewMode('day')}
              className={`px-4 py-1.5 rounded-lg text-sm font-bold transition-all ${
                calViewMode === 'day'
                  ? 'bg-[#192039] shadow-sm text-[#e3b5a1]'
                  : 'text-slate-500 hover:text-[#192039]'
              }`}
            >
              日
            </button>
          </div>
        </div>
      </div>

      <div
        className="flex-1 overflow-auto bg-white border border-stone-200/80 rounded-2xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] custom-scrollbar relative"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        <div className="flex w-full min-w-full">
          <div className="w-14 sm:w-16 shrink-0 sticky left-0 z-30 border-r border-stone-200/80 bg-[#faf9f6]">
            <div className="h-12 border-b border-stone-200/80 sticky top-0 bg-[#faf9f6] z-40" />
            {ALL_TIME_SLOTS.map((slot, i) => {
              const startLabel = slot.split('-')[0];
              const isAfterMidnight = parseInt(startLabel.split(':')[0], 10) < 6;
              return (
                <div
                  key={i}
                  className={`relative border-b border-stone-200/50 text-right pr-1.5 sm:pr-2 text-[10px] font-bold tabular-nums ${
                    isAfterMidnight ? 'text-[#8e5b46]' : 'text-slate-400'
                  }`}
                  style={{ height: `${SLOT_HEIGHT}px` }}
                >
                  <span className="absolute -top-2.5 right-1.5 sm:right-2 bg-[#faf9f6] px-1">
                    {startLabel}
                  </span>
                </div>
              );
            })}
          </div>

          <div className={`flex-1 flex ${calViewMode === 'week' ? 'min-w-[720px]' : 'min-w-0'}`}>
            {calendarDays.map((d) => {
              const dateStr = getLocalDateStr(d);
              const todayStr = getLocalDateStr();
              const isToday = dateStr === todayStr;
              const yestDate = new Date();
              yestDate.setDate(yestDate.getDate() - 1);
              const isYesterday = dateStr === getLocalDateStr(yestDate);
              const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

              const dayAppts = appointments.filter((a) => {
                if (a.date !== dateStr || a.status === '已取消') return false;
                if (calTargetAdvisor !== 'all' && a.advisorId !== calTargetAdvisor) return false;
                return true;
              });

              // Compute side-by-side columns for overlapping appointments
              const positionedAppts = (() => {
                const items = dayAppts
                  .filter((a) => Array.isArray(a.timeSlots) && a.timeSlots.length > 0)
                  .map((appt) => {
                    const sortedSlots = sortTimeSlots(appt.timeSlots);
                    const startMin = getSlotStartMinutes(sortedSlots[0]);
                    const startIdx = Math.max(0, Math.round((startMin - START_HOUR * 60) / 30));
                    const endIdx = startIdx + sortedSlots.length;
                    return { appt, sortedSlots, startIdx, endIdx };
                  })
                  .sort((a, b) => a.startIdx - b.startIdx || b.endIdx - a.endIdx);

                const colEnds = [];
                items.forEach((item) => {
                  let col = colEnds.findIndex((end) => end <= item.startIdx);
                  if (col === -1) {
                    col = colEnds.length;
                    colEnds.push(item.endIdx);
                  } else {
                    colEnds[col] = item.endIdx;
                  }
                  item.colIdx = col;
                });

                items.forEach((item) => {
                  let maxCol = item.colIdx + 1;
                  items.forEach((other) => {
                    if (other.startIdx < item.endIdx && other.endIdx > item.startIdx) {
                      maxCol = Math.max(maxCol, other.colIdx + 1);
                    }
                  });
                  item.colCount = maxCol;
                });

                return items;
              })();

              const nowHour = currentTimeLine.getHours();
              const nowMin = currentTimeLine.getMinutes();
              const showNowOnToday = isToday && nowHour >= START_HOUR;
              const showNowOnYesterday = isYesterday && (nowHour < 1 || (nowHour === 1 && nowMin <= 30));
              const showNowLine = showNowOnToday || showNowOnYesterday;
              const nowTop = showNowOnYesterday
                ? ((nowHour + 24 - START_HOUR) * 2 + nowMin / 30) * SLOT_HEIGHT
                : ((nowHour - START_HOUR) * 2 + nowMin / 30) * SLOT_HEIGHT;

              return (
                <div
                  key={dateStr}
                  className="flex-1 min-w-0 border-r border-stone-200/80 last:border-r-0 relative"
                >
                  <div
                    className={`h-12 border-b border-stone-200/80 flex flex-col items-center justify-center sticky top-0 backdrop-blur z-20 ${
                      isToday ? 'bg-[#f6f5f0]/95 text-[#192039]' : 'bg-white/95 text-slate-500'
                    }`}
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wider">
                      {dayNames[d.getDay()]}
                    </span>
                    <span
                      className={`text-[14px] font-extrabold tabular-nums mt-0.5 ${
                        isToday
                          ? 'bg-[#192039] text-[#e3b5a1] w-7 h-7 rounded-full flex items-center justify-center shadow-sm'
                          : 'text-[#192039]'
                      }`}
                    >
                      {d.getDate()}
                    </span>
                  </div>

                  <div className="relative w-full">
                    {ALL_TIME_SLOTS.map((slot) => {
                      const isWorking = schedules.some(
                        (s) =>
                          s.date === dateStr &&
                          (calTargetAdvisor === 'all' || s.advisorId === calTargetAdvisor) &&
                          Array.isArray(s.slots) &&
                          s.slots.includes(slot)
                      );
                      return (
                        <div
                          key={slot}
                          onClick={() => onEmptySlotClick(dateStr, slot)}
                          className={`border-b border-stone-200/50 cursor-pointer hover:bg-[#e3b5a1]/15 transition-colors ${
                            isWorking ? 'bg-[#9aa486]/[0.08]' : ''
                          }`}
                          style={{ height: `${SLOT_HEIGHT}px` }}
                        />
                      );
                    })}

                    {positionedAppts.map(({ appt, sortedSlots, startIdx, colIdx, colCount }) => {
                      const top = startIdx * SLOT_HEIGHT;
                      const height = sortedSlots.length * SLOT_HEIGHT;
                      const isFirstTime = appt.customerType === '首次評估';
                      const durMins = getAppointmentDurationMinutes(appt);
                      const isExtra = isAppointmentExtraTime(appt);
                      const normPhone = normalizeContact(appt.phone || '');
                      const hasIntakeDone = Boolean(
                        appt.intakeCompleted || customerByNormPhone?.[normPhone]?.signature
                      );
                      const isCheckedIn = appt.status === '已報到';
                      const widthPct = 100 / colCount;
                      const leftPct = colIdx * widthPct;

                      return (
                        <div
                          key={appt.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            onAppointmentClick(appt);
                          }}
                          title={`${appt.name} · ${appt.exactDisplayTime || ''} (${durMins}分${isExtra ? ' 含加時' : ''})${isCheckedIn ? ' (📍 已到店報到)' : ''}${hasIntakeDone ? ' (📋 已填評估表)' : ''}`}
                          className={`absolute rounded-xl p-2 text-xs shadow-sm cursor-pointer overflow-hidden border transition-all hover:shadow-md hover:z-20 ${
                            isFirstTime
                              ? 'bg-[#f6ede8] border-[#e3b5a1] text-[#192039]'
                              : 'bg-[#192039] border-[#151b2b] text-white'
                          }`}
                          style={{
                            top: `${top}px`,
                            height: `${height - 2}px`,
                            left: `calc(${leftPct}% + 2px)`,
                            width: `calc(${widthPct}% - 4px)`,
                            zIndex: 10
                          }}
                        >
                          <div className="font-bold truncate leading-tight flex items-center justify-between gap-1">
                            <span className="flex items-center gap-1 min-w-0">
                              <span className="truncate">{appt.name}</span>
                              {isCheckedIn && <span title="已到店報到">📍</span>}
                              {hasIntakeDone && <span title="已填評估表">📋</span>}
                            </span>
                            <span
                              className={`shrink-0 text-[9px] font-black px-1 py-0.5 rounded tabular-nums ${
                                isExtra
                                  ? 'bg-amber-300/90 text-[#192039]'
                                  : isFirstTime
                                    ? 'bg-[#e3b5a1]/45 text-[#7c5340]'
                                    : 'bg-white/15 text-[#e3b5a1]'
                              }`}
                            >
                              {isExtra ? `⚡${durMins}分` : `${durMins}分`}
                            </span>
                          </div>
                          <div
                            className={`text-[10px] truncate mt-0.5 font-medium ${
                              isFirstTime ? 'text-[#8e5b46]' : 'text-[#e3b5a1]'
                            }`}
                          >
                            {appt.serviceType}
                          </div>
                          {calTargetAdvisor === 'all' && (
                            <div
                              className={`mt-1 text-[9px] truncate ${
                                isFirstTime ? 'text-slate-500' : 'text-white/65'
                              }`}
                            >
                              ({appt.advisorName})
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {showNowLine && (
                      <div
                        className="absolute left-0 right-0 h-[2px] bg-rose-500 z-30 pointer-events-none"
                        style={{ top: `${nowTop}px` }}
                      >
                        <div className="absolute -left-1.5 -top-1.5 w-3 h-3 bg-rose-500 rounded-full shadow-sm ring-2 ring-white"></div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
