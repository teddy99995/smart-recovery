import { Calendar, CheckCircle, Copy, List, Moon, Plus, Sun, Trash, Users } from 'lucide-react';
import { ALL_TIME_SLOTS, formatTimeSlots, getDayLabel, getLocalDateStr } from '../utils/shared';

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
  advisorFutureSchedules,
  handleDeleteFullDay
}) {
  const renderTimeSection = (title, icon, startH, endH, bgColor, textColor, borderColor) => {
    const sectionSlots = ALL_TIME_SLOTS.filter((s) => {
      const h = parseInt(s.split(':')[0], 10);
      return h >= startH && h < endH;
    });
    const allSelected = sectionSlots.length > 0 && sectionSlots.every((s) => selectedSlots.includes(s));

    return (
      <div className={`mb-4 p-4 rounded-2xl border ${borderColor} bg-white shadow-sm`}>
        <div className="flex justify-between items-center mb-3">
          <h4 className={`text-[15px] font-bold flex items-center gap-2 ${textColor}`}>
            {icon} {title}
          </h4>
          <button
            type="button"
            onClick={() => handleSectionSelect(startH, endH)}
            className={`text-[12px] font-bold px-3 py-1.5 rounded-lg transition-all ${
              allSelected ? 'bg-slate-100 text-slate-500' : `${bgColor} ${textColor}`
            }`}
          >
            {allSelected ? '取消全選' : '全選區段'}
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {sectionSlots.map((slot) => {
            const isSelected = selectedSlots.includes(slot);
            return (
              <button
                key={slot}
                type="button"
                onClick={() => toggleAdminSlot(slot)}
                className={`py-2.5 rounded-xl text-[13px] font-bold border-2 flex items-center justify-center gap-1.5 ${
                  isSelected
                    ? 'bg-[#f4faec] border-[#9aa486] text-[#6d755d]'
                    : 'bg-slate-50 border-transparent text-slate-500'
                }`}
              >
                {isSelected && <CheckCircle size={14} />} {slot}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 p-6">
      <div className="xl:col-span-7 bg-white p-6 rounded-2xl shadow-sm border h-full flex flex-col">
        {isBossOrAdmin && (
          <div className="mb-6 pb-6 border-b border-slate-100">
            <h3 className="text-[15px] font-bold mb-4 flex items-center gap-2 text-slate-800">
              <Users size={16} className="text-[#9aa486]" /> 顧問前台顯示狀態 (控制排班系統可見度)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {teamMembers.map((m) => {
                const isActive = activeAdvisors.includes(m.id);
                return (
                  <div
                    key={m.id}
                    className="flex items-center justify-between bg-slate-50 px-4 py-3 rounded-xl border border-slate-100"
                  >
                    <span className="text-[13px] font-bold text-slate-700">{m.name}</span>
                    <button
                      type="button"
                      onClick={() => handleToggleAdvisor(m.id)}
                      className={`relative w-11 h-6 rounded-full transition-colors flex items-center px-0.5 shadow-inner ${
                        isActive ? 'bg-[#9aa486]' : 'bg-slate-300'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 bg-white rounded-full transition-transform shadow-sm ${
                          isActive ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-4 mb-6">
          <select
            value={scheduleAdvisorId}
            onChange={(e) => setScheduleAdvisorId(e.target.value)}
            className="p-3 border border-slate-200 rounded-xl flex-1 font-bold outline-none focus:ring-2 focus:ring-[#e3b5a1]"
          >
            {teamMembers.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
          <input
            type="date"
            value={scheduleDate}
            onChange={(e) => setScheduleDate(e.target.value)}
            className="p-3 border border-slate-200 rounded-xl font-bold outline-none flex-1 sm:flex-none"
            min={getLocalDateStr()}
          />
        </div>

        {/* Covers ALL slots in ALL_TIME_SLOTS including 09:00-10:00 and 22:00-22:30 */}
        {renderTimeSection('早班 (09:00-14:00)', <Sun size={14} />, 9, 14, 'bg-amber-100', 'text-amber-700', 'border-amber-100')}
        {renderTimeSection('午班 (14:00-18:00)', <Sun size={14} />, 14, 18, 'bg-orange-100', 'text-orange-700', 'border-orange-100')}
        {renderTimeSection('晚班 (18:00-22:30)', <Moon size={14} />, 18, 23, 'bg-indigo-100', 'text-indigo-700', 'border-indigo-100')}

        <div className="mt-auto border-t border-slate-100 pt-6">
          <h4 className="font-bold text-[14px] text-slate-700 mb-3 flex items-center gap-1.5">
            <Copy size={16} className="text-[#e3b5a1]" /> 快速同步多日排班 (區間與點選)
          </h4>
          <div className="flex flex-col sm:flex-row gap-2 mb-4">
            <div className="flex flex-1 gap-2">
              <input
                type="date"
                value={rangeStartDate}
                onChange={(e) => setRangeStartDate(e.target.value)}
                min={getLocalDateStr()}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-[13px] font-bold focus:ring-2 focus:ring-[#e3b5a1] outline-none w-full"
              />
              <input
                type="date"
                value={rangeEndDate}
                onChange={(e) => setRangeEndDate(e.target.value)}
                min={rangeStartDate || getLocalDateStr()}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-[13px] font-bold focus:ring-2 focus:ring-[#e3b5a1] outline-none w-full"
              />
            </div>
            <button
              type="button"
              onClick={handleBatchAddRange}
              className="bg-[#e3b5a1] hover:bg-[#d6a590] text-[#192039] px-4 py-2 rounded-lg text-[13px] font-bold transition-all flex items-center justify-center gap-1 shadow-sm whitespace-nowrap"
            >
              <Plus size={14} /> 區間全選
            </button>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 mb-4">
            {next28Days.map((dateStr) => {
              const { date, weekday } = getDayLabel(dateStr);
              const isSelected = additionalDates.includes(dateStr);
              const isMainDate = dateStr === scheduleDate;
              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => toggleExtraDate(dateStr)}
                  disabled={isMainDate}
                  className={`py-2 rounded-lg border text-xs flex flex-col items-center transition-all ${
                    isMainDate
                      ? 'bg-slate-100 opacity-50 cursor-not-allowed'
                      : isSelected
                        ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] shadow-md scale-105'
                        : 'bg-slate-50 text-slate-500 hover:border-[#9aa486]'
                  }`}
                >
                  <span className="opacity-70 mb-0.5 scale-90">週{weekday}</span>
                  <span className="font-bold">{date}</span>
                </button>
              );
            })}
          </div>
          {additionalDates.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-4 p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[12px] text-slate-500 font-bold w-full flex justify-between items-center mb-1">
                <span>已選同步日期 ({additionalDates.length} 天)：</span>
                <button type="button" onClick={() => setAdditionalDates([])} className="text-rose-500 hover:underline">
                  全部清空
                </button>
              </span>
              {additionalDates.map((d) => (
                <span
                  key={d}
                  className="bg-white border border-slate-200 text-slate-700 px-3 py-1.5 rounded-lg text-[12px] font-bold flex items-center gap-1.5 shadow-sm"
                >
                  {d}{' '}
                  <button
                    type="button"
                    onClick={() => setAdditionalDates(additionalDates.filter((x) => x !== d))}
                    className="text-rose-400 hover:text-rose-600"
                  >
                    ✕
                  </button>
                </span>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={handleSaveSchedule}
            disabled={isSavingSchedule || !scheduleDate || !scheduleAdvisorId}
            className="w-full bg-[#9aa486] hover:bg-[#868f74] disabled:opacity-60 text-white font-bold py-4 rounded-xl transition-all shadow-md tracking-wider flex justify-center items-center gap-2"
          >
            <CheckCircle size={18} /> 儲存這 {1 + additionalDates.length} 天的排班
          </button>
        </div>
      </div>

      <div className="xl:col-span-5 bg-slate-100/80 rounded-2xl border border-slate-200 p-5 shadow-inner flex flex-col h-[750px]">
        <div className="flex items-center gap-2 mb-5 border-b border-slate-200 pb-4">
          <List size={18} className="text-[#8e6856]" />
          <h3 className="text-[16px] font-bold text-slate-800">
            班表總覽 ({teamMembers.find((m) => m.id === scheduleAdvisorId)?.name || '未選擇'})
          </h3>
          <span className="ml-auto text-[11px] bg-slate-200 text-slate-600 px-2 py-1 rounded-md font-bold">
            未來有 {advisorFutureSchedules.length} 天排班
          </span>
        </div>
        <div className="flex-1 overflow-y-auto pr-2 space-y-3">
          {advisorFutureSchedules.length === 0 ? (
            <div className="text-center text-slate-400 py-32 flex flex-col items-center">
              <Calendar size={48} className="opacity-20 mb-4" />
              <p className="font-medium text-[13px]">目前尚無未來的排班</p>
            </div>
          ) : (
            advisorFutureSchedules.map((sched) => (
              <div
                key={sched.id}
                className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between group hover:border-[#e3b5a1] transition-all relative overflow-hidden"
              >
                <div className="absolute left-0 top-0 bottom-0 w-1 bg-[#9aa486]"></div>
                <div className="pl-2">
                  <p className="font-bold text-[#192039] text-[14px] mb-1">{sched.date}</p>
                  <p className="text-[11px] text-slate-500 font-medium leading-relaxed max-w-[200px]">
                    {formatTimeSlots(sched.slots)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteFullDay(sched.id, sched.date)}
                  className="w-8 h-8 flex items-center justify-center rounded-lg bg-slate-50 text-slate-400 hover:bg-rose-50 hover:text-rose-500 transition-colors border border-transparent hover:border-rose-200 shrink-0 shadow-sm"
                  title="刪除這天的班表"
                >
                  <Trash size={14} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
