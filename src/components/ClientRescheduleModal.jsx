import { useMemo, useState } from 'react';
import { Calendar, Clock, X, RefreshCw, AlertTriangle } from 'lucide-react';
import { collection, doc, getDocs, query, updateDoc, where } from 'firebase/firestore';
import { signInAnonymously } from 'firebase/auth';
import { db, auth } from '../config/firebase';
import { getDayLabel, sortTimeSlots, getBusinessSlotDateTime } from '../utils/shared';
import { formatBookingTimeRange } from '../utils/bookingSlots';
import { sendWebhook } from '../utils/webhook';
import { showToast } from '../utils/uiFeedback';
import { isTestClientRecord } from '../utils/testClients';

function findContiguousBlocks(availableSlots, count, durationMinutes) {
  const sorted = sortTimeSlots([...new Set(availableSlots)]);
  if (count <= 1) {
    return sorted.map((s) => ({
      slots: [s],
      label: formatBookingTimeRange([s], durationMinutes)
    }));
  }
  const blocks = [];
  for (let i = 0; i <= sorted.length - count; i++) {
    const slice = sorted.slice(i, i + count);
    let contiguous = true;
    for (let j = 0; j < slice.length - 1; j++) {
      if (slice[j].split('-')[1] !== slice[j + 1].split('-')[0]) {
        contiguous = false;
        break;
      }
    }
    if (contiguous) {
      blocks.push({ slots: slice, label: formatBookingTimeRange(slice, durationMinutes) });
    }
  }
  return blocks;
}

