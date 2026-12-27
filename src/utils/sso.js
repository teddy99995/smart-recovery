import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';

export function sanitizePublicTeamMember(m) {
  if (!m || !m.id) return null;
  return {
    id: String(m.id),
    name: String(m.name || m.id),
    role: m.role || 'advisor',
    sortOrder: m.sortOrder !== undefined ? m.sortOrder : 999,
    avatarUrl: typeof m.avatarUrl === 'string' ? m.avatarUrl : '',
    bio: typeof m.bio === 'string' ? m.bio : '',
    specialties: Array.isArray(m.specialties) ? m.specialties.slice(0, 3) : []
  };
}

let lastSyncedPublicTeamJson = '';

export async function syncPublicTeamDoc(db, members, { force = false } = {}) {
  if (!db || !Array.isArray(members)) return;
  const sanitized = members.map(sanitizePublicTeamMember).filter(Boolean);
  const payloadJson = JSON.stringify(sanitized);
  if (!force && payloadJson === lastSyncedPublicTeamJson) return;
  await setDoc(
    doc(db, 'settings', 'publicTeam'),
    {
      members: sanitized,
      updatedAt: new Date().toISOString()
    },
    { merge: true }
  );
  lastSyncedPublicTeamJson = payloadJson;
}

function generateRandomToken() {
  const bytes = new Uint8Array(24);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function openWithSso(
  db,
  { targetBaseUrl, user, params = {}, newTab = true }
) {
  if (!targetBaseUrl) return;
  const base = String(targetBaseUrl).replace(/\/+$/, '');
  const search = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v) !== '') {
      search.set(k, String(v));
    }
  });

  if (!user?.id) {
    const fallbackUrl = `${base}/${search.toString() ? `?${search.toString()}` : ''}`;
    if (newTab) {
      window.open(fallbackUrl, '_blank', 'noopener,noreferrer');
    } else {
      window.location.href = fallbackUrl;
    }
    return;
  }

  // 先同步開空白視窗，避免 iOS Safari 擋下非同步彈窗
  const win = newTab ? window.open('about:blank', '_blank') : null;
  if (win) {
    try {
      win.opener = null;
    } catch {
      // ignore opener restrictions
    }
  }

  let targetUrl;
  try {
    const token = generateRandomToken();
    const now = Date.now();
    await setDoc(doc(db, 'sso_tokens', token), {
      userId: String(user.id),
      name: String(user.name || user.id),
      role: String(user.role || 'advisor'),
      createdAt: now,
      expiresAt: now + 30_000
    });
    search.set('sso', token);
    targetUrl = `${base}/?${search.toString()}`;
  } catch (err) {
    console.error('建立 SSO 一次性金鑰失敗：', err);
    targetUrl = `${base}/${search.toString() ? `?${search.toString()}` : ''}`;
  }

  if (win) {
    win.location.href = targetUrl;
  } else {
    window.location.href = targetUrl;
  }
}

export async function consumeSsoToken(db, token) {
  const cleanToken = String(token || '').trim();
  if (!db || !cleanToken || !/^[a-f0-9]{16,96}$/i.test(cleanToken)) return null;

  const ref = doc(db, 'sso_tokens', cleanToken);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const data = snap.data() || {};
    // 一次性使用：無論是否過期立刻刪除
    await deleteDoc(ref).catch(() => {});
    if (Date.now() > Number(data.expiresAt || 0) || !data.userId) {
      return null;
    }
    return {
      id: String(data.userId),
      name: String(data.name || data.userId),
      role: String(data.role || 'advisor')
    };
  } catch (err) {
    console.error('驗證 SSO 一次性金鑰失敗：', err);
    return null;
  }
}
