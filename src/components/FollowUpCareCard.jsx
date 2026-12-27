import { useState, useMemo } from 'react';
import {
  HeartHandshake,
  Star,
  Check,
  ChevronDown,
  ChevronUp,
  CheckCircle2
} from 'lucide-react';
import { getLocalDateStr, copyToClipboard } from '../utils/shared';

export default function FollowUpCareCard({
  appointments = [],
  studioConfig = {},
  isBossOrAdmin,
  adminViewAdvisor,
  currentUser,
  onMarkCareDone
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');

  const careCandidates = useMemo(() => {
    const now = new Date();
    const d1 = new Date(now);
    d1.setDate(now.getDate() - 1);
    const d2 = new Date(now);
    d2.setDate(now.getDate() - 2);
    const d3 = new Date(now);
    d3.setDate(now.getDate() - 3);
    const validDates = new Set([getLocalDateStr(d1), getLocalDateStr(d2), getLocalDateStr(d3)]);

    return (appointments || [])
      .filter((a) => {
        if (!validDates.has(a.date)) return false;
        if (a.status !== '已完成') return false;
        if (!isBossOrAdmin && currentUser?.id && a.advisorId !== currentUser.id) return false;
        if (
          isBossOrAdmin &&
          adminViewAdvisor &&
          adminViewAdvisor !== 'all' &&
          a.advisorId !== adminViewAdvisor
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }, [appointments, isBossOrAdmin, adminViewAdvisor, currentUser]);

  if (careCandidates.length === 0) return null;

  const pendingCount = careCandidates.filter((a) => !a.isCareFollowedUp).length;
  const allDone = pendingCount === 0;
  const reviewUrl = (studioConfig?.googleReviewUrl || '').trim();

  const handleCopyCareText = async (appt) => {
    const text = [
      `Hi ${appt.name || '您好'} 👋，我是智理運動恢復的顧問 ${appt.advisorName || ''}！`,
      `關心一下您前兩天做完「${appt.serviceType || '運動恢復調理'}」後，這兩天身體活動起來的感覺如何呢？🌿`,
      '若有哪個部位覺得特別痠脹，或居家放鬆動作有不確定的地方，隨時都可以傳訊息跟我說喔！'
    ].join('\n');

    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(`care:${appt.id}`);
      setTimeout(() => setCopiedKey(''), 2500);
    }
    if (!appt.isCareFollowedUp && onMarkCareDone) {
      await onMarkCareDone(appt, { isCareFollowedUp: true });
    }
  };

  const buildFeedbackUrl = (appt) => {
    const qs = new URLSearchParams();
    if (appt.id) qs.set('apptId', appt.id);
    if (appt.name) qs.set('name', appt.name);
    if (appt.advisorName) qs.set('advisor', appt.advisorName);
    if (appt.serviceType) qs.set('service', appt.serviceType);
    if (appt.date) qs.set('date', appt.date);
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://smart-recovery-studio.vercel.app';
    return `${origin}/feedback?${qs.toString()}`;
  };

  const handleCopyReviewInvite = async (appt) => {
    const feedbackUrl = buildFeedbackUrl(appt);
    const lines = [
      `謝謝 ${appt.name || '您'} 這次的來訪！很開心為您進行「${appt.serviceType || '運動恢復'}」✨`,
      '誠摯邀請您花 10 秒鐘填寫這次的體驗小回饋，您的每一句建議對我們都非常重要！🙏',
      `⭐ 點此快速回饋：\n${feedbackUrl}`
    ];

    const ok = await copyToClipboard(lines.join('\n'));
    if (ok) {
      setCopiedKey(`review:${appt.id}`);
      setTimeout(() => setCopiedKey(''), 2500);
    }
    if (onMarkCareDone) {
      await onMarkCareDone(appt, { isCareFollowedUp: true, isReviewInvited: true });
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] overflow-hidden mb-5">
      <div
        onClick={() => setIsExpanded((p) => !p)}
        className={`px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 cursor-pointer select-none transition-colors ${
          allDone ? 'bg-[#f4f7f0]/90' : 'bg-[#faf6f0] border-b border-[#e3b5a1]/35'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
              allDone ? 'bg-[#9aa486]/20 text-[#4a5738]' : 'bg-[#192039] text-[#e3b5a1]'
            }`}
          >
            {allDone ? <CheckCircle2 size={17} /> : <HeartHandshake size={17} />}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-black text-sm text-[#192039]">
                課後 48hr 黃金關懷 & 智慧好評分流
              </span>
              <span
                className={`text-[11px] font-black px-2 py-0.5 rounded-full tabular-nums ${
                  allDone
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-[#e3b5a1]/40 text-[#192039]'
                }`}
              >
                {allDone ? `✅ ${careCandidates.length} 位皆已關懷` : `待關懷 ${pendingCount} 位`}
              </span>
            </div>
            <p className="text-[11px] font-bold text-slate-500 mt-0.5">
              {reviewUrl
                ? '4–5★ 自動導向您的 Google 評論頁・1–3★ 私密通報負責人'
                : '點選複製智慧回饋連結（可於價目設定補上 Google 好評短網址）'}
            </p>
          </div>
        </div>

        <button
          type="button"
          className="p-1.5 rounded-lg text-slate-500 hover:bg-stone-200/60 transition-colors"
          aria-label="展開或收合課後關懷"
        >
          {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      </div>

      {isExpanded && (
        <div className="p-3 sm:p-4 bg-[#faf9f6] divide-y divide-stone-200/70">
          {careCandidates.map((appt) => {
            const careCopied = copiedKey === `care:${appt.id}`;
            const revCopied = copiedKey === `review:${appt.id}`;
            return (
              <div
                key={appt.id}
                className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-stone-200/70 text-slate-700 tabular-nums">
                      {appt.date}
                    </span>
                    <span className="font-black text-sm text-[#192039]">{appt.name}</span>
                    <span className="text-xs font-bold text-slate-500">{appt.serviceType}</span>
                    <span className="text-[11px] font-bold text-slate-400">· {appt.advisorName}</span>
                    {appt.isCareFollowedUp && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                        ✅ 已關懷
                      </span>
                    )}
                    {appt.isReviewInvited && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        ⭐ 已邀好評
                      </span>
                    )}
                    {appt.feedbackRating && (
                      <span
                        className={`text-[11px] font-black px-2 py-0.5 rounded-full tabular-nums ${
                          appt.feedbackRating >= 4
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        ⭐ {appt.feedbackRating}★
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopyCareText(appt)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition-all ${
                      careCopied
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#192039] hover:bg-[#242e52] text-[#e3b5a1]'
                    }`}
                  >
                    {careCopied ? <Check size={13} /> : <HeartHandshake size={13} />}
                    <span>{careCopied ? '已複製關懷' : '48hr 關懷文案'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopyReviewInvite(appt)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 border transition-all ${
                      revCopied
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-amber-50 hover:bg-amber-100/80 text-amber-900 border-amber-200/90'
                    }`}
                  >
                    {revCopied ? <Check size={13} /> : <Star size={13} />}
                    <span>{revCopied ? '已複製好評邀請' : '邀請五星好評'}</span>
                  </button>

                  {appt.isCareFollowedUp && (
                    <button
                      type="button"
                      onClick={() => onMarkCareDone?.(appt, { isCareFollowedUp: false })}
                      className="px-2 py-1.5 rounded-xl text-[11px] font-bold text-slate-400 hover:text-slate-600"
                    >
                      重設
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
