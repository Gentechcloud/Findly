// Сроки жизни статуса (часы) и варианты видимости
export const STORY_HOURS = [6, 12, 24, 48, 72];
export const STORY_VISIBILITY = [
  { id: 'friends', label: 'Друзья' },
  { id: 'everyone', label: 'Все' },
  { id: 'nobody', label: 'Только я' },
];
export const STORY_BG = ['#D97757', '#3B82F6', '#10B981', '#8B5CF6', '#EF4444', '#111827'];

const KEY = 'findly-story-prefs';
export function loadStoryPrefs() {
  try { return { hours: 24, visibility: 'friends', ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch { return { hours: 24, visibility: 'friends' }; }
}
export function saveStoryPrefs(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* ignore */ } }

// Сгруппировать ленту по авторам: свои первыми, затем с непросмотренными
export function groupStories(rows, myId) {
  const map = new Map();
  for (const r of rows || []) {
    if (!map.has(r.user_id)) map.set(r.user_id, { user_id: r.user_id, username: r.username, first_name: r.first_name, last_name: r.last_name, avatar_url: r.avatar_url, items: [] });
    map.get(r.user_id).items.push(r);
  }
  const groups = [...map.values()].map((g) => ({ ...g, unseen: g.items.some((i) => !i.viewed), mine: g.user_id === myId }));
  return groups.sort((a, b) => (b.mine - a.mine) || (b.unseen - a.unseen));
}

export function hoursLeft(iso) {
  const h = Math.max(0, (new Date(iso) - Date.now()) / 3600000);
  return h >= 1 ? `${Math.ceil(h)} ч` : `${Math.max(1, Math.ceil(h * 60))} мин`;
}
