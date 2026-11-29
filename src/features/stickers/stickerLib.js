import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';

const SOUND_KEY = 'findly_sticker_sound';
export const stickerSoundEnabled = () => { try { return localStorage.getItem(SOUND_KEY) !== 'off'; } catch { return true; } };
export const setStickerSoundEnabled = (on) => { try { localStorage.setItem(SOUND_KEY, on ? 'on' : 'off'); } catch { /* приватный режим */ } };
export const isVideoUrl = (u) => /\.(mp4|webm|mov|m4v)(\?|$)/i.test(u || '');

export const STICKER_FIELDS = 'id, image_url, media_type, sound_url, sound_start, emoji, position';
export const PACK_SELECT = `id, owner_id, title, share_code, stickers(${STICKER_FIELDS})`;
const sortPack = (p) => ({ ...p, stickers: [...(p.stickers || [])].sort((a, b) => a.position - b.position) });

// Звук стикера: строго до 3 секунд. Каждый стикер-сообщение звучит один раз за сеанс (force — повтор по тройному тапу).
const played = new Set();
let current = null;
export function playStickerSound({ id, url, start = 0, force = false }) {
  if (!url) return;
  if (!force && (!stickerSoundEnabled() || played.has(id))) return;
  played.add(id);
  try { current?.pause(); } catch { /* ничего не играло */ }
  const a = new Audio(url);
  current = a;
  a.preload = 'auto';
  const go = () => { try { a.currentTime = start || 0; } catch { /* метаданные ещё не готовы */ } a.play().catch(() => {}); };
  a.addEventListener('canplay', go, { once: true });
  setTimeout(() => { try { a.pause(); } catch { /* уже остановлен */ } }, 3000);
}

// Мои наборы (созданные и добавленные)
export function useStickerPacks(myId, enabled = true) {
  const [packs, setPacks] = useState([]);
  const [loading, setLoading] = useState(false);
  const reload = useCallback(async () => {
    if (!myId) return;
    setLoading(true);
    const { data } = await supabase.from('user_sticker_packs')
      .select(`added_at, sticker_packs(${PACK_SELECT})`).eq('user_id', myId).order('added_at', { ascending: true });
    setPacks((data || []).map((r) => r.sticker_packs).filter(Boolean).map(sortPack));
    setLoading(false);
  }, [myId]);
  useEffect(() => { if (enabled) reload(); }, [enabled, reload]);
  return { packs, loading, reload };
}

export async function fetchPack({ id, code, stickerId }) {
  if (stickerId) {
    const { data: st } = await supabase.from('stickers').select('pack_id').eq('id', stickerId).maybeSingle();
    if (!st) return null;
    id = st.pack_id;
  }
  const q = supabase.from('sticker_packs').select(PACK_SELECT);
  const { data } = await (id ? q.eq('id', id) : q.eq('share_code', code)).maybeSingle();
  return data ? sortPack(data) : null;
}
