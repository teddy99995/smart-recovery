import { useMemo } from 'react';
import { ALL_TIME_SLOTS, getLocalDateStr } from '../utils/shared';

const SLOT_HEIGHT = 48;
const START_HOUR = 9;

export default function CalendarView({
  calViewMode,
  setCalViewMode,
  calBaseDate,
  setCalBaseDate,
  calTargetAdvisor,
  setCalTargetAdvisor,
  currentUser,
  teamMembers,
  appointments,
  schedules,
  currentTimeLine,
  onEmptySlotClick,
  onAppointmentClick
}) {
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

  return (
    <div className="space-y-4 p-4 md:p-6 animate-in fade-in h-full flex flex-col min-h-[750px]">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setCalBaseDate(new Date())}
            className="px-4 py-2 border border-slate-200 rounded-lg text-sm font-bold text-slate-600 hover:bg-slate-50 transition-colors shadow-sm"
          >
            今天
          </button>
          <div className="flex bg-slate-100 rounded-lg p-1">
            <button
              type="button"
              onClick={() => handleShiftDate(calViewMode === 'week' ? -7 : -1)}
              className="p-1.5 rounded text-slate-500 hover:bg-white hover:shadow-sm transition-all"
            >
              &lt;
            </button>
            <button
              type="button"
              onClick={() => handleShiftDate(calViewMode === 'week' ? 7 : 1)}
              className="p-1.5 rounded text-slate-500 hover:bg-white hover:shadow-sm transition-all"
            >
              &gt;
            </button>
          </div>
          <h3 className="text-lg font-extrabold text-slate-700 min-w-[150px]">
            {calBaseDate.toLocaleString('zh-TW', { month: 'long', year: 'numeric' })}
          </h3>
        </div>

        <div className="flex items-center gap-3 w-full lg:w-auto">
          {currentUser?.role === 'admin' && (
            <select
              value={calTargetAdvisor}
              onChange={(e) => setCalTargetAdvisor(e.target.value)}
              className="p-2 text-sm font-bold border border-slate-200 rounded-lg outline-none bg-white shadow-sm flex-1 lg:flex-none"
            >
              <option value="all">👥 查看全團隊</option>
              {teamMembers.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          )}
          <div className="flex bg-slate-100 rounded-lg p-1 shrink-0">
            <button
              type="button"
              onClick={() => setCalViewMode('week')}
              className={`px-4 py-1.5 rounded-md text-sm font-bold transition-all ${
                calViewMode === 'week' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              週
            </button>
            <button
              type="button"
              onClick={() => setCalViewMode('day')}
              className={`px-4 py-1.5 rounded-md text-sm font-bold transition-all ${
                calViewMode === 'day' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              日
            </button>
          </div>
        </div>
      </div>

      <div
        className="flex-1 overflow-auto bg-white border border-slate-200 rounded-xl shadow-sm custom-scrollbar relative"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        <div className="flex w-full min-w-full">
          <div className="w-14 sm:w-16 shrink-0 sticky left-0 z-30 border-r border-slate-200 bg-slate-50">
            <div className="h-10 border-b border-slate-200 sticky top-0 bg-slate-50 z-40" />
            {ALL_TIME_SLOTS.map((slot, i) => (
              <div
                key={i}
                className="relative border-b border-slate-100 text-right pr-1.5 sm:pr-2 text-[10px] font-bold text-slate-400"
                style={{ height: `${SLOT_HEIGHT}px` }}
              >
                <span className="absolute -top-2.5 right-1.5 sm:right-2 bg-slate-50 px-1">{slot.split('-')[0]}</span>
              </div>
            ))}
          </div>

          <div className={`flex-1 flex ${calViewMode === 'week' ? 'min-w-[720px]' : 'min-w-0'}`}>
            {calendarDays.map((d) => {
              const dateStr = getLocalDateStr(d);
              const isToday = dateStr === getLocalDateStr();
              const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

              const dayAppts = appointments.filter((a) => {
                if (a.date !== dateStr || a.status === '已取消') return false;
                if (calTargetAdvisor !== 'all' && a.advisorId !== calTargetAdvisor) return false;
                return true;
              });

              const nowHour = currentTimeLine.getHours();
              const nowMin = currentTimeLine.getMinutes();
              const nowTop = ((nowHour - START_HOUR) * 2 + nowMin / 30) * SLOT_HEIGHT;
              const showNowLine = isToday && nowHour >= START_HOUR && nowHour < 23;

              return (
                <div key={dateStr} className="flex-1 min-w-0 border-r border-slate-200 last:border-r-0 relative">
                  <div
                    className={`h-10 border-b border-slate-200 flex flex-col items-center justify-center sticky top-0 bg-white/95 backdrop-blur z-20 ${
                      isToday ? 'text-indigo-600' : 'text-slate-500'
                    }`}
                  >
                    <span className="text-[10px] font-bold uppercase">{dayNames[d.getDay()]}</span>
                    <span
                      className={`text-[15px] font-extrabold ${
                        isToday ? 'bg-indigo-600 text-white w-7 h-7 rounded-full flex items-center justify-center' : ''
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
                        className={`border-b border-slate-100 cursor-pointer hover:bg-indigo-50 transition-colors ${
                          isWorking ? 'bg-[#9aa486]/5' : ''
                        }`}
                        style={{ height: `${SLOT_HEIGHT}px` }}
                      />
                    );
                  })}

                  {dayAppts.map((appt) => {
                    if (!appt.timeSlots || appt.timeSlots.length === 0) return null;
                    const sortedSlots = [...appt.timeSlots].sort();
                    const startSlot = sortedSlots[0];
                    const [startHr, startMin] = startSlot.split('-')[0].split(':');

                    const top = ((parseInt(startHr, 10) - START_HOUR) * 2 + (parseInt(startMin, 10) === 30 ? 1 : 0)) * SLOT_HEIGHT;
                    const height = sortedSlots.length * SLOT_HEIGHT;
                    const isFirstTime = appt.customerType === '首次評估';

                    return (
                      <div
                        key={appt.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          onAppointmentClick(appt);
                        }}
                        className={`absolute left-1 right-1 rounded-md p-1.5 text-xs shadow-sm cursor-pointer overflow-hidden border transition-all hover:shadow-md hover:scale-[1.02] ${
                          isFirstTime ? 'bg-amber-100 border-amber-300 text-amber-800' : 'bg-indigo-500 border-indigo-600 text-white'
                        }`}
                        style={{ top: `${top}px`, height: `${height - 2}px`, zIndex: 10 }}
                      >
                        <div className="font-bold truncate">{appt.name}</div>
                        <div className="opacity-80 text-[10px] truncate">{appt.serviceType}</div>
                        {calTargetAdvisor === 'all' && (
                          <div className="mt-1 opacity-70 text-[9px] truncate">({appt.advisorName})</div>
                        )}
                      </div>
                    );
                  })}

                  {showNowLine && (
                    <div
                      className="absolute left-0 right-0 h-[2px] bg-red-500 z-30 pointer-events-none"
                      style={{ top: `${nowTop}px` }}
                    >
                      <div className="absolute -left-1.5 -top-1.5 w-3 h-3 bg-red-500 rounded-full shadow-sm"></div>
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
