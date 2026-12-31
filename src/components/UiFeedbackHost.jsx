import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Info, X, HelpCircle } from 'lucide-react';
import { subscribeFeedback } from '../utils/uiFeedback';

const TOAST_STYLES = {
  success: {
    wrap: 'bg-[#151b2b]/95 border-emerald-400/45 text-white',
    iconWrap: 'bg-emerald-500/20 text-emerald-300',
    Icon: CheckCircle2
  },
  error: {
    wrap: 'bg-[#2a151b]/95 border-rose-400/50 text-white',
    iconWrap: 'bg-rose-500/20 text-rose-300',
    Icon: XCircle
  },
  warning: {
    wrap: 'bg-[#261f16]/95 border-[#e3b5a1]/55 text-white',
    iconWrap: 'bg-[#e3b5a1]/20 text-[#e3b5a1]',
    Icon: AlertTriangle
  },
  info: {
    wrap: 'bg-[#192039]/95 border-[#9aa486]/50 text-white',
    iconWrap: 'bg-[#9aa486]/20 text-[#c9d2b8]',
    Icon: Info
  }
};

export default function UiFeedbackHost() {
  const [toasts, setToasts] = useState([]);
  const [dialogQueue, setDialogQueue] = useState([]);
  const [promptValue, setPromptValue] = useState('');
  const timersRef = useRef(new Map());
  const inputRef = useRef(null);

  const activeDialog = dialogQueue[0] || null;

  useEffect(() => {
    const timers = timersRef.current;
    const unsub = subscribeFeedback((event) => {
      if (event.kind === 'toast') {
        const t = event.toast;
        setToasts((prev) => [...prev.slice(-3), t]);
        const timer = setTimeout(() => {
          setToasts((prev) => prev.filter((item) => item.id !== t.id));
          timers.delete(t.id);
        }, 3800);
        timers.set(t.id, timer);
      } else if (event.kind === 'dialog') {
        setDialogQueue((prev) => [...prev, event.dialog]);
        if (event.dialog.mode === 'prompt') {
          setPromptValue(event.dialog.defaultValue || '');
        }
      }
    });

    return () => {
      unsub();
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  useEffect(() => {
    if (!activeDialog) return undefined;
    if (activeDialog.mode === 'prompt') {
      const t = setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 40);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [activeDialog]);

  const dismissToast = (id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const closeActiveDialog = (result) => {
    if (!activeDialog) return;
    const next = dialogQueue[1] || null;
    if (next && next.mode === 'prompt') {
      setPromptValue(next.defaultValue || '');
    } else {
      setPromptValue('');
    }
    setDialogQueue((prev) => prev.slice(1));
    activeDialog.resolve(result);
  };

  useEffect(() => {
    if (!activeDialog) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeActiveDialog(activeDialog.mode === 'prompt' ? null : false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <>
      {/* 浮動 Toast 列 */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed top-[max(1rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-[320] flex flex-col gap-2 w-[min(92vw,420px)] pointer-events-none"
        >
          {toasts.map((t) => {
            const cfg = TOAST_STYLES[t.type] || TOAST_STYLES.info;
            const IconComp = cfg.Icon;
            return (
              <div
                key={t.id}
                className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-2xl border backdrop-blur-xl shadow-[0_14px_38px_-10px_rgba(0,0,0,0.5)] animate-fade-up ${cfg.wrap}`}
              >
                <span className={`shrink-0 w-7 h-7 rounded-xl flex items-center justify-center mt-0.5 ${cfg.iconWrap}`}>
                  <IconComp size={16} />
                </span>
                <p className="flex-1 text-sm font-bold leading-snug whitespace-pre-line break-words pt-0.5">
                  {t.message}
                </p>
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  aria-label="關閉提示"
                  className="shrink-0 text-white/45 hover:text-white p-1 rounded-lg transition-colors"
                >
                  <X size={15} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Quiet Luxury Confirm / Prompt 彈窗 */}
      {activeDialog && (
        <div
          className="fixed inset-0 z-[330] bg-[#070d18]/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => closeActiveDialog(activeDialog.mode === 'prompt' ? null : false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-[#faf8f5] border border-stone-200/90 rounded-3xl shadow-[0_28px_70px_-16px_rgba(11,16,29,0.65)] overflow-hidden animate-fade-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#192039] px-5 py-4 flex items-center gap-3">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  activeDialog.tone === 'danger'
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-400/35'
                    : 'bg-[#e3b5a1]/20 text-[#e3b5a1] border border-[#e3b5a1]/35'
                }`}
              >
                {activeDialog.tone === 'danger' ? <AlertTriangle size={18} /> : <HelpCircle size={18} />}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-black text-white tracking-wide truncate">
                  {activeDialog.title}
                </h3>
                <p className="text-[11px] font-semibold text-white/45 tracking-widest uppercase">
                  Smart Recovery
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                closeActiveDialog(activeDialog.mode === 'prompt' ? promptValue : true);
              }}
              className="p-5 sm:p-6 space-y-5"
            >
              <p className="text-sm sm:text-[15px] font-semibold text-[#192039] leading-relaxed whitespace-pre-line">
                {activeDialog.message}
              </p>

              {activeDialog.mode === 'prompt' && (
                <input
                  ref={inputRef}
                  type={activeDialog.inputType || 'text'}
                  value={promptValue}
                  onChange={(e) => setPromptValue(e.target.value)}
                  placeholder={activeDialog.placeholder}
                  className="w-full px-4 py-3 rounded-2xl bg-white border border-stone-300 focus:border-[#192039] focus:ring-2 focus:ring-[#e3b5a1]/45 text-sm font-bold text-[#192039] outline-none transition-all tabular-nums"
                />
              )}

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => closeActiveDialog(activeDialog.mode === 'prompt' ? null : false)}
                  className="px-4 py-2.5 rounded-xl bg-stone-200/80 hover:bg-stone-300/80 text-slate-700 font-bold text-sm transition-colors"
                >
                  {activeDialog.cancelText}
                </button>
                <button
                  type="submit"
                  className={`px-5 py-2.5 rounded-xl font-black text-sm shadow-sm transition-all active:scale-[0.98] ${
                    activeDialog.tone === 'danger'
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-[#192039] hover:bg-[#242e4f] text-[#e3b5a1]'
                  }`}
                >
                  {activeDialog.confirmText}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
