// Форматирование «был в сети», рейтинга и коротких описаний сообщений.

export const ONLINE_WINDOW_MS = 90 * 1000; // приложение отмечается каждые 60 секунд

export function isOnline(iso, now = Date.now()) {
  return !!iso && now - new Date(iso).getTime() < ONLINE_WINDOW_MS;
}

// «в сети» / «был(а) 5 мин. назад» / «был(а) 3 ч. назад» / «был(а) 12 авг. в 14:35» (если больше суток)
export function formatLastSeen(iso, now = Date.now()) {
  if (!iso) return 'был(а) недавно';
  const t = new Date(iso).getTime();
  const diff = Math.max(0, now - t);
  if (diff < ONLINE_WINDOW_MS) return 'в сети';
  const min = Math.floor(diff / 60000);
  if (min < 60) return `был(а) ${Math.max(1, min)} мин. назад`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `был(а) ${hours} ч. назад`;
  const d = new Date(t);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  const date = d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
  const time = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  return `был(а) ${date} в ${time}`;
}

export function formatRating(r) {
  const n = Number(r) || 0;
  const text = n.toLocaleString('ru-RU', { minimumFractionDigits: Number.isInteger(n) ? 0 : 1, maximumFractionDigits: 1 });
  return n > 0 ? `+${text}` : text;
}

// Звание по рейтингу. Цвет: больше нуля — зелёный, меньше — красный.
export function ratingInfo(r) {
  const n = Number(r) || 0;
  let title = 'Новичок';
  if (n < 0) title = 'В минусе';
  else if (n >= 2500) title = 'Легенда';
  else if (n >= 1000) title = 'Звезда';
  else if (n >= 500) title = 'Известный';
  else if (n >= 200) title = 'Активный';
  else if (n >= 50) title = 'Участник';
  const color = n > 0 ? 'success.main' : n < 0 ? 'error.main' : 'text.secondary';
  return { title, color, text: formatRating(n) };
}

// Короткое описание сообщения для ответов и превью
export function messageSnippet(m) {
  if (!m) return 'сообщение';
  if (m.deleted_for_everyone) return 'Сообщение удалено';
  switch (m.message_type) {
    case 'voice': return '🎤 Голосовое сообщение';
    case 'image': return '📷 Фото';
    case 'video': return '🎬 Видео';
    case 'file': return `📎 ${m.attachment_name || 'Файл'}`;
    default: return (m.content || '').replace(/\s+/g, ' ').trim() || 'сообщение';
  }
}
