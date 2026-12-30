import { useEffect, useState } from 'react';
import { Download, Share, X, PlusSquare } from 'lucide-react';

const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const checkIsStandalone = () => {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)').matches ||
      window.navigator?.standalone === true
  );
};

const checkIsIos = () => {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent || '');
};

const checkIsDismissed = (storageKey) => {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return false;
    const savedAt = Number(raw);
    if (!Number.isFinite(savedAt)) return false;
    return Date.now() - savedAt < DISMISS_TTL_MS;
  } catch {
    return false;
  }
};

export default function PwaInstallPrompt({
  appName = '智理預約',
  subtitle = '加到主畫面，開啟無網址列全螢幕精品 App',
  storageKey = 'sr_recovery_pwa_dismiss_v1',
  variant = 'floating',
  hidden = false
}) {
  const [isStandalone, setIsStandalone] = useState(checkIsStandalone);
  const [isDismissed, setIsDismissed] = useState(() => checkIsDismissed(storageKey));
  const [isIos] = useState(checkIsIos);
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showIosGuide, setShowIosGuide] = useState(false);

  useEffect(() => {
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const handleInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  if (hidden || isStandalone || isDismissed || (!deferredPrompt && !isIos)) {
    return null;
  }

  const handleDismiss = () => {
    try {
      localStorage.setItem(storageKey, String(Date.now()));
    } catch {
      // ignore storage errors
    }
    setIsDismissed(true);
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) {
      setShowIosGuide((prev) => !prev);
      return;
    }
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice?.outcome === 'accepted') {
        setIsStandalone(true);
      }
      setDeferredPrompt(null);
    } catch {
      setDeferredPrompt(null);
    }
  };

  if (variant === 'inline') {
    return (
      <div className="bg-white/95 border border-[#e3b5a1]/45 rounded-2xl px-3.5 py-2.5 shadow-[0_4px_16px_-8px_rgba(11,22,40,0.12)]">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#0b1628] border border-[#e3b5a1]/35 p-1 shrink-0 overflow-hidden">
              <img src="/logo.png" alt={appName} className="w-full h-full object-contain" />
            </div>
            <p className="text-[11px] sm:text-xs font-bold text-[#0b1628] truncate">
              {subtitle}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleInstallClick}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0b1628] hover:bg-[#192039] text-[#e3b5a1] text-[11px] font-black transition-colors whitespace-nowrap"
            >
              {deferredPrompt ? <Download size={12} /> : <Share size={12} />}
              <span>{deferredPrompt ? '安裝' : showIosGuide ? '收合' : '指引'}</span>
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="隱藏加入主畫面提示"
              className="p-1 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors"
            >
              <X size={14} />
            </button>
          </div>
        </div>
        {!deferredPrompt && isIos && showIosGuide && (
          <div className="mt-2 pt-2 border-t border-stone-200/70 text-[11px] text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1">
              <Share size={12} className="text-[#8e5b46]" /> Safari 點「分享」
            </span>
            <span className="inline-flex items-center gap-1">
              <PlusSquare size={12} className="text-[#8e5b46]" /> 選「加入主畫面」
            </span>
          </div>
        )}
      </div>
    );
  }

  return (
    <aside
      aria-label={`安裝 ${appName} App`}
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-5 right-3 left-3 sm:left-auto sm:w-[22rem] z-40 animate-sheet-up"
    >
      <div className="brand-card-surface rounded-2xl border border-[#e3b5a1]/35 p-3.5 shadow-[0_18px_45px_-12px_rgba(0,0,0,0.65)] text-white relative overflow-hidden">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#0b1628] border border-[#e3b5a1]/40 p-1 shrink-0 overflow-hidden">
            <img src="/logo.png" alt={appName} className="w-full h-full object-contain" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-black tracking-wide text-white truncate">
              安裝「{appName}」桌面 App
            </p>
            <p className="text-[11px] text-white/65 leading-snug mt-0.5">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="暫時隱藏安裝提示"
            className="w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/[0.14] text-white/60 hover:text-white flex items-center justify-center shrink-0 transition-colors"
          >
            <X size={14} />
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={handleInstallClick}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-gradient-to-r from-[#e3b5a1] to-[#d9a690] text-[#0b1628] text-xs font-black shadow-sm hover:brightness-105 transition-all"
          >
            {deferredPrompt ? <Download size={14} /> : <Share size={14} />}
            <span>{deferredPrompt ? '一鍵安裝 App' : showIosGuide ? '收合安裝指引' : '查看 iOS 安裝指引'}</span>
          </button>
        </div>

        {!deferredPrompt && isIos && showIosGuide && (
          <div className="mt-2.5 pt-2.5 border-t border-white/10 text-[11px] text-white/80 space-y-1 leading-relaxed">
            <p className="flex items-center gap-1.5">
              <Share size={12} className="text-[#e3b5a1] shrink-0" />
              <span>1. 點擊 Safari 下方「分享」按鈕</span>
            </p>
            <p className="flex items-center gap-1.5">
              <PlusSquare size={12} className="text-[#e3b5a1] shrink-0" />
              <span>2. 選擇「加入主畫面」，即可全螢幕啟動</span>
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
