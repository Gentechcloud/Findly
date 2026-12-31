import { stripRich } from './richText';

// Копирование текста: системный буфер, а если он недоступен — через временное поле
export async function copyText(text) {
  const t = stripRich(String(text ?? ''));
  try { await navigator.clipboard.writeText(t); return true; } catch { /* запасной вариант ниже */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch { return false; }
}

// Путь файла в хранилище из публичной ссылки: …/object/public/<корзина>/<путь>
export function storagePathOf(url) {
  const m = String(url || '').match(/\/object\/(?:public|sign|authenticated)\/([^/]+)\/([^?]+)/);
  return m ? { bucket: m[1], path: decodeURIComponent(m[2]) } : null;
}
