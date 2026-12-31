import { supabase } from '../../lib/supabaseClient';

export const SORTS = [{ id: 'hot', label: 'Горячее' }, { id: 'new', label: 'Новое' }, { id: 'top', label: 'Топ' }];

// Задания дня считают просмотры и прочтения: отправляем пачками, чтобы не слать запрос на каждый пост
const pending = { scroll_feed: 0, timer: null };
export function countSeenPost() {
  pending.scroll_feed += 1;
  clearTimeout(pending.timer);
  pending.timer = setTimeout(flushSeen, 4000);
  if (pending.scroll_feed >= 10) flushSeen();
}
export function flushSeen() {
  clearTimeout(pending.timer);
  const n = pending.scroll_feed; pending.scroll_feed = 0;
  if (n > 0) supabase.rpc('task_progress', { p_task: 'scroll_feed', p_inc: n });
}
const readIds = new Set();
export function countReadThread(id) {
  if (readIds.has(id)) return;
  readIds.add(id);
  supabase.rpc('task_progress', { p_task: 'read_threads', p_inc: 1 });
}

// Плоский список комментариев → дерево веток
export function buildTree(list) {
  const byId = new Map(list.map((c) => [c.id, { ...c, children: [] }]));
  const roots = [];
  for (const c of byId.values()) {
    const parent = c.parent_id && byId.get(c.parent_id);
    if (parent) parent.children.push(c); else roots.push(c);
  }
  return roots;
}

export function scoreText(n) {
  const v = Number(n) || 0;
  return Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1).replace('.0', '')}к` : String(v);
}
