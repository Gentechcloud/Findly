// Ссылки-приглашения: ?join=КОД (публичный чат/канал) и ?sticker=КОД (набор стикеров).
// Приложение лежит на GitHub Pages, поэтому используем обычный query-параметр.
export function buildLink(kind, code) {
  const base = `${window.location.origin}${import.meta.env.BASE_URL || '/'}`;
  return `${base}?${kind}=${encodeURIComponent(code)}`;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }
}

// Забираем код из адресной строки и убираем его, чтобы он не сработал дважды
const KEY = 'findly_pending_link';
export function captureIncomingLink() {
  const params = new URLSearchParams(window.location.search);
  for (const kind of ['join', 'sticker']) {
    const code = params.get(kind);
    if (code) {
      sessionStorage.setItem(KEY, JSON.stringify({ kind, code }));
      params.delete(kind);
      const qs = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`);
      break;
    }
  }
}
export function takePendingLink() {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

// Открыть форум (с переходом к теме/треду) из любого места приложения
export function openForum(target = null) {
  window.dispatchEvent(new CustomEvent('findly:open-forum', { detail: target }));
}
