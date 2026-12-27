/**
 * Quiet Luxury 全域回饋工具（Toast / Confirm / Prompt）。
 * 純 JS pub/sub 單例，零 React Context 耦合，可直接從 hooks 或事件處理器呼叫。
 */

const listeners = new Set();
let toastSeq = 0;
let dialogSeq = 0;

function emit(event) {
  listeners.forEach((fn) => {
    try {
      fn(event);
    } catch {
      // ignore subscriber errors
    }
  });
}

export function subscribeFeedback(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function inferToastType(message) {
  const s = String(message || '');
  if (s.includes('✅') || s.includes('成功') || s.includes('已複製') || s.includes('已儲存') || s.includes('已完成')) {
    return 'success';
  }
  if (s.includes('❌') || s.includes('失敗') || s.includes('錯誤') || s.includes('異常') || s.includes('不支援')) {
    return 'error';
  }
  if (s.includes('⚠️') || s.includes('請先') || s.includes('請輸入') || s.includes('請選擇') || s.includes('尚未') || s.includes('注意') || s.includes('未授權')) {
    return 'warning';
  }
  return 'info';
}

export function showToast(message, type) {
  const text = String(message ?? '').trim();
  if (!text) return;
  const resolvedType = type || inferToastType(text);
  const id = ++toastSeq;
  emit({ kind: 'toast', toast: { id, message: text, type: resolvedType } });
}

function inferDangerTone(text) {
  return /刪除|永久|解除|取消|更換|移出|⚠️|退回|復原/.test(String(text || ''));
}

export function confirmDialog(optionsOrMessage) {
  const opts =
    typeof optionsOrMessage === 'string'
      ? { message: optionsOrMessage }
      : (optionsOrMessage || {});
  const message = String(opts.message || '');
  const tone = opts.tone || (inferDangerTone(message) ? 'danger' : 'default');
  const id = ++dialogSeq;

  return new Promise((resolve) => {
    emit({
      kind: 'dialog',
      dialog: {
        id,
        mode: 'confirm',
        title: opts.title || (tone === 'danger' ? '請再次確認' : '確認操作'),
        message,
        confirmText: opts.confirmText || (tone === 'danger' ? '確認執行' : '確定'),
        cancelText: opts.cancelText || '取消',
        tone,
        resolve
      }
    });
  });
}

export function promptDialog(optionsOrMessage, defaultValue = '') {
  const opts =
    typeof optionsOrMessage === 'string'
      ? { message: optionsOrMessage, defaultValue }
      : { defaultValue, ...(optionsOrMessage || {}) };
  const id = ++dialogSeq;

  return new Promise((resolve) => {
    emit({
      kind: 'dialog',
      dialog: {
        id,
        mode: 'prompt',
        title: opts.title || '請輸入資訊',
        message: String(opts.message || ''),
        placeholder: opts.placeholder || '',
        defaultValue: String(opts.defaultValue ?? ''),
        inputType: opts.inputType || 'text',
        confirmText: opts.confirmText || '確定',
        cancelText: opts.cancelText || '取消',
        tone: opts.tone || 'default',
        resolve
      }
    });
  });
}
