import { RefreshCw, Sparkles, Check, AlertCircle } from 'lucide-react';

export function UpdateBanner({
  updateAvailable,
  latestVersion,
  countdown,
  isBusy,
  dismissed,
  isUpdating,
  onUpdateNow,
  onDismiss,
}) {
  if (!updateAvailable || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)' }}
      className="fixed left-4 right-4 sm:left-auto sm:right-6 sm:max-w-md z-[300] animate-in fade-in slide-in-from-bottom-4 duration-300"
    >
      <div className="bg-[#192039]/95 backdrop-blur-md text-white border border-[#e3b5a1]/40 rounded-2xl shadow-2xl px-4 py-3.5 flex flex-col gap-3">
        <div className="flex items-start gap-3">
          <div className="bg-[#e3b5a1]/15 text-[#e3b5a1] p-2 rounded-xl shrink-0 mt-0.5">
            {isUpdating ? (
              <RefreshCw size={18} className="animate-spin" />
            ) : (
              <Sparkles size={18} />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-sm font-bold text-white leading-snug">
                {isUpdating
                  ? '正在套用最新版本...'
                  : isBusy
                    ? '新版本已就緒，完成編輯後點此更新'
                    : `偵測到新版本，${countdown ?? 5} 秒後自動更新`}
              </p>
            </div>
            {latestVersion && (
              <p className="text-[11px] text-white/55 font-mono mt-0.5">
                v{latestVersion}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={isUpdating}
            onClick={onDismiss}
            className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-300 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-50"
          >
            稍後
          </button>
          <button
            type="button"
            disabled={isUpdating}
            onClick={onUpdateNow}
            className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#e3b5a1] text-[#192039] hover:bg-[#ecc5b3] transition-colors shadow-sm flex items-center gap-1.5 disabled:opacity-60"
          >
            <RefreshCw size={13} className={isUpdating ? 'animate-spin' : ''} />
            立即更新
          </button>
        </div>
      </div>
    </div>
  );
}

export function VersionBadgeButton({
  currentVersion,
  isChecking,
  checkStatus,
  updateAvailable,
  onCheckNow,
  onUpdateNow,
  className = '',
}) {
  const handleClick = () => {
    if (updateAvailable && onUpdateNow) {
      onUpdateNow();
      return;
    }
    if (onCheckNow) {
      onCheckNow();
    }
  };

  let label = `v${currentVersion}`;
  let toneClass = 'bg-white/5 hover:bg-white/10 text-white/50 hover:text-white/80 border-white/10';
  let Icon = RefreshCw;
  let iconClass = isChecking ? 'animate-spin' : '';

  if (isChecking) {
    label = '檢查更新中...';
    toneClass = 'bg-white/10 text-white/80 border-white/20';
  } else if (updateAvailable || checkStatus === 'available') {
    label = '發現新版本・點此更新';
    toneClass = 'bg-[#e3b5a1]/20 hover:bg-[#e3b5a1]/30 text-[#e3b5a1] border-[#e3b5a1]/40';
  } else if (checkStatus === 'latest') {
    label = '已是最新版本';
    toneClass = 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    Icon = Check;
    iconClass = '';
  } else if (checkStatus === 'error') {
    label = '無法檢查更新';
    toneClass = 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    Icon = AlertCircle;
    iconClass = '';
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isChecking}
      title={updateAvailable ? '點此立即套用新版本' : '點擊手動檢查系統更新'}
      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-mono transition-all disabled:opacity-70 ${toneClass} ${className}`}
    >
      <Icon size={11} className={`shrink-0 ${iconClass}`} />
      <span>{label}</span>
    </button>
  );
}
