// Supabase Edge Function: уведомления о новых сообщениях и входящих звонках.
// Вызывается из базы (триггер push_on_message / push_on_call через pg_net) с заголовком x-push-secret.
// Доставка: Web Push (браузеры) и FCM (приложение Android). Если какой-то канал не настроен — он просто пропускается.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3';
import { sendFcm, type ServiceAccount } from './fcm.ts';

const KIND_TEXT: Record<string, string> = {
  text: 'отправил(а) сообщение', voice: 'отправил(а) голосовое сообщение', image: 'отправил(а) фото', video: 'отправил(а) видео',
  file: 'отправил(а) файл', sticker: 'отправил(а) стикер', video_note: 'отправил(а) видеосообщение',
};

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const SECRET = Deno.env.get('PUSH_SECRET');
const VAPID_PUB = Deno.env.get('VAPID_PUBLIC_KEY');
const VAPID_PRIV = Deno.env.get('VAPID_PRIVATE_KEY');
if (VAPID_PUB && VAPID_PRIV) webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') || 'mailto:admin@example.com', VAPID_PUB, VAPID_PRIV);
let sa: ServiceAccount | null = null;
try { sa = JSON.parse(Deno.env.get('FCM_SERVICE_ACCOUNT') || 'null'); } catch { sa = null; }

async function deliver(userIds: string[], payload: { title: string; body: string; channel: 'messages' | 'calls'; tag: string; chatId?: string }) {
  if (!userIds.length) return;
  const data: Record<string, string> = { chatId: payload.chatId || '', channel: payload.channel };

  if (VAPID_PUB && VAPID_PRIV) {
    const { data: subs } = await admin.from('push_subscriptions').select('endpoint, p256dh, auth').in('user_id', userIds);
    const json = JSON.stringify({ title: payload.title, body: payload.body, tag: payload.tag, chatId: payload.chatId });
    await Promise.all((subs || []).map(async (s) => {
      try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, json); }
      catch (e) { if (e?.statusCode === 404 || e?.statusCode === 410) await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint); }
    }));
  }

  if (sa) {
    const { data: devices } = await admin.from('device_tokens').select('token').in('user_id', userIds);
    await Promise.all((devices || []).map(async (d) => {
      try {
        const r = await sendFcm(sa!, d.token, { title: payload.title, body: payload.body, channel: payload.channel, tag: payload.tag, data });
        if (r.dead) await admin.from('device_tokens').delete().eq('token', d.token);
      } catch (e) { console.error('fcm', e); }
    }));
  }
}

Deno.serve(async (req) => {
  if (SECRET && req.headers.get('x-push-secret') !== SECRET) return new Response('forbidden', { status: 403 });
  const { table, record } = await req.json();
  if (!record) return new Response('skip');

  if (table === 'call_signals') {
    if (record.kind !== 'invite') return new Response('skip');
    const { data: from } = await admin.from('profiles').select('username').eq('id', record.from_user).maybeSingle();
    const { data: to } = await admin.from('profiles').select('id').eq('id', record.to_user).eq('notifications_disabled', false).maybeSingle();
    if (to) await deliver([to.id], { title: 'Findly — звонок', body: `@${from?.username || 'пользователь'} звонит вам`, channel: 'calls', tag: `call-${record.call_id}` });
    return new Response('ok');
  }

  if (record.deleted_for_everyone) return new Response('skip');
  const { data: sender } = await admin.from('profiles').select('username').eq('id', record.sender_id).maybeSingle();
  const { data: members } = await admin.from('chat_participants').select('user_id, muted_until').eq('chat_id', record.chat_id).neq('user_id', record.sender_id);
  const now = Date.now();
  const ids = (members || []).filter((m) => !m.muted_until || new Date(m.muted_until).getTime() < now).map((m) => m.user_id);
  if (!ids.length) return new Response('no recipients');
  // кто отключил уведомления в настройках — не трогаем
  const { data: allowed } = await admin.from('profiles').select('id').in('id', ids).eq('notifications_disabled', false);
  await deliver((allowed || []).map((p) => p.id), {
    title: 'Findly', body: `@${sender?.username || 'пользователь'} ${KIND_TEXT[record.message_type] || KIND_TEXT.text}`,
    channel: 'messages', tag: `chat-${record.chat_id}`, chatId: record.chat_id,
  });
  return new Response('ok');
});
