import { supabase } from '../../lib/supabaseClient';

// Копия сообщения для пересылки: помним, чьё оно было изначально («Переслано от …»)
export async function authorName(userId, fallback) {
  const { data } = await supabase.from('profiles').select('first_name, last_name, username').eq('id', userId).maybeSingle();
  const n = `${data?.first_name || ''} ${data?.last_name || ''}`.trim();
  return n || data?.username || fallback || 'Пользователь';
}

export async function forwardTo(chatIds, m, myId) {
  const from_id = m.fwd_from_id || m.sender_id;
  const from_name = m.fwd_from_name || (await authorName(m.sender_id));
  let failed = null;
  for (const chat_id of chatIds) {
    const { error } = await supabase.from('messages').insert({
      chat_id, sender_id: myId, content: m.content || '', message_type: m.message_type || 'text',
      attachment_url: m.attachment_url || null, attachment_name: m.attachment_name || null, attachment_size: m.attachment_size || null,
      duration_seconds: m.duration_seconds || null, waveform_levels: m.waveform_levels || null,
      sticker_id: m.sticker_id || null, sticker_sound_url: m.sticker_sound_url || null, sticker_sound_start: m.sticker_sound_start ?? null,
      fwd_from_id: from_id, fwd_from_name: from_name,
    });
    if (error) failed = error.message;
  }
  return failed;
}

export async function saveToFavorites(m, myId) {
  const { data: cid, error } = await supabase.rpc('get_saved_chat');
  if (error || !cid) return error?.message || 'Не удалось открыть Избранное';
  return forwardTo([cid], m, myId);
}
