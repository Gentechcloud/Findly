// Отправка push через Firebase Cloud Messaging (HTTP v1) без сторонних библиотек.
// Нужен JSON сервисного аккаунта Firebase (секрет FCM_SERVICE_ACCOUNT).
export type ServiceAccount = { project_id: string; client_email: string; private_key: string };

const b64url = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const enc = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)));

export async function makeJwt(sa: ServiceAccount, nowSec: number): Promise<string> {
  const pem = sa.private_key.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const head = enc({ alg: 'RS256', typ: 'JWT' });
  const body = enc({
    iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token', iat: nowSec, exp: nowSec + 3600,
  });
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(sig)}`;
}

let cached: { token: string; exp: number } | null = null;
export async function accessToken(sa: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.exp - 60 > now) return cached.token;
  const jwt = await makeJwt(sa, now);
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error(`FCM auth: ${JSON.stringify(j)}`);
  cached = { token: j.access_token, exp: now + (j.expires_in || 3600) };
  return cached.token;
}

export type Push = { title: string; body: string; channel: 'messages' | 'calls'; tag?: string; data?: Record<string, string> };

export function buildMessage(deviceToken: string, p: Push) {
  return {
    message: {
      token: deviceToken,
      notification: { title: p.title, body: p.body },
      data: p.data || {},
      android: {
        priority: 'HIGH',
        ttl: p.channel === 'calls' ? '30s' : '86400s',
        notification: { channel_id: p.channel, tag: p.tag, icon: 'ic_stat_findly', color: '#4355B9', sound: 'default' },
      },
    },
  };
}

// true — токен устарел, его надо удалить
export async function sendFcm(sa: ServiceAccount, deviceToken: string, p: Push): Promise<{ ok: boolean; dead: boolean }> {
  const at = await accessToken(sa);
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: 'POST', headers: { authorization: `Bearer ${at}`, 'content-type': 'application/json' },
    body: JSON.stringify(buildMessage(deviceToken, p)),
  });
  if (r.ok) return { ok: true, dead: false };
  const j = await r.json().catch(() => ({}));
  const code = JSON.stringify(j);
  return { ok: false, dead: r.status === 404 || /UNREGISTERED|INVALID_ARGUMENT/.test(code) };
}
