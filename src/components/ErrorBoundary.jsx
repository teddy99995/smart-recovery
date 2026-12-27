import { Component } from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || ''
    };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleHardRefresh = async () => {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {
      // ignore cleanup failures
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isChunkError = /loading chunk|failed to fetch dynamically imported module|importing a module script failed/i.test(
      this.state.errorMessage
    );

    return (
      <div className="min-h-screen bg-[#151b2b] text-white flex items-center justify-center p-6 font-sans">
        <div className="w-full max-w-md bg-[#192039] border border-[#e3b5a1]/35 rounded-3xl p-8 text-center shadow-[0_24px_60px_-16px_rgba(0,0,0,0.6)] space-y-5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#e3b5a1]/15 border border-[#e3b5a1]/35 flex items-center justify-center text-[#e3b5a1]">
            <AlertTriangle size={28} />
          </div>
          <div className="space-y-2">
            <p className="text-[11px] font-bold tracking-[0.22em] text-[#9aa486] uppercase">
              Smart Recovery
            </p>
            <h1 className="text-xl font-black text-white">
              {isChunkError ? '系統剛完成版本更新' : '畫面暫時發生異常'}
            </h1>
            <p className="text-sm text-white/70 leading-relaxed">
              {isChunkError
                ? '偵測到新版本模組已上線，請點擊下方按鈕重新載入以取得最新畫面。'
                : '這可能是暫時性網路波動或快取失效所致，重新整理即可恢復正常。'}
            </p>
          </div>
          {this.state.errorMessage && !isChunkError && (
            <p className="text-[11px] text-white/45 bg-black/25 border border-white/10 rounded-xl px-3 py-2 break-words font-mono">
              {this.state.errorMessage.slice(0, 140)}
            </p>
          )}
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full py-3 px-4 rounded-xl bg-[#e3b5a1] hover:bg-[#ebc3b1] text-[#192039] font-black text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              <RefreshCw size={16} />
              立即重新載入
            </button>
            <button
              type="button"
              onClick={this.handleHardRefresh}
              className="w-full py-2.5 px-4 rounded-xl bg-white/5 hover:bg-white/10 text-white/70 border border-white/10 font-bold text-xs transition-colors"
            >
              清除快取並強制重整
            </button>
          </div>
        </div>
      </div>
    );
  }
}
