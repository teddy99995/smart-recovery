import { useState } from 'react';
import { QrCode, X, Copy, Check, MessageCircle, ExternalLink, RefreshCw, Monitor } from 'lucide-react';
import {
  SUITE_URLS,
  canonicalContactId,
  isMobilePhone,
  isMemberCodeId,
  formatClientContactDisplay,
  copyToClipboard
} from '../utils/shared';

export default function CheckinQrModal({
  studioConfig,
  isBossOrAdmin,
  onRotateStoreKey,
  isRotatingKey,
  onOpenDeviceSettings,
  onClose,
}) {
  const [activeTab, setActiveTab] = useState('checkin');
  const [guestPhone, setGuestPhone] = useState('');
  const [copiedId, setCopiedId] = useState('');

  const storeKey = (studioConfig?.inStoreCheckinKey || 'SR-INSTORE-2026').trim();
  const lineOaBasicId = (studioConfig?.lineOaBasicId || '@391rliyb').trim();
  const lineOaInviteUrl = (studioConfig?.lineOaInviteUrl || 'https://line.me/R/ti/p/@391rliyb').trim();
  const boundKioskCount = Array.isArray(studioConfig?.boundKioskDevices)
    ? studioConfig.boundKioskDevices.length
    : 0;

  const checkinUrl = `${SUITE_URLS.medical}/checkin?storeKey=${encodeURIComponent(storeKey)}`;
  const intakeUrl = `${SUITE_URLS.medical}/intake`;

  const normGuestPhone = canonicalContactId(guestPhone);
  const hasValidGuestPhone = isMobilePhone(normGuestPhone) || isMemberCodeId(normGuestPhone);
  const displayBindTarget = isMemberCodeId(normGuestPhone)
    ? formatClientContactDisplay(normGuestPhone)
    : normGuestPhone;
  const formattedBasicId = lineOaBasicId
    ? lineOaBasicId.startsWith('@')
      ? lineOaBasicId
      : `@${lineOaBasicId}`
    : '';
  const bindCommand = hasValidGuestPhone ? `綁定 ${displayBindTarget}` : '綁定 ';

  const lineBindUrl = formattedBasicId
    ? `https://line.me/R/oaMessage/${encodeURIComponent(formattedBasicId)}/?${encodeURIComponent(bindCommand)}`
    : lineOaInviteUrl;

  const triggerCopy = async (id, text) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 2500);
    }
  };

  const buildGuestBindGuideText = () => {
    const phonePart = hasValidGuestPhone
      ? `綁定 ${displayBindTarget}`
      : '綁定 0912345678（或長輩編號 綁定 SR-0001）';
    return [
      '🌿【智理運動恢復・官方 LINE 預約提醒綁定】',
      '您好！完成官方 LINE 綁定後，每次預約「前一日下午 13:30」系統都會自動提醒您，不怕忘記時間喔！',
      '',
      `👉 點此開啟官方 LINE：${lineBindUrl}`,
      `💬 進入對話後請傳送：「${phonePart}」`,
      '✅ 收到系統回覆「專屬提醒徽章已點亮開通」即啟用成功！',
    ].join('\n');
  };

  return (
    <div
      className="fixed inset-0 bg-[#0f1421]/70 backdrop-blur-sm flex items-center justify-center z-[210] p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white border border-stone-200/80 rounded-3xl p-5 sm:p-7 w-full max-w-md shadow-[0_24px_60px_-16px_rgba(15,20,33,0.45)] text-center animate-fade-up space-y-4 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="text-left">
            <p className="text-[11px] font-bold tracking-[0.2em] text-[#9aa486] uppercase flex items-center gap-1.5">
              <QrCode size={13} /> Smart Check-In & LINE OA
            </p>
            <h3 className="text-xl font-black text-[#192039]">到店報到與 LINE 綁定 QR</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-[#f6f5f0] hover:bg-stone-200/80 text-slate-500 hover:text-[#192039] transition-colors"
            title="關閉視窗"
          >
            <X size={18} />
          </button>
        </div>

        {/* 3-Tab Switcher */}
        <div className="grid grid-cols-3 gap-1 bg-[#f6f5f0] p-1.5 rounded-2xl border border-stone-200/80">
          <button
            type="button"
            onClick={() => setActiveTab('checkin')}
            className={`py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-black leading-snug transition-all ${
              activeTab === 'checkin'
                ? 'bg-[#192039] text-[#e3b5a1] shadow-sm'
                : 'text-slate-500 hover:text-[#192039]'
            }`}
          >
            📍 到店報到
            <span className="block text-[10px] font-bold opacity-80 mt-0.5">限店內掃描</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('line')}
            className={`py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-black leading-snug transition-all ${
              activeTab === 'line'
                ? 'bg-[#06C755] text-white shadow-sm'
                : 'text-slate-500 hover:text-[#192039]'
            }`}
          >
            💬 綁定 LINE
            <span className="block text-[10px] font-bold opacity-85 mt-0.5">前一日提醒</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('intake')}
            className={`py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-black leading-snug transition-all ${
              activeTab === 'intake'
                ? 'bg-[#192039] text-[#e3b5a1] shadow-sm'
                : 'text-slate-500 hover:text-[#192039]'
            }`}
          >
            📝 行前評估
            <span className="block text-[10px] font-bold opacity-80 mt-0.5">預約後預填</span>
          </button>
        </div>

        {activeTab === 'checkin' && (
          <div className="space-y-3.5">
            <div className="bg-[#f6f5f0] p-4 rounded-2xl inline-block border border-stone-200/80 mx-auto">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(checkinUrl)}`}
                alt="店內報到立牌 QR Code"
                className="w-48 h-48 mx-auto rounded-xl bg-white p-1.5"
              />
              <div className="mt-2.5 text-[11px] font-bold text-slate-500 tabular-nums">
                目前立牌金鑰：<span className="text-[#192039] font-black">{storeKey}</span>
              </div>
            </div>

            <p className="text-xs text-slate-600 font-bold leading-relaxed bg-[#faf8f3] border border-[#e3b5a1]/60 rounded-xl p-3 text-left">
              📍 僅供客戶抵達工作室現場掃描報到（掃描後網址會自動隱藏金鑰，防止店外遠端報到）。首次客與回訪客皆適用 3 秒報到！
            </p>

            <div className="space-y-2">
              <a
                href={checkinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3.5 px-4 rounded-xl font-black text-[#e3b5a1] bg-[#192039] hover:bg-[#232c4e] text-sm shadow-sm transition-colors inline-flex items-center justify-center gap-2"
              >
                <ExternalLink size={16} />
                <span>開啟店內現場報到畫面</span>
              </a>

              {isBossOrAdmin && (
                <div className="space-y-2">
                  <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-slate-600 bg-[#f6f5f0] border border-stone-200/80 rounded-xl py-2 px-3">
                    <Monitor size={13} className="text-[#9aa486]" />
                    <span className="tabular-nums">目前已綁定常駐報到平板：{boundKioskCount} 台</span>
                  </div>
                  {onOpenDeviceSettings && (
                    <button
                      type="button"
                      onClick={onOpenDeviceSettings}
                      className="w-full py-2.5 px-4 rounded-xl font-bold text-rose-700 bg-rose-50 hover:bg-rose-100/80 border border-rose-200/90 text-xs transition-colors inline-flex items-center justify-center gap-1.5"
                    >
                      <span>🔓 管理／解除已綁定裝置</span>
                    </button>
                  )}
                  {onRotateStoreKey && (
                    <button
                      type="button"
                      disabled={isRotatingKey}
                      onClick={onRotateStoreKey}
                      className="w-full py-2.5 px-4 rounded-xl font-bold text-amber-900 bg-amber-50 hover:bg-amber-100/80 border border-amber-200/90 text-xs transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
                    >
                      <RefreshCw size={13} className={isRotatingKey ? 'animate-spin' : ''} />
                      <span>
                        {isRotatingKey ? '更換金鑰中...' : '更換店內報到金鑰（舊立牌 QR 立即失效）'}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'line' && (
          <div className="space-y-3.5">
            <div className="bg-emerald-50/60 p-4 rounded-2xl inline-block border border-[#06C755]/30 mx-auto">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(lineBindUrl)}`}
                alt="官方 LINE 綁定 QR Code"
                className="w-48 h-48 mx-auto rounded-xl bg-white p-1.5"
              />
              <div className="mt-2 text-[11px] font-black text-[#059441]">
                {formattedBasicId
                  ? `官方帳號 ${formattedBasicId}・掃碼自動帶入綁定字詞`
                  : '掃碼加入官方 LINE（後台填 @ID 可自動帶入綁定碼）'}
              </div>
            </div>

            <div className="text-left space-y-1.5">
              <label className="block text-[11px] font-bold text-slate-500">
                選填：輸入手機或長輩編號，QR 會直接幫對方打好綁定碼
              </label>
              <input
                type="text"
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value)}
                placeholder="例如：0912345678 或 SR-0001（不填為通用 QR）"
                className="w-full px-3.5 py-2.5 bg-[#f6f5f0] border border-stone-200/90 focus:bg-white focus:border-[#06C755] rounded-xl text-sm font-bold text-[#192039] outline-none tabular-nums"
              />
            </div>

            <div className="bg-[#faf8f3] border border-stone-200/80 rounded-xl p-3 text-left text-xs text-slate-600 space-y-1 leading-relaxed">
              <p className="font-black text-[#192039]">💡 櫃檯引導話術（3 秒綁定）：</p>
              <p>1. 請客人或家屬掃上方 QR 開啟智理官方 LINE</p>
              <p>
                2. 傳送{' '}
                <span className="font-black text-[#059441]">
                  「{hasValidGuestPhone ? `綁定 ${displayBindTarget}` : '綁定 09xxxxxxxx 或 SR-0001'}」
                </span>
              </p>
              <p>3. 未來預約前一日 13:30 系統自動推播提醒（0 額度綁定回覆）</p>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => triggerCopy('line-guide', buildGuestBindGuideText())}
                className={`w-full py-3.5 px-4 rounded-xl font-black text-sm transition-colors inline-flex items-center justify-center gap-2 shadow-sm ${
                  copiedId === 'line-guide'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#06C755] hover:bg-[#05b34c] text-white'
                }`}
              >
                {copiedId === 'line-guide' ? <Check size={16} /> : <MessageCircle size={16} />}
                <span>
                  {copiedId === 'line-guide' ? '已複製綁定引導文案！' : '複製「LINE 綁定引導文案」傳給舊客'}
                </span>
              </button>
            </div>
          </div>
        )}

        {activeTab === 'intake' && (
          <div className="space-y-3.5">
            <div className="bg-[#f6f5f0] p-4 rounded-2xl inline-block border border-stone-200/80 mx-auto">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(intakeUrl)}`}
                alt="線上行前評估表 QR Code"
                className="w-48 h-48 mx-auto rounded-xl bg-white p-1.5"
              />
              <div className="mt-2.5 text-[11px] font-bold text-slate-500 break-all">
                {intakeUrl}
              </div>
            </div>

            <p className="text-xs text-slate-600 font-bold leading-relaxed bg-[#f6f5f0] border border-stone-200/80 rounded-xl p-3 text-left">
              📝 可於客人預約完成後傳送，讓首次客在家先預填身體狀況與服務同意書（不會觸發到店報到）。
            </p>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => triggerCopy('intake-url', intakeUrl)}
                className={`w-full py-3.5 px-4 rounded-xl font-black text-sm transition-colors inline-flex items-center justify-center gap-2 shadow-sm ${
                  copiedId === 'intake-url'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#9aa486] hover:bg-[#868f74] text-white'
                }`}
              >
                {copiedId === 'intake-url' ? <Check size={16} /> : <Copy size={16} />}
                <span>{copiedId === 'intake-url' ? '已複製行前評估表連結！' : '複製「線上行前評估表」連結'}</span>
              </button>

              <a
                href={intakeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded-xl font-bold text-slate-700 bg-[#f6f5f0] hover:bg-stone-200/75 border border-stone-200/80 text-xs block text-center transition-colors"
              >
                🔗 在新分頁預覽行前評估表
              </a>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2 text-slate-400 text-xs font-bold hover:text-slate-600 transition-colors"
        >
          關閉視窗
        </button>
      </div>
    </div>
  );
}
