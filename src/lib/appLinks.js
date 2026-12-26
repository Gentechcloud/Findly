// Ссылки на мессенджер и на материалы форума:
//   https://gentechcloud.github.io/Findly/                  — сам мессенджер
//   https://gentechcloud.github.io/Findly/forum/topic/5     — тема № 5
//   https://gentechcloud.github.io/Findly/forum/thread/17   — тред № 17
//   https://gentechcloud.github.io/Findly/forum/post/142    — сообщение № 142
export const APP_URL = (import.meta.env.VITE_APP_URL || 'https://gentechcloud.github.io/Findly/').replace(/\/?$/, '/');
export const forumLink = (kind, num) => `${APP_URL}forum/${kind}/${num}`;

const KEY = 'findly-pending-forum';

export function parseForumPath(pathname) {
  const m = String(pathname || '').match(/\/forum\/(topic|thread|post)\/(\d+)\/?$/);
  return m ? { kind: m[1], num: Number(m[2]) } : null;
}

// Пришли по ссылке форума: запоминаем (до входа в аккаунт) и возвращаем адрес к корню приложения
export function captureForumLink() {
  const link = parseForumPath(window.location.pathname);
  if (!link) return;
  try { localStorage.setItem(KEY, JSON.stringify({ ...link, at: Date.now() })); } catch { /* ignore */ }
  try { window.history.replaceState(null, '', import.meta.env.BASE_URL || '/'); } catch { /* ignore */ }
}

// Ссылка пришла из Android (appUrlOpen): findly://forum/thread/17 или https://…/Findly/forum/thread/17
export function handleIncomingUrl(url) {
  let path = '';
  try { const u = new URL(url); path = u.protocol === 'findly:' ? `/${u.host}${u.pathname}` : u.pathname; } catch { return false; }
  const link = parseForumPath(path);
  if (!link) return false;
  try { localStorage.setItem(KEY, JSON.stringify({ ...link, at: Date.now() })); } catch { /* ignore */ }
  window.dispatchEvent(new CustomEvent('findly:pending-forum'));
  return true;
}

export function takePendingForumLink() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    localStorage.removeItem(KEY);
    const v = JSON.parse(raw);
    return Date.now() - v.at < 24 * 3600 * 1000 ? { kind: v.kind, num: v.num } : null;
  } catch { return null; }
}

// Показываем в адресной строке текущее место в форуме (без перезагрузки)
export function setForumAddress(kind, num) {
  try {
    const path = kind ? `${import.meta.env.BASE_URL || '/'}forum/${kind}/${num}` : (import.meta.env.BASE_URL || '/');
    window.history.replaceState(null, '', path);
  } catch { /* ignore */ }
}

// Поделиться: системное меню «Поделиться», иначе — в буфер обмена
export async function shareLink(url, title) {
  try {
    if (navigator.share) { await navigator.share({ title, url }); return 'shared'; }
  } catch (e) { if (e?.name === 'AbortError') return 'cancel'; }
  try { await navigator.clipboard.writeText(url); return 'copied'; } catch { return 'failed'; }
}
