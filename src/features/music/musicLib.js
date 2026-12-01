import { supabase } from '../../lib/supabaseClient';
import { parseId3, id3Size } from '../player/id3';
import { AUDIO_EXT } from '../player/PlayerContext';

const MAX = 50 * 1024 * 1024;
const extOf = (name) => ((name || '').match(AUDIO_EXT)?.[1] || 'mp3').toLowerCase();

// «Исполнитель - Название.mp3» → название и исполнитель
export function namesFromFile(name) {
  const base = (name || 'Трек').replace(AUDIO_EXT, '').replace(/_/g, ' ').trim();
  const parts = base.split(/\s[-–—]\s/);
  return parts.length > 1 ? { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() } : { artist: '', title: base };
}

async function metaOfBlob(blob, fileName) {
  const fallback = namesFromFile(fileName);
  try {
    const head = new Uint8Array(await blob.slice(0, 10).arrayBuffer());
    const need = Math.min(id3Size(head), 8 * 1024 * 1024);
    if (!need) return fallback;
    const tag = parseId3(new Uint8Array(await blob.slice(0, need).arrayBuffer()));
    return { title: tag.title || fallback.title, artist: tag.artist || fallback.artist };
  } catch { return fallback; }
}

// Сохраняет аудио (Blob или File) в «Мою музыку»: копия файла хранится у пользователя, даже если чат удалят
export async function saveTrackBlob(blob, fileName) {
  if (blob.size > MAX) throw new Error('Файл больше 50 МБ');
  const { data: u } = await supabase.auth.getUser();
  const uid = u?.user?.id;
  if (!uid) throw new Error('Нужно войти');
  const path = `${uid}/${crypto.randomUUID()}.${extOf(fileName)}`;
  const { error: upErr } = await supabase.storage.from('music').upload(path, blob, { contentType: blob.type || 'audio/mpeg' });
  if (upErr) throw new Error('Не удалось загрузить: ' + upErr.message);
  const url = supabase.storage.from('music').getPublicUrl(path).data.publicUrl;
  const m = await metaOfBlob(blob, fileName);
  const { data, error } = await supabase.from('music_tracks').insert({ user_id: uid, title: m.title || 'Трек', artist: m.artist || '', url }).select('id, title, artist, url').single();
  if (error) throw new Error(error.message);
  return data;
}

// Сохранить трек из чата
export async function saveTrackFromUrl(url, fileName) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Не удалось скачать файл');
  return saveTrackBlob(await res.blob(), fileName);
}

export const toPlayerTrack = (t) => ({ id: t.id, url: t.url, title: t.title, artist: t.artist || 'Неизвестный исполнитель' });
