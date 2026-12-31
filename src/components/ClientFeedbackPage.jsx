import { useState, useEffect } from 'react';
import { Star, Heart, CheckCircle2, MapPin, Copy, Check, Send } from 'lucide-react';
import { collection, addDoc, doc, getDoc, updateDoc } from 'firebase/firestore';
import { signInAnonymously } from 'firebase/auth';
import { db, auth } from '../config/firebase';
import { copyToClipboard } from '../utils/shared';
import { sendWebhook } from '../utils/webhook';

const POSITIVE_TAGS = ['身體輕鬆很多', '顧問專業細心', '環境安靜舒適', '力道剛剛好', '解說清楚好懂'];
const IMPROVE_TAGS = ['力道想再微調', '節奏可再調整', '空間細節建議', '預約體驗建議', '時間掌控建議'];

function readFeedbackParams() {
  try {
    const p = new URLSearchParams(window.location.search);
    return {
      apptId: (p.get('apptId') || '').trim(),
      name: (p.get('name') || '').trim(),
      advisor: (p.get('advisor') || '').trim(),
      service: (p.get('service') || '').trim(),
      date: (p.get('date') || '').trim()
    };
  } catch {
    return { apptId: '', name: '', advisor: '', service: '', date: '' };
  }
}

export default function ClientFeedbackPage({ studioConfig = {} }) {
  const [meta] = useState(readFeedbackParams);
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [selectedTags, setSelectedTags] = useState([]);
  const [comment, setComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [alreadySubmitted, setAlreadySubmitted] = useState(null);
  const [copiedComment, setCopiedComment] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!meta.apptId) return undefined;
    let cancelled = false;
    const checkExisting = async () => {
      try {
        const cachedRaw = localStorage.getItem(`sr_fb_${meta.apptId}`);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          if (parsed?.rating && !cancelled) {
            setAlreadySubmitted(parsed);
            return;
          }
        }
      } catch {
        // ignore localStorage read errors
      }
      try {
        if (!auth.currentUser) {
          await signInAnonymously(auth);
        }
        const snap = await getDoc(doc(db, 'appointments', meta.apptId));
        if (cancelled || !snap.exists()) return;
        const data = snap.data() || {};
        if (data.feedbackSubmittedAt || data.feedbackRating) {
          const found = {
            rating: Number(data.feedbackRating || 0),
            submittedAt: data.feedbackSubmittedAt || ''
          };
          setAlreadySubmitted(found);
          try {
            localStorage.setItem(`sr_fb_${meta.apptId}`, JSON.stringify(found));
          } catch {
            // ignore storage errors
          }
        }
      } catch {
        // ignore read error; keep form usable
      }
    };
    checkExisting();
    return () => {
      cancelled = true;
    };
  }, [meta.apptId]);

  const activeStars = hoverRating || rating;
  const isPositive = rating >= 4;
  const tagPool = rating === 0 ? [] : rating >= 4 ? POSITIVE_TAGS : IMPROVE_TAGS;
  const reviewUrl =
    (studioConfig?.googleReviewUrl || '').trim() ||
    'https://www.google.com/maps/search/?api=1&query=智理運動恢復';

  const handleSelectRating = (stars) => {
    setRating(stars);
    setSelectedTags([]);
    setErrorMsg('');
  };

  const toggleTag = (tag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (rating < 1 || rating > 5) {
      setErrorMsg('請先點選您本次的滿意度星等（1–5 顆星）');
      return;
    }
    if (isSubmitting || alreadySubmitted) return;
    setIsSubmitting(true);
    setErrorMsg('');

    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      const nowIso = new Date().toISOString();
      const payload = {
        apptId: meta.apptId || '',
        name: meta.name || '貴賓',
        advisor: meta.advisor || '',
        service: meta.service || '運動恢復服務',
        date: meta.date || '',
        rating,
        tags: selectedTags,
        comment: comment.trim(),
        routedTo: rating >= 4 ? 'google_review' : 'private_internal',
        createdAt: nowIso
      };
      await addDoc(collection(db, 'client_feedbacks'), payload);

      if (meta.apptId) {
        updateDoc(doc(db, 'appointments', meta.apptId), {
          feedbackRating: rating,
          feedbackSubmittedAt: nowIso
        }).catch(() => {});
        try {
          localStorage.setItem(
            `sr_fb_${meta.apptId}`,
            JSON.stringify({ rating, submittedAt: nowIso })
          );
        } catch {
          // ignore storage errors
        }
      }

      if (rating <= 3) {
        sendWebhook({
          action: 'private_feedback',
          ...payload,
          tags: selectedTags.join('、')
        });
      }

      setSubmitted(true);
    } catch (err) {
      setErrorMsg('送出失敗，請稍後再試：' + (err?.message || '網路異常'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyReviewDraft = async () => {
    const draft = [
      selectedTags.length > 0 ? selectedTags.join('，') + '。' : '',
      comment.trim() || `謝謝${meta.advisor ? ` ${meta.advisor} 顧問` : '智理運動恢復團隊'}的細心調整，身體輕鬆很多！`
    ]
      .filter(Boolean)
      .join(' ');
    const ok = await copyToClipboard(draft);
    if (ok) {
      setCopiedComment(true);
      setTimeout(() => setCopiedComment(false), 2500);
    }
  };

  return (
    <div className="min-h-[100dvh] brand-wave-bg px-4 py-8 sm:py-12 flex flex-col items-center justify-center font-sans text-slate-800">
      <div className="w-full max-w-lg space-y-5 animate-fade-up">
        {/* 品牌標頭（名片雙環徽章＋香檳髮絲線） */}
        <div className="text-center space-y-2.5 flex flex-col items-center">
          <div className="p-1.5 rounded-full border border-[#e3b5a1]/25 bg-white/[0.02]">
            <div className="w-20 h-20 rounded-full p-[2.5px] bg-gradient-to-b from-[#e3b5a1]/80 to-[#9aa486]/65 shadow-[0_14px_36px_-10px_rgba(0,0,0,0.65)]">
              <div className="w-full h-full rounded-full overflow-hidden bg-[#0b1628] flex items-center justify-center">
                <img
                  src="/logo.png"
                  alt="智理運動恢復"
                  className="w-full h-full object-contain"
                  onError={(e) => {
                    e.target.style.display = 'none';
                  }}
                />
              </div>
            </div>
          </div>
          <h1 className="text-2xl font-black tracking-[0.24em] text-white pl-[0.24em]">智理運動恢復</h1>
          <p className="text-xs font-extrabold tracking-[0.24em] text-[#e3b5a1] uppercase pl-[0.24em]">
            Smart Recovery
          </p>
          <div className="brand-hairline w-32 my-0.5" />
          <p className="text-[10px] font-bold tracking-[0.28em] text-[#9aa486]/90 uppercase pl-[0.28em]">
            Movement &amp; Recovery
          </p>
        </div>

        {/* 主卡片 */}
        <div className="bg-[#faf8f5] rounded-3xl border border-[#e3b5a1]/45 shadow-[0_24px_60px_-16px_rgba(0,0,0,0.55)] overflow-hidden">
          <div className="brand-card-surface px-6 py-5 text-center border-b border-[#e3b5a1]/25 relative overflow-hidden">
            <img
              src="/logo.png"
              alt=""
              aria-hidden="true"
              className="pointer-events-none select-none absolute -right-6 -bottom-8 w-28 h-28 object-contain opacity-[0.08]"
            />
            <div className="relative z-10">
              <h2 className="text-base sm:text-lg font-black text-white">
                {meta.name ? `Hi ${meta.name}，謝謝您的來訪！` : '感謝您來到智理運動恢復'}
              </h2>
              {(meta.service || meta.advisor || meta.date) && (
                <p className="text-xs text-[#e3b5a1]/80 font-semibold mt-1 tabular-nums">
                  {[meta.date, meta.service, meta.advisor ? `顧問：${meta.advisor}` : '']
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
            </div>
          </div>

          {alreadySubmitted ? (
            <div className="p-6 sm:p-8 text-center space-y-5">
              <div className="w-16 h-16 mx-auto rounded-full bg-[#eef5ec] border border-[#9aa486]/50 flex items-center justify-center text-[#3d6b47]">
                <CheckCircle2 size={34} />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-black text-[#192039]">您已完成本次回饋，感謝您的分享！</h3>
                {alreadySubmitted.rating > 0 && (
                  <p className="text-sm font-black text-[#b87b62] tabular-nums">
                    您的評分：{'★'.repeat(alreadySubmitted.rating)}{'☆'.repeat(Math.max(0, 5 - alreadySubmitted.rating))} ({alreadySubmitted.rating} / 5)
                  </p>
                )}
                <p className="text-sm font-semibold text-slate-600 leading-relaxed">
                  每一份真實回饋都是我們持續進步的動力，期待下次再為您服務！
                </p>
              </div>
              {alreadySubmitted.rating >= 4 && (
                <a
                  href={reviewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3.5 px-4 rounded-2xl bg-[#192039] hover:bg-[#232d48] text-[#e3b5a1] font-black text-base flex items-center justify-center gap-2 shadow-md transition-all"
                >
                  <MapPin size={18} /> ⭐ 前往 Google 地圖留好評
                </a>
              )}
              <a
                href="/"
                className="inline-block text-xs font-bold text-slate-400 hover:text-[#192039] underline pt-1"
              >
                返回智理運動恢復預約首頁
              </a>
            </div>
          ) : !submitted ? (
            <form onSubmit={handleSubmit} className="p-6 sm:p-7 space-y-5">
              <div className="text-center space-y-3">
                <p className="text-sm font-black text-[#192039]">
                  這兩天身體活動起來的感覺如何？請為我們評分
                </p>
                <div className="flex items-center justify-center gap-2 sm:gap-3 py-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(0)}
                      onClick={() => handleSelectRating(star)}
                      aria-label={`評分 ${star} 顆星`}
                      className="p-1.5 rounded-xl transition-transform active:scale-90 hover:scale-110"
                    >
                      <Star
                        size={36}
                        className={`transition-colors ${
                          star <= activeStars
                            ? 'fill-[#d49678] text-[#d49678] drop-shadow-sm'
                            : 'text-stone-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
                {rating > 0 && (
                  <p className="text-xs font-bold text-[#7e8a69]">
                    {rating === 5 && '太棒了！謝謝您的喜愛 ✨'}
                    {rating === 4 && '很高興這次調整對您有幫助！'}
                    {rating === 3 && '謝謝您的真實回饋，我們想做得更好'}
                    {rating <= 2 && '很抱歉未達預期，請讓我們私下了解並改善'}
                  </p>
                )}
              </div>

              {tagPool.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-500">快速勾選您的感受（可複選）：</p>
                  <div className="flex flex-wrap gap-2">
                    {tagPool.map((tag) => {
                      const active = selectedTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleTag(tag)}
                          className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                            active
                              ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] shadow-sm'
                              : 'bg-white text-slate-600 border-stone-200 hover:border-[#e3b5a1]'
                          }`}
                        >
                          {active ? '✓ ' : ''}{tag}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-500">
                  {rating > 0 && rating <= 3 ? '想告訴我們的細節或建議（僅負責人可見）' : '想對顧問或空間說的話（選填）'}
                </label>
                <textarea
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder={
                    rating > 0 && rating <= 3
                      ? '例如：希望下次力道輕一點、冷氣溫度微調等...'
                      : '例如：放鬆完肩膀輕鬆超多，謝謝顧問細心說明！'
                  }
                  className="w-full p-3.5 rounded-2xl bg-white border border-stone-200/90 focus:border-[#192039] focus:ring-2 focus:ring-[#e3b5a1]/35 text-sm font-medium text-[#192039] outline-none leading-relaxed"
                />
              </div>

              {errorMsg && (
                <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting || rating === 0}
                className="w-full py-3.5 rounded-2xl bg-[#192039] hover:bg-[#232d48] disabled:opacity-50 text-[#e3b5a1] font-black text-base flex items-center justify-center gap-2 shadow-md transition-all active:scale-[0.99]"
              >
                <Send size={17} />
                {isSubmitting ? '送出中...' : '送出我的回饋'}
              </button>
            </form>
          ) : isPositive ? (
            <div className="p-6 sm:p-8 text-center space-y-5">
              <div className="w-16 h-16 mx-auto rounded-full bg-[#eef5ec] border border-[#9aa486]/50 flex items-center justify-center text-[#3d6b47]">
                <CheckCircle2 size={34} />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-black text-[#192039]">謝謝您的 {rating} 顆星肯定！</h3>
                <p className="text-sm font-semibold text-slate-600 leading-relaxed">
                  您的真實分享是我們持續進步的最大動力。若方便的話，邀請您一鍵複製心得並在 Google 地圖留下好評支持我們 🙏
                </p>
              </div>
              <div className="space-y-2.5">
                <a
                  href={reviewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3.5 px-4 rounded-2xl bg-[#192039] hover:bg-[#232d48] text-[#e3b5a1] font-black text-base flex items-center justify-center gap-2 shadow-md transition-all"
                >
                  <MapPin size={18} /> ⭐ 前往 Google 地圖留好評
                </a>
                <button
                  type="button"
                  onClick={handleCopyReviewDraft}
                  className={`w-full py-3 px-4 rounded-2xl border font-bold text-sm flex items-center justify-center gap-2 transition-all ${
                    copiedComment
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                      : 'bg-white border-stone-200/90 text-[#192039] hover:bg-stone-100'
                  }`}
                >
                  {copiedComment ? <Check size={16} /> : <Copy size={16} />}
                  {copiedComment ? '已複製！可直接貼到 Google 評論' : '一鍵複製剛剛寫的好評文字'}
                </button>
              </div>
              <a
                href="/"
                className="inline-block text-xs font-bold text-slate-400 hover:text-[#192039] underline pt-1"
              >
                返回智理運動恢復預約首頁
              </a>
            </div>
          ) : (
            <div className="p-6 sm:p-8 text-center space-y-5">
              <div className="w-16 h-16 mx-auto rounded-full bg-[#faf1ec] border border-[#e3b5a1] flex items-center justify-center text-[#9b664f]">
                <Heart size={32} />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-black text-[#192039]">誠摯感謝您的寶貴意見</h3>
                <p className="text-sm font-semibold text-slate-600 leading-relaxed">
                  我們已將您的回饋<strong>私密傳達給工作室負責人</strong>，我們會認真檢視並主動聯繫改善，希望下次能帶給您更舒適的體驗。
                </p>
              </div>
              <a
                href={studioConfig?.lineOaInviteUrl || 'https://line.me/R/ti/p/@391rliyb'}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3.5 px-4 rounded-2xl bg-[#06C755] hover:bg-[#05b34c] text-white font-black text-sm flex items-center justify-center gap-2 shadow-sm transition-colors"
              >
                透過官方 LINE 直接與我們聯繫
              </a>
              <a
                href="/"
                className="inline-block text-xs font-bold text-slate-400 hover:text-[#192039] underline pt-1"
              >
                返回智理運動恢復預約首頁
              </a>
            </div>
          )}
        </div>

        <p className="text-center text-[11px] text-white/40 font-semibold">
          © {new Date().getFullYear()} 智理運動恢復 Smart Recovery · 0976-647-376
        </p>
      </div>
    </div>
  );
}
