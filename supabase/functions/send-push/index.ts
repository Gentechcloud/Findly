// Supabase Edge Function: отправляет push, когда в messages появляется новая строка.
// Подключение: Database → Webhooks → таблица messages, событие INSERT, тип «Supabase Edge Functions» → send-push.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3';

const KIND_TEXT: Record<string, string> = {
  text: 'отправил(а) сообщение',
  voice: 'отправил(а) голосовое сообщение',
  image: 'отправил(а) фото',
  video: 'отправил(а) видео',
  file: 'отправил(а) файл',
  sticker: 'отправил(а) стикер',
  video_note: 'отправил(а) видеосообщение',
};

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') || 'mailto:admin@example.com', Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);

Deno.serve(async (req) => {
  const { record } = await req.json();
  if (!record || record.deleted_for_everyone) return new Response('skip');

  const { data: sender } = await admin.from('profiles').select('username').eq('id', record.sender_id).maybeSingle();
  const { data: members } = await admin.from('chat_participants').select('user_id, muted_until').eq('chat_id', record.chat_id).neq('user_id', record.sender_id);
  const now = Date.now();
  const ids = (members || []).filter((m) => !m.muted_until || new Date(m.muted_until).getTime() < now).map((m) => m.user_id);
  if (!ids.length) return new Response('no recipients');

  // кто отключил уведомления в настройках — не трогаем
  const { data: allowed } = await admin.from('profiles').select('id').in('id', ids).eq('notifications_disabled', false);
  const allowedIds = (allowed || []).map((p) => p.id);
  const { data: subs } = await admin.from('push_subscriptions').select('endpoint, p256dh, auth').in('user_id', allowedIds);

  const payload = JSON.stringify({
    title: 'Findly',
    body: `@${sender?.username || 'пользователь'} ${KIND_TEXT[record.message_type] || KIND_TEXT.text}`,
    tag: `chat-${record.chat_id}`,
    chatId: record.chat_id,
  });

  await Promise.all((subs || []).map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload);
    } catch (e) {
      // подписка устарела — удаляем
      if (e?.statusCode === 404 || e?.statusCode === 410) await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
    }
  }));
  return new Response('ok');
});
