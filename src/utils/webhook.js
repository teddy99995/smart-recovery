import { isTestClientPhone } from './testClients';

export const WEBHOOK_URL =
  import.meta.env.VITE_WEBHOOK_URL ||
  "https://script.google.com/macros/s/AKfycbz44rH6SVbcFQPUkdoxB7GVyeFuhZ-eO2lKqpYvFI-xDKHs1TP6eeV8HMLy5roCBIGyEQ/exec";

export function sendWebhook(payload) {
  if (
    payload?.isTestClient ||
    isTestClientPhone(payload?.phone) ||
    String(payload?.appointmentId || '').startsWith('test_')
  ) {
    return Promise.resolve();
  }
  if (!WEBHOOK_URL || !WEBHOOK_URL.startsWith('http')) return Promise.resolve();
  return fetch(WEBHOOK_URL, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }).catch((err) => {
    console.warn('Webhook 傳送失敗（已略過）：', err);
  });
}
