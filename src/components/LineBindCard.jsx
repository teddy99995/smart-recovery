import { useState } from 'react';
import { MessageCircle, Copy, Check } from 'lucide-react';
import { normalizeContact, copyToClipboard } from '../utils/shared';

export default function LineBindCard({
  phone = '',
  studioConfig = {},
  customerByNormPhone = {},
  isBoundOverride = null,
  compact = false,
  inStoreNote = '',
  onUnbind = null,
  isUnbinding = false
}) {
  const [fallbackCopied, setFallbackCopied] = useState(false);
  const [chipCopied, setChipCopied] = useState(false);

  const normPhone = normalizeContact(phone || '');
  const isLineBound =
    typeof isBoundOverride === 'boolean'
      ? isBoundOverride
      : Boolean(normPhone && customerByNormPhone?.[normPhone]?.lineUserId);
  const bindCmd = /^09\d{8}$/.test(normPhone) ? `綁定 ${normPhone}` : '';

  const rawBasicId = (studioConfig?.lineOaBasicId || '').trim();
  const formattedId = rawBasicId
    ? rawBasicId.startsWith('@')
      ? rawBasicId
      : `@${rawBasicId}`
    : '';
  const inviteUrl = (studioConfig?.lineOaInviteUrl || '').trim() || 'https://lin.ee/SaYoB3y';

  const hasDeepLink = Boolean(formattedId && bindCmd);
  const targetUrl = hasDeepLink
    ? `https://line.me/R/oaMessage/${encodeURIComponent(formattedId)}/?${encodeURIComponent(bindCmd)}`
    : inviteUrl;

  const handleMainClick = () => {
    if (!hasDeepLink && bindCmd) {
      copyToClipboard(bindCmd);
      setFallbackCopied(true);
    }
  };

  const handleCopyChip = async () => {
    if (!bindCmd) return;
    const ok = await copyToClipboard(bindCmd);
    if (ok) {
      setChipCopied(true);
      setTimeout(() => setChipCopied(false), 2500);
    }
  };

  if (isLineBound) {
    return (
      <div
        className={`bg-emerald-50/85 border border-[#06C755]/30 rounded-2xl text-left ${
          compact ? 'p-3.5' : 'p-4 mb-4'
        }`}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-sm font-black text-[#057a35]">
            💚 您已開啟官方 LINE 前一日自動提醒
          </span>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white text-[#059441] border border-[#06C755]/25">
              已綁定
            </span>
            {onUnbind && (
              <button
                type="button"
                disabled={isUnbinding}
                onClick={onUnbind}
                className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-stone-200 hover:border-rose-200 transition-colors disabled:opacity-50"
              >
                {isUnbinding ? '解除中...' : '解除綁定'}
              </button>
            )}
          </div>
        </div>
        <p className="text-xs text-emerald-800/85 mt-1 leading-relaxed">
          預約前一日下午 13:30 系統將自動透過官方 LINE 提醒您，期待與您見面！
        </p>
        {inStoreNote && (
          <div className="mt-2.5 px-3 py-2 rounded-xl bg-white/80 border border-[#9aa486]/35 text-xs font-bold text-[#4a5738] leading-relaxed">
            {inStoreNote}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`bg-gradient-to-br from-[#f4faf6] via-white to-[#f6f5f0] border border-[#06C755]/30 rounded-2xl text-left shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] ${
        compact ? 'p-4' : 'p-5 mb-4'
      }`}
    >
      <div className="flex items-start justify-between gap-2 flex-wrap mb-2">
        <h3 className="text-sm sm:text-base font-black text-[#192039] leading-snug">
          💬 官方 LINE 前一日自動提醒
        </h3>
        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-stone-100 text-slate-500 border border-stone-200/80 shrink-0">
          選填・自由選擇
        </span>
      </div>

      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mb-3.5">
        {hasDeepLink
          ? `若希望預約前一日收到提醒，點擊後會帶入「${bindCmd}」，按傳送即可開啟（不綁定也不影響預約）。`
          : bindCmd
            ? `若希望預約前一日收到提醒，可點擊按鈕開啟官方 LINE 並貼上傳送「${bindCmd}」（完全自由選擇，不影響預約）。`
            : '若希望預約前一日收到提醒，可自由於官方 LINE 傳送「綁定 您的手機號碼」開啟（不綁定也不影響預約）。'}
      </p>

      {bindCmd && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyChip}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
              chipCopied
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white hover:bg-[#f6f5f0] text-[#192039] border-stone-200/90 shadow-sm'
            }`}
          >
            {chipCopied ? <Check size={13} /> : <Copy size={13} className="text-[#9aa486]" />}
            <span className="tabular-nums">
              {chipCopied ? `已複製：${bindCmd}` : `複製綁定碼：${bindCmd}`}
            </span>
          </button>
        </div>
      )}

      <a
        href={targetUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={handleMainClick}
        className={`w-full bg-[#06C755] hover:bg-[#05b34c] text-white rounded-xl font-bold flex items-center justify-center gap-2 shadow-sm transition-colors ${
          compact ? 'py-2.5 px-4 text-sm' : 'py-3 px-4 text-sm sm:text-base'
        }`}
      >
        <MessageCircle size={compact ? 18 : 20} />
        <span>開啟官方 LINE 提醒（選填）</span>
      </a>

      {!hasDeepLink && fallbackCopied && bindCmd && (
        <div className="mt-3 p-3 rounded-xl bg-[#06C755]/10 border border-[#06C755]/30 text-xs sm:text-sm font-bold text-[#057a35] leading-relaxed animate-fade-up">
          ✅ 已自動複製「{bindCmd}」！開啟官方 LINE 後長按貼上傳送，即可完成預約提醒綁定。
        </div>
      )}

      {inStoreNote && (
        <div className="mt-3 px-3 py-2 rounded-xl bg-[#f4f7f0] border border-[#9aa486]/35 text-xs font-bold text-[#4a5738] leading-relaxed">
          {inStoreNote}
        </div>
      )}
    </div>
  );
}
