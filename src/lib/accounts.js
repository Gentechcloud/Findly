// Несколько аккаунтов на одном устройстве (как в Telegram / VK): до 4.
// Сессии хранятся в localStorage этого браузера/приложения; переключение — через supabase.auth.setSession.
const KEY = 'findly-accounts';
export const MAX_ACCOUNTS = 4;

export function loadAccounts() {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
function save(list) { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_ACCOUNTS))); } catch { /* ignore */ } }

export function upsertAccount(session, extra = {}) {
  if (!session?.user) return loadAccounts();
  const list = loadAccounts();
  const i = list.findIndex((a) => a.id === session.user.id);
  const prev = i >= 0 ? list[i] : {};
  const next = {
    ...prev, ...extra, id: session.user.id, email: session.user.email || prev.email,
    access_token: session.access_token, refresh_token: session.refresh_token,
  };
  if (i >= 0) list[i] = next; else if (list.length < MAX_ACCOUNTS) list.push(next);
  save(list);
  return list;
}

export function removeAccount(id) {
  const list = loadAccounts().filter((a) => a.id !== id);
  save(list);
  return list;
}
