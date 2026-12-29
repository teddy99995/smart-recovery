import { doc, getDoc, setDoc } from 'firebase/firestore';
import { SESSION_STORAGE_KEY, normalizeContact } from './shared';

export const DEVICE_ID_STORAGE_KEY = 'sr_device_id';

const generateRandomHex = (byteLength = 6) => {
  const bytes = new Uint8Array(byteLength);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
};

export function getOrCreateDeviceId(storageKey = DEVICE_ID_STORAGE_KEY) {
  try {
    const existing = localStorage.getItem(storageKey);
    if (existing && typeof existing === 'string' && existing.trim().length >= 8) {
      return existing.trim();
    }
    const created = `dev_${generateRandomHex(6)}`;
    localStorage.setItem(storageKey, created);
    return created;
  } catch {
    return `dev_${generateRandomHex(6)}`;
  }
}

export function detectDeviceLabel() {
  if (typeof navigator === 'undefined') return '未知裝置';
  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';

  let os = '未知裝置';
  if (/iPad/i.test(ua) || (platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    os = 'iPad';
  } else if (/iPhone/i.test(ua)) {
    os = 'iPhone';
  } else if (/Android/i.test(ua)) {
    os = 'Android';
  } else if (/Macintosh|Mac OS X/i.test(ua)) {
    os = 'Mac';
  } else if (/Windows/i.test(ua)) {
    os = 'Windows';
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
  }

  let browser = '';
  if (/Line\//i.test(ua)) {
    browser = 'LINE';
  } else if (/Edg\//i.test(ua)) {
    browser = 'Edge';
  } else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) {
    browser = 'Chrome';
  } else if (/Firefox\//i.test(ua)) {
    browser = 'Firefox';
  } else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) {
    browser = 'Safari';
  }

  if (os === '未知裝置' && !browser) return '未知裝置';
  return browser ? `${os} · ${browser}` : os;
}

export function readStaffSession(storageKey = SESSION_STORAGE_KEY) {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    if (raw.startsWith('{')) {
      const parsed = JSON.parse(raw);
      const id = parsed?.id || parsed?.userId || '';
      if (!id) return null;
      return {
        id: String(id),
        name: String(parsed?.name || id),
        role: String(parsed?.role || 'advisor'),
        deviceId: typeof parsed?.deviceId === 'string' ? parsed.deviceId : '',
        loginAt: Number(parsed?.loginAt) || 0
      };
    }
    return {
      id: String(raw),
      name: String(raw),
      role: 'advisor',
      deviceId: '',
      loginAt: 0
    };
  } catch {
    return null;
  }
}

export function writeStaffSession(
  user,
  { storageKey = SESSION_STORAGE_KEY, deviceId, loginAt } = {}
) {
  if (!user?.id) return null;
  const resolvedDeviceId = deviceId || getOrCreateDeviceId();
  const resolvedLoginAt = Number.isFinite(Number(loginAt)) ? Number(loginAt) : Date.now();
  const payload = {
    id: String(user.id),
    name: String(user.name || user.id),
    role: String(user.role || 'advisor'),
    deviceId: resolvedDeviceId,
    loginAt: resolvedLoginAt
  };
  try {
    localStorage.setItem(storageKey, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
  return payload;
}

export async function registerStaffDevice(db, userId, appName = '預約系統') {
  if (!db || !userId) return;
  try {
    const deviceId = getOrCreateDeviceId();
    const label = detectDeviceLabel();
    const userRef = doc(db, 'users', String(userId));
    const snap = await getDoc(userRef);
    if (!snap.exists()) return;
    const data = snap.data() || {};
    const existing = Array.isArray(data.boundDevices) ? data.boundDevices : [];
    const nextEntry = {
      deviceId,
      label,
      app: appName,
      lastLoginAt: new Date().toISOString()
    };
    const merged = [
      nextEntry,
      ...existing.filter((d) => d && d.deviceId && d.deviceId !== deviceId)
    ]
      .sort((a, b) => String(b.lastLoginAt || '').localeCompare(String(a.lastLoginAt || '')))
      .slice(0, 10);
    await setDoc(userRef, { boundDevices: merged }, { merge: true });
  } catch {
    // best-effort device registration
  }
}

export async function unregisterStaffDevice(db, userId) {
  if (!db || !userId) return;
  try {
    const deviceId = getOrCreateDeviceId();
    const userRef = doc(db, 'users', String(userId));
    const snap = await getDoc(userRef);
    if (!snap.exists()) return;
    const data = snap.data() || {};
    const existing = Array.isArray(data.boundDevices) ? data.boundDevices : [];
    const filtered = existing.filter((d) => d && d.deviceId && d.deviceId !== deviceId);
    if (filtered.length !== existing.length) {
      await setDoc(userRef, { boundDevices: filtered }, { merge: true });
    }
  } catch {
    // best-effort device removal
  }
}

export function isSessionRevoked(userData, session) {
  if (!userData) return true;
  const loginAt = Number(session?.loginAt || 0);
  const revokedBefore = Number(userData.sessionRevokedBefore || 0);
  if (revokedBefore > loginAt) return true;
  const deviceId = session?.deviceId || '';
  if (deviceId && userData.revokedDeviceIds && typeof userData.revokedDeviceIds === 'object') {
    const deviceRevokedAt = Number(userData.revokedDeviceIds[deviceId] || 0);
    if (deviceRevokedAt > loginAt) return true;
  }
  return false;
}

export function maskClientPhone(raw) {
  const digits = normalizeContact(raw || '');
  if (digits.length >= 10) {
    return `${digits.slice(0, 4)}-***-${digits.slice(-3)}`;
  }
  return digits || String(raw || '');
}

export function maskClientName(raw) {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  if (clean.length === 1) return clean;
  if (clean.length === 2) return `${clean[0]}○`;
  return `${clean[0]}${'○'.repeat(Math.min(clean.length - 2, 3))}${clean[clean.length - 1]}`;
}

export function isPassportNameMatch(inputName, realName) {
  const cleanInput = String(inputName || '').trim().toLowerCase();
  const cleanReal = String(realName || '').trim().toLowerCase();
  if (!cleanInput || !cleanReal) return false;
  const hasCjk = /[\u4e00-\u9fff]/.test(cleanInput);
  if (hasCjk) {
    if (cleanInput.length < 1) return false;
  } else if (cleanInput.length < 2) {
    return false;
  }
  return cleanReal.includes(cleanInput) || cleanInput.includes(cleanReal);
}
