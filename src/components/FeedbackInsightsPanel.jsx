import { useMemo, useState } from 'react';
import {
  Star,
  MessageSquareHeart,
  CheckCircle2,
  AlertTriangle,
  Award,
  Tag,
  RotateCcw
} from 'lucide-react';

export default function FeedbackInsightsPanel({
  clientFeedbacks = [],
  teamMembers = [],
  selectedMonth,
  isBossOrAdmin,
  onUpdateFeedbackStatus
}) {
  const [scope, setScope] = useState('all'); // 'month' | 'all'
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'unresolved' | 'positive'
  const [noteDrafts, setNoteDrafts] = useState({});
  const [savingId, setSavingId] = useState('');

  const scopedFeedbacks = useMemo(() => {
    const list = Array.isArray(clientFeedbacks) ? clientFeedbacks : [];
    if (scope === 'month' && selectedMonth) {
      return list.filter((f) => {
        const d = String(f.date || f.createdAt || '');
        return d.startsWith(selectedMonth);
      });
    }
    return list;
  }, [clientFeedbacks, scope, selectedMonth]);

  const metrics = useMemo(() => {
    const totalCount = scopedFeedbacks.length;
    const sum = scopedFeedbacks.reduce((acc, f) => acc + (Number(f.rating) || 0), 0);
    const avgRating = totalCount > 0 ? (sum / totalCount).toFixed(1) : '—';
    const positiveCount = scopedFeedbacks.filter((f) => Number(f.rating) >= 4).length;
    const positivePct = totalCount > 0 ? Math.round((positiveCount / totalCount) * 100) : 0;
    const unresolvedLowCount = scopedFeedbacks.filter(
      (f) => Number(f.rating) <= 3 && f.followUpStatus !== 'resolved'
    ).length;

    // 顧問口碑排行
    const advisorMap = {};
    scopedFeedbacks.forEach((f) => {
      const advName = String(f.advisor || '未指定顧問').trim() || '未指定顧問';
      if (!advisorMap[advName]) {
        advisorMap[advName] = { name: advName, count: 0, ratingSum: 0, positiveCount: 0, lowCount: 0 };
      }
      const r = Number(f.rating) || 0;
      advisorMap[advName].count += 1;
      advisorMap[advName].ratingSum += r;
      if (r >= 4) advisorMap[advName].positiveCount += 1;
      else advisorMap[advName].lowCount += 1;
    });
    const advisorRanking = Object.values(advisorMap)
      .map((a) => ({
        ...a,
        avg: a.count > 0 ? Number((a.ratingSum / a.count).toFixed(1)) : 0,
        positivePct: a.count > 0 ? Math.round((a.positiveCount / a.count) * 100) : 0,
        matchedMember: teamMembers.find((m) => m.name === a.name)
      }))
      .sort((a, b) => (b.avg !== a.avg ? b.avg - a.avg : b.count - a.count));

    // 熱門關鍵字排行
    const tagMap = {};
    scopedFeedbacks.forEach((f) => {
      if (!Array.isArray(f.tags)) return;
      f.tags.forEach((t) => {
        const clean = String(t || '').trim();
        if (!clean) return;
        tagMap[clean] = (tagMap[clean] || 0) + 1;
      });
    });
    const topTags = Object.entries(tagMap)
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    return { totalCount, avgRating, positivePct, unresolvedLowCount, advisorRanking, topTags };
  }, [scopedFeedbacks, teamMembers]);

  const displayedFeedbacks = useMemo(() => {
    if (filterMode === 'unresolved') {
      return scopedFeedbacks.filter(
        (f) => Number(f.rating) <= 3 && f.followUpStatus !== 'resolved'
      );
    }
    if (filterMode === 'positive') {
      return scopedFeedbacks.filter((f) => Number(f.rating) >= 4);
    }
    return scopedFeedbacks;
  }, [scopedFeedbacks, filterMode]);

  const handleToggleResolve = async (fb) => {
    if (!onUpdateFeedbackStatus || !fb?.id) return;
    const isResolved = fb.followUpStatus === 'resolved';
    const nextStatus = isResolved ? 'pending' : 'resolved';
    const noteVal =
      noteDrafts[fb.id] !== undefined ? noteDrafts[fb.id] : fb.followUpNote || '';
    setSavingId(fb.id);
    try {
      await onUpdateFeedbackStatus(fb.id, {
        followUpStatus: nextStatus,
        followUpNote: noteVal
      });
    } finally {
      setSavingId('');
    }
  };

  return (
    <section
      id="feedback-insights"
      className="bg-white p-6 rounded-2xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] border border-stone-200/80 mt-6 space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-200/80 pb-4">
        <div>
          <h4 className="font-black text-lg text-[#192039] flex items-center gap-2 tracking-tight">
            <MessageSquareHeart className="text-[#b87b62]" size={20} /> 客戶滿意度與顧問口碑儀表板
          </h4>
          <p className="text-xs text-slate-500 mt-1">
            串接 /feedback 智慧分流回饋，即時掌握平均星等、Google 好評導流率與 1–3★ 私密待追蹤案件
          </p>
        </div>

        <div className="flex bg-[#f6f5f0] p-1 rounded-xl border border-stone-200/80 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setScope('month')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all tabular-nums ${
              scope === 'month'
                ? 'bg-[#192039] text-[#e3b5a1] shadow-sm'
                : 'text-slate-600 hover:text-[#192039]'
            }`}
          >
            本月 ({selectedMonth})
          </button>
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              scope === 'all'
                ? 'bg-[#192039] text-[#e3b5a1] shadow-sm'
                : 'text-slate-600 hover:text-[#192039]'
            }`}
          >
            全部期間
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-gradient-to-br from-[#151b2b] to-[#192039] p-4 rounded-2xl border border-[#192039] text-center">
          <p className="text-[11px] font-bold text-[#e3b5a1] mb-1">平均滿意星等</p>
          <p className="text-3xl font-black text-white tabular-nums flex items-center justify-center gap-1">
            {metrics.avgRating}
            <Star size={20} className="fill-[#e3b5a1] text-[#e3b5a1]" />
          </p>
        </div>
        <div className="bg-[#faf9f6] p-4 rounded-2xl border border-stone-200/80 text-center">
          <p className="text-[11px] font-bold text-slate-500 mb-1">總回饋筆數</p>
          <p className="text-3xl font-black text-[#192039] tabular-nums">{metrics.totalCount}</p>
        </div>
        <div className="bg-[#9aa486]/12 p-4 rounded-2xl border border-[#9aa486]/40 text-center">
          <p className="text-[11px] font-bold text-[#3f4a32] mb-1">Google 好評導流率</p>
          <p className="text-3xl font-black text-[#3f4a32] tabular-nums">{metrics.positivePct}%</p>
        </div>
        <div
          className={`p-4 rounded-2xl border text-center ${
            metrics.unresolvedLowCount > 0
              ? 'bg-rose-50/90 border-rose-200'
              : 'bg-[#faf9f6] border-stone-200/80'
          }`}
        >
          <p
            className={`text-[11px] font-bold mb-1 ${
              metrics.unresolvedLowCount > 0 ? 'text-rose-700' : 'text-slate-500'
            }`}
          >
            待追蹤低星 (1–3★)
          </p>
          <p
            className={`text-3xl font-black tabular-nums ${
              metrics.unresolvedLowCount > 0 ? 'text-rose-600' : 'text-[#192039]'
            }`}
          >
            {metrics.unresolvedLowCount}
          </p>
        </div>
      </div>

      {/* Advisor Ranking + Top Tags */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-[#faf9f6] rounded-2xl border border-stone-200/80 p-4">
          <h5 className="text-sm font-black text-[#192039] flex items-center gap-1.5 mb-3">
            <Award size={16} className="text-[#b87b62]" /> 顧問口碑排行
          </h5>
          {metrics.advisorRanking.length === 0 ? (
            <p className="text-xs text-slate-400 font-bold text-center py-6">此期間尚無回饋數據</p>
          ) : (
            <div className="space-y-2">
              {metrics.advisorRanking.map((adv, idx) => (
                <div
                  key={adv.name}
                  className="bg-white rounded-xl border border-stone-200/80 px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-[#192039] text-[#e3b5a1] text-xs font-black flex items-center justify-center shrink-0 tabular-nums">
                      {idx + 1}
                    </span>
                    <span className="font-bold text-sm text-[#192039] truncate">{adv.name}</span>
                    <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                      {adv.count} 則回饋
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#9aa486]/15 text-[#3f4a32] border border-[#9aa486]/35">
                      4–5★ {adv.positivePct}%
                    </span>
                    <span className="text-sm font-black text-[#192039] flex items-center gap-0.5">
                      <Star size={14} className="fill-[#d49678] text-[#d49678]" />
                      {adv.avg.toFixed(1)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-[#faf9f6] rounded-2xl border border-stone-200/80 p-4">
          <h5 className="text-sm font-black text-[#192039] flex items-center gap-1.5 mb-3">
            <Tag size={16} className="text-[#9aa486]" /> 熱門回饋關鍵字
          </h5>
          {metrics.topTags.length === 0 ? (
            <p className="text-xs text-slate-400 font-bold text-center py-6">尚無勾選關鍵字</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {metrics.topTags.map((item) => (
                <span
                  key={item.tag}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-white border border-stone-200/90 text-[#192039]"
                >
                  <span>{item.tag}</span>
                  <span className="px-1.5 py-0.5 rounded-full bg-[#e3b5a1]/30 text-[#7c5340] text-[10px] font-black tabular-nums">
                    {item.count}
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Feedback List Filter Tabs */}
      <div className="space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex gap-2 flex-wrap">
            {[
              { id: 'all', label: `全部回饋 (${scopedFeedbacks.length})` },
              { id: 'unresolved', label: `⚠️ 待追蹤低星 (${metrics.unresolvedLowCount})` },
              {
                id: 'positive',
                label: `⭐ 4–5★ 好評 (${scopedFeedbacks.filter((f) => Number(f.rating) >= 4).length})`
              }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all tabular-nums ${
                  filterMode === tab.id
                    ? tab.id === 'unresolved'
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'bg-[#192039] text-[#e3b5a1] shadow-sm'
                    : 'bg-[#f6f5f0] text-slate-600 border border-stone-200/80 hover:border-[#e3b5a1]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {displayedFeedbacks.length === 0 ? (
          <div className="p-8 text-center text-sm font-bold text-slate-400 bg-[#faf9f6] border border-dashed border-stone-200/80 rounded-2xl">
            {filterMode === 'unresolved'
              ? '目前沒有待追蹤的低星回饋，表現超棒！🎉'
              : '此篩選條件下尚無客戶回饋'}
          </div>
        ) : (
          <div className="space-y-3">
            {displayedFeedbacks.map((fb) => {
              const r = Number(fb.rating) || 0;
              const isLow = r <= 3;
              const isResolved = fb.followUpStatus === 'resolved';
              const draftVal =
                noteDrafts[fb.id] !== undefined ? noteDrafts[fb.id] : fb.followUpNote || '';

              return (
                <div
                  key={fb.id}
                  className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                    isLow && !isResolved
                      ? 'bg-rose-50/45 border-rose-200'
                      : 'bg-[#faf9f6] border-stone-200/80'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-xs font-black px-2.5 py-0.5 rounded-full tabular-nums ${
                            isLow
                              ? 'bg-rose-100 text-rose-700 border border-rose-200'
                              : 'bg-[#192039] text-[#e3b5a1]'
                          }`}
                        >
                          {'★'.repeat(Math.max(0, Math.min(5, r)))} {r}.0
                        </span>
                        <span className="font-black text-sm text-[#192039]">
                          {fb.name || '貴賓'}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            fb.routedTo === 'google_review'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-[#faf1ec] text-[#8e5b46] border-[#e3b5a1]'
                          }`}
                        >
                          {fb.routedTo === 'google_review' ? 'Google 好評導流' : '私密內部回饋'}
                        </span>
                        {isLow && isResolved && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-[#9aa486]/20 text-[#3f4a32] border border-[#9aa486]/45">
                            <CheckCircle2 size={11} /> 已關懷結案
                          </span>
                        )}
                        {isLow && !isResolved && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                            <AlertTriangle size={11} /> 待追蹤
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 font-semibold tabular-nums">
                        {[
                          fb.date || (fb.createdAt || '').slice(0, 10),
                          fb.service,
                          fb.advisor ? `顧問：${fb.advisor}` : ''
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                  </div>

                  {Array.isArray(fb.tags) && fb.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {fb.tags.map((t) => (
                        <span
                          key={t}
                          className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white border border-stone-200/90 text-slate-700"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}

                  {fb.comment && (
                    <p className="text-sm font-medium text-[#192039] bg-white border border-stone-200/70 rounded-xl px-3.5 py-2.5 leading-relaxed whitespace-pre-line">
                      {fb.comment}
                    </p>
                  )}

                  {isBossOrAdmin && isLow && (
                    <div className="pt-2 border-t border-stone-200/70 flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={draftVal}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [fb.id]: e.target.value }))
                        }
                        placeholder="填寫關懷處理紀錄（例如：已 LINE 致電關心並調整下次力道）"
                        className="flex-1 px-3 py-2 text-xs font-medium bg-white border border-stone-200/90 rounded-xl text-[#192039] outline-none focus:border-[#192039]"
                      />
                      <button
                        type="button"
                        disabled={savingId === fb.id}
                        onClick={() => handleToggleResolve(fb)}
                        className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all disabled:opacity-60 ${
                          isResolved
                            ? 'bg-white border border-stone-300 text-slate-600 hover:bg-stone-100'
                            : 'bg-[#192039] hover:bg-[#232d48] text-[#e3b5a1]'
                        }`}
                      >
                        {isResolved ? (
                          <>
                            <RotateCcw size={13} /> 重新開啟
                          </>
                        ) : (
                          <>
                            <CheckCircle2 size={13} /> {savingId === fb.id ? '儲存中...' : '標記已關懷結案'}
                          </>
                        )}
                      </button>
                    </div>
                  )}
                  {isResolved && fb.resolvedBy && (
                    <p className="text-[11px] text-[#556045] font-bold tabular-nums">
                      處理人：{fb.resolvedBy}
                      {fb.resolvedAt ? `（${fb.resolvedAt.slice(0, 10)}）` : ''}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
