import { addDoc, collection } from 'firebase/firestore';
import { getLocalDateStr } from './shared';

/**
 * Fire-and-forget audit logger for sensitive staff/admin actions.
 * Writes to Firestore `audit_logs` without blocking UI flows.
 */
export function logAuditEvent(
  db,
  { actorId, actorName, action, target, detail, system = 'smart-recovery' } = {}
) {
  if (!db || !action) return;
  try {
    addDoc(collection(db, 'audit_logs'), {
      actorId: actorId || 'unknown',
      actorName: actorName || '未知',
      action,
      target: target || '',
      detail: detail || '',
      system,
      createdAt: new Date().toISOString(),
      dateStr: getLocalDateStr()
    }).catch((err) => {
      console.warn('audit_logs 寫入失敗：', err);
    });
  } catch (err) {
    console.warn('audit_logs 寫入異常：', err);
  }
}
