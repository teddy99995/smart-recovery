import { useState, useMemo } from 'react';
import {
  Clock,
  Check,
  Trash2,
  ChevronDown,
  ChevronUp,
  MessageCircle,
  Sparkles
} from 'lucide-react';
import { getLocalDateStr, copyToClipboard, SUITE_URLS } from '../utils/shared';

export default function WaitlistRadarCard({
  waitlist = [],
  appointments = [],
  schedules = [],
  activeAdvisors = [],
  isBossOrAdmin,
  currentUser,
  onResolveWaitlist,
  onDeleteWaitlist
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [copiedId, setCopiedId] = useState('');

  const todayStr = getLocalDateStr();

  const activeItems = useMemo(() => {
    const activeAdvisorSet =
      Array.isArray(activeAdvisors) && activeAdvisors.length > 0
        ? new Set(activeAdvisors)
        : null;

    return (waitlist || [])
      .filter((w) => {
        if (w.status === 'resolved' || w.status === 'cancelled') return false;
        if (w.date && w.date < todayStr) return false;
        if (
          !isBossOrAdmin &&
          currentUser?.id &&
          w.advisorId &&
          w.advisorId !== 'any' &&
          w.advisorId !== currentUser.id
        ) {
          return false;
        }
        return true;
      })
      .map((w) => {
        // Check if any schedule slot on w.date is currently unbooked
        const bookedSet = new Set();
        (appointments || []).forEach((a) => {
          if (a.date === w.date && a.status !== '已取消') {
            (a.timeSlots || []).forEach((s) => bookedSet.add(`${a.advisorId}:${s}`));
          }
        });

        let openSlotCount = 0;
        if (Array.isArray(schedules)) {
          schedules.forEach((sched) => {
            if (!sched || sched.date !== w.date) return;
            const advId = sched.advisorId;
            if (!advId) return;
            if (w.advisorId && w.advisorId !== 'any') {
              if (advId !== w.advisorId) return;
            } else if (activeAdvisorSet && !activeAdvisorSet.has(advId)) {
              return;
            }
            const slots = Array.isArray(sched.slots) ? sched.slots : [];
            slots.forEach((s) => {
              if (!bookedSet.has(`${advId}:${s}`)) openSlotCount++;
            });
          });
        } else if (schedules && typeof schedules === 'object') {
          Object.keys(schedules).forEach((key) => {
            if (!key.endsWith(`_${w.date}`)) return;
            const advId = key.slice(0, key.length - w.date.length - 1);
            if (w.advisorId && w.advisorId !== 'any' && advId !== w.advisorId) return;
            const rawVal = schedules[key];
            const slots = Array.isArray(rawVal)
              ? rawVal
              : Array.isArray(rawVal?.slots)
                ? rawVal.slots
                : [];
            slots.forEach((s) => {
              if (!bookedSet.has(`${advId}:${s}`)) openSlotCount++;
            });
          });
        }

        return { ...w, openSlotCount };
      })
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  }, [waitlist, appointments, schedules, activeAdvisors, todayStr, isBossOrAdmin, currentUser]);

  if (activeItems.length === 0) return null;

  const availableMatchesCount = activeItems.filter((w) => w.openSlotCount > 0).length;

  const handleCopyNotify = async (item) => {
    const text = [
      '⚡【智理運動恢復・候補時段釋出通知】',
      `Hi ${item.name || '您好'}！您先前登記候補的「${item.date}（${item.preferredPeriod || '不限時段'}）」剛剛釋出空檔名額囉！✨`,
      `💆 預約項目：${item.serviceType || '運動恢復調理'}`,
      `👉 點此立即線上保留時段（或直接回覆此訊息由我們幫您卡位）：\n${SUITE_URLS.recovery}`
    ].join('\n');

    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(''), 2500);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] overflow-hidden mb-5">
      <div
        onClick={() => setIsExpanded((p) => !p)}
        className={`px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 cursor-pointer select-none transition-colors ${
          availableMatchesCount > 0
            ? 'bg-gradient-to-r from-[#192039] to-[#232d4f] text-white'
            : 'bg-[#f6f5f0]'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
              availableMatchesCount > 0
                ? 'bg-[#e3b5a1]/20 text-[#e3b5a1]'
                : 'bg-[#192039]/10 text-[#192039]'
            }`}
          >
            {availableMatchesCount > 0 ? <Sparkles size={17} /> : <Clock size={17} />}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`font-black text-sm ${
                  availableMatchesCount > 0 ? 'text-white' : 'text-[#192039]'
                }`}
              >
                候補排隊雷達
              </span>
              <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-[#e3b5a1] text-[#192039] tabular-nums">
                候補中 {activeItems.length} 位
              </span>
              {availableMatchesCount > 0 && (
                <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-emerald-500 text-white animate-pulse">
                  🔥 {availableMatchesCount} 位有空檔可遞補！
                </span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          className={`p-1.5 rounded-lg transition-colors ${
            availableMatchesCount > 0
              ? 'text-white/70 hover:bg-white/10'
              : 'text-slate-500 hover:bg-stone-200/60'
          }`}
        >
          {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      </div>

      {isExpanded && (
        <div className="p-3 sm:p-4 bg-[#faf9f6] divide-y divide-stone-200/70">
          {activeItems.map((item) => {
            const isCopied = copiedId === item.id;
            return (
              <div
                key={item.id}
                className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-black px-2 py-0.5 rounded-md bg-[#192039] text-[#e3b5a1] tabular-nums">
                      {item.date}
                    </span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-white border border-stone-200 text-slate-700">
                      {item.preferredPeriod || '不限時段'}
                    </span>
                    <span className="font-black text-sm text-[#192039]">{item.name}</span>
                    <span className="text-xs font-bold text-slate-500 tabular-nums">
                      ({item.phone})
                    </span>
                    {item.openSlotCount > 0 && (
                      <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                        ⚡ 當日現有空檔可遞補
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 font-semibold">
                    希望項目：{item.serviceType || '一般服務'} · 指定：{item.advisorName || '不指定顧問'}
                    {item.note ? ` · 備註：${item.note}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopyNotify(item)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition-all ${
                      isCopied
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#192039] hover:bg-[#242e52] text-[#e3b5a1]'
                    }`}
                  >
                    {isCopied ? <Check size={13} /> : <MessageCircle size={13} />}
                    <span>{isCopied ? '已複製遞補通知' : '複製遞補通知'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onResolveWaitlist?.(item)}
                    className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition-colors"
                  >
                    ✅ 已遞補結案
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteWaitlist?.(item)}
                    className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                    title="刪除此候補"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
