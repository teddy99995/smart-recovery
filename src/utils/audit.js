import { addDoc, collection } from 'firebase/firestore';
import { getLocalDateStr } from './shared';

/**
 * Fire-and-forget audit logger for sensitive staff/admin actions.
 * Writes to Firestore `audit_logs` without blocking UI flows.
 */
export function logAuditEvent(
  db,
  {
    actorId,
    actorName,
    actor,
    action,
    target,
    targetType,
    targetId,
    detail,
    summary,
    system = 'smart-recovery'
  } = {}
) {
  if (!db || !action) return;
  try {
    const resolvedActorId = actorId || actor?.id || 'unknown';
    const resolvedActorName = actorName || actor?.name || '未知';
    const resolvedTarget =
      target || (targetType && targetId ? `${targetType}:${targetId}` : targetId || '');
    const resolvedDetail = detail || summary || '';

    addDoc(collection(db, 'audit_logs'), {
      actorId: resolvedActorId,
      actorName: resolvedActorName,
      action,
      target: resolvedTarget,
      detail: resolvedDetail,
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