export default function ClientRescheduleModal({
  appt,
  schedules = [],
  appointments = [],
  next28Days = [],
  onClose,
  onRescheduled
}) {
  const [nowMs] = useState(() => Date.now());
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedBlock, setSelectedBlock] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const advisorId = appt?.advisorId || '';
  const requiredSlots = Math.max(
    1,
    Array.isArray(appt?.timeSlots) && appt.timeSlots.length > 0
      ? appt.timeSlots.length
      : appt?.isFirstTime === 'yes'
        ? 2
        : 1
  );
  const resolvedDurationMinutes =
    Number(appt?.durationMinutes) ||
    (appt?.isFirstTime === 'yes' ? 40 : requiredSlots * 30);

  const availableByDate = useMemo(() => {
    const map = {};
    if (!advisorId) return map;
    const minLeadMs = 2 * 3600 * 1000;

    next28Days.forEach((dateStr) => {
      const sched = schedules.find((s) => s.advisorId === advisorId && s.date === dateStr);
      if (!sched?.slots || sched.slots.length === 0) return;

      const bookedSet = new Set();
      appointments.forEach((a) => {
        if (
          a.id !== appt?.id &&
          a.advisorId === advisorId &&
          a.date === dateStr &&
          a.status !== '已取消'
        ) {
          (a.timeSlots || []).forEach((sl) => bookedSet.add(sl));
        }
      });

      const openSlots = sched.slots.filter((sl) => {
        if (bookedSet.has(sl)) return false;
        const startHHMM = String(sl).split('-')[0] || '10:00';
        const slotDt = getBusinessSlotDateTime(dateStr, startHHMM);
        if (!isNaN(slotDt.getTime()) && slotDt.getTime() - nowMs < minLeadMs) return false;
        return true;
      });

      const blocks = findContiguousBlocks(openSlots, requiredSlots, resolvedDurationMinutes);
      if (blocks.length > 0) {
        map[dateStr] = blocks;
      }
    });
    return map;
  }, [advisorId, next28Days, schedules, appointments, appt?.id, requiredSlots, resolvedDurationMinutes, nowMs]);

  const validDates = useMemo(() => Object.keys(availableByDate).sort(), [availableByDate]);
  const dayBlocks = selectedDate ? availableByDate[selectedDate] || [] : [];

  const handleConfirm = async () => {
    if (!selectedDate || !selectedBlock || isSaving || !appt?.id) return;
    setIsSaving(true);
    setErrorMsg('');

    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }

      const isCurrentTest = isTestClientRecord(appt);
      const conflictSnap = await getDocs(
        query(
          collection(db, 'appointments'),
          where('advisorId', '==', advisorId),
          where('date', '==', selectedDate)
        )
      );
      const serverBooked = new Set();
      conflictSnap.forEach((docSnap) => {
        if (docSnap.id === appt.id) return;
        const d = docSnap.data() || {};
        if (!isCurrentTest && isTestClientRecord({ id: docSnap.id, ...d })) return;
        if (d.status !== '已取消') {
          (d.timeSlots || []).forEach((sl) => serverBooked.add(sl));
        }
      });

      if (selectedBlock.slots.some((sl) => serverBooked.has(sl))) {
        setErrorMsg('此時段剛剛被其他貴賓預約了，請重新選擇其他時間！');
        setSelectedBlock(null);
        return;
      }

      const sortedSlots = sortTimeSlots(selectedBlock.slots);
      const exactDisplayTime = formatBookingTimeRange(sortedSlots, resolvedDurationMinutes);
      const gasTime = exactDisplayTime;
      const oldLabel = `${appt.date} ${appt.exactDisplayTime || ''}`.trim();
      const newLabel = `${selectedDate} ${exactDisplayTime}`;
      const updatedNeeds = `${appt.needs || ''}\n🔄 [客戶自助改期: 由 ${oldLabel} 改至 ${newLabel}]`.trim();
      const nowIso = new Date().toISOString();

      await updateDoc(doc(db, 'appointments', appt.id), {
        date: selectedDate,
        timeSlots: sortedSlots,
        exactDisplayTime,
        gasTime,
        needs: updatedNeeds,
        clientConfirmed: false,
        rescheduledBy: 'client_self',
        rescheduledAt: nowIso
      });

      if (!isCurrentTest) {
        sendWebhook({
          action: 'reschedule',
          appointmentId: appt.id,
          name: appt.name,
          phone: appt.phone || '',
          oldDate: appt.date,
          oldTime: appt.gasTime || appt.exactDisplayTime || '',
          oldAdvisorId: advisorId,
          oldCalendarId: '',
          date: selectedDate,
          time: gasTime,
          advisorId,
          advisorName: appt.advisorName || '',
          calendarId: '',
          service: `[${appt.customerType || '預約'}] ${appt.serviceType || '運動恢復'} (指定：${appt.advisorName || '顧問'})`,
          needs: updatedNeeds
        });
      }

      showToast(`✅ 改期成功！已更新為 ${newLabel}`, 'success');
      onRescheduled?.(appt.id, {
        date: selectedDate,
        timeSlots: sortedSlots,
        exactDisplayTime,
        gasTime,
        needs: updatedNeeds,
        clientConfirmed: false
      });
      onClose?.();
    } catch (err) {
      setErrorMsg('改期失敗，請稍後再試或洽官方 LINE：' + (err?.message || '網路異常'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-[#070d18]/75 backdrop-blur-sm z-[180] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#faf9f6] w-full sm:max-w-lg rounded-t-[28px] sm:rounded-3xl border-t sm:border border-[#e3b5a1]/45 shadow-[0_-20px_50px_rgba(0,0,0,0.55)] sm:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.55)] overflow-hidden flex flex-col max-h-[90dvh] animate-sheet-up sm:animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="brand-card-surface px-5 sm:px-6 pt-3 pb-4 border-b border-[#e3b5a1]/20 shrink-0">
          <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold tracking-[0.2em] text-[#e3b5a1] uppercase">
                Self Reschedule
              </p>
              <h3 className="text-base sm:text-lg font-black text-white">自助線上改期</h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
              aria-label="關閉視窗"
            >
              <X size={18} />
            </button>
          </div>
          <div className="brand-hairline w-full mt-3 opacity-80" />
        </div>

        <div className="p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 overflow-y-auto space-y-5">
          <div className="bg-white border border-stone-200/80 rounded-2xl p-4 space-y-1 text-sm">
            <p className="font-black text-[#192039]">
              原預約：<span className="tabular-nums">{appt?.date} {appt?.exactDisplayTime}</span>
            </p>
            <p className="text-xs font-semibold text-slate-500">
              {appt?.serviceType} · 顧問：{appt?.advisorName}（系統將維持原 {resolvedDurationMinutes} 分鐘長度）
            </p>
          </div>

          <div className="space-y-2.5">
            <label className="text-xs font-black text-[#192039] flex items-center gap-1.5">
              <Calendar size={14} className="text-[#9aa486]" /> 1. 選擇新日期（僅列出有足夠連續空檔的日期）
            </label>
            {validDates.length === 0 ? (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800">
                未來 {next28Days.length || 30} 天內此顧問暫無連續空檔，請直接透過官方 LINE 聯繫專人為您協調。
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-44 overflow-y-auto pr-1">
                {validDates.map((d) => {
                  const { date, weekday } = getDayLabel(d);
                  const active = selectedDate === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setSelectedDate(d);
                        setSelectedBlock(null);
                        setErrorMsg('');
                      }}
                      className={`py-2.5 px-2 rounded-xl border text-xs font-bold flex flex-col items-center transition-all tabular-nums ${
                        active
                          ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] shadow-sm'
                          : 'bg-white text-[#192039] border-stone-200/80 hover:border-[#e3b5a1]'
                      }`}
                    >
                      <span className="text-[10px] opacity-70">週{weekday}</span>
                      <span>{date}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {selectedDate && (
            <div className="space-y-2.5">
              <label className="text-xs font-black text-[#192039] flex items-center gap-1.5">
                <Clock size={14} className="text-[#9aa486]" /> 2. 選擇新時段
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {dayBlocks.map((block) => {
                  const active = selectedBlock?.label === block.label;
                  return (
                    <button
                      key={block.label}
                      type="button"
                      onClick={() => {
                        setSelectedBlock(block);
                        setErrorMsg('');
                      }}
                      className={`py-2.5 px-2 rounded-xl border text-xs sm:text-sm font-black tabular-nums transition-all ${
                        active
                          ? 'bg-[#9aa486] text-white border-[#9aa486] shadow-sm'
                          : 'bg-white text-[#192039] border-stone-200/80 hover:border-[#9aa486]'
                      }`}
                    >
                      {block.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-start gap-2">
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 rounded-xl bg-white border border-stone-200 text-slate-600 text-sm font-bold hover:bg-stone-100 transition-colors"
            >
              取消
            </button>
            <button
              type="button"
              disabled={!selectedDate || !selectedBlock || isSaving}
              onClick={handleConfirm}
              className="flex-1 py-3 rounded-xl bg-[#192039] hover:bg-[#232d48] disabled:opacity-50 text-[#e3b5a1] text-sm font-black flex items-center justify-center gap-1.5 shadow-sm transition-colors"
            >
              {isSaving && <RefreshCw size={15} className="animate-spin" />}
              {isSaving ? '改期處理中...' : '確認改期'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
