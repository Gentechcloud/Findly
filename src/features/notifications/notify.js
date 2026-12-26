import { useEffect, useRef } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { isNative } from '../../native';
import { initNativeNotifications, requestNativeNotifications, showNativeNotification, nativePermission, isAppActive, unregisterNativeToken } from './nativePush';

// Мессенджер приватный: в уведомлении только ник и тип сообщения, без текста.
const KIND_TEXT = {
  text: 'отправил(а) сообщение',
  voice: 'отправил(а) голосовое сообщение',
  image: 'отправил(а) фото',
  video: 'отправил(а) видео',
  file: 'отправил(а) файл',
  sticker: 'отправил(а) стикер',
  video_note: 'отправил(а) видеосообщение',
};
export const notificationText = (username, type) => `@${username} ${KIND_TEXT[type] || KIND_TEXT.text}`;

export const notificationsSupported = () => isNative || (typeof window !== 'undefined' && 'Notification' in window);
export const notificationPermission = () => (isNative ? nativePermission() : notificationsSupported() ? Notification.permission : 'unsupported');

const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY;
function urlBase64ToUint8Array(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

// Подписка на push — работает и при закрытом приложении (нужен ключ VAPID и функция send-push, см. PUSH-SETUP.md)
export async function subscribePush(myId) {
  if (!VAPID || !('serviceWorker' in navigator) || !('PushManager' in window)) return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID) });
    const j = sub.toJSON();
    await supabase.from('push_subscriptions').upsert({ user_id: myId, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: 'endpoint' });
    return true;
  } catch { return false; }
}

export async function unsubscribePush() {
  if (isNative) { await unregisterNativeToken(); return; }
  try {
    const reg = await navigator.serviceWorker?.ready;
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
      await sub.unsubscribe();
    }
  } catch { /* нечего отписывать */ }
}

export async function requestNotifications(myId) {
  if (isNative) return requestNativeNotifications();
  if (!notificationsSupported()) return 'unsupported';
  const result = await Notification.requestPermission();
  if (result === 'granted') await subscribePush(myId);
  return result;
}

async function show(title, body, tag, data) {
  if (isNative) { await showNativeNotification(title, body, tag, data); return; }
  const opts = { body, tag, icon: 'icon-192.png', badge: 'icon-192.png', data };
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.();
    if (reg) { await reg.showNotification(title, opts); return; }
  } catch { /* ниже запасной вариант */ }
  try { new Notification(title, opts); } catch { /* браузер не разрешил */ }
}

// Уведомления, пока вкладка открыта, но свёрнута или в фоне (закрытое приложение берёт на себя push)
export function useMessageNotifications(myId, profile) {
  const disabled = profile?.notifications_disabled === true;
  const names = useRef({});

  useEffect(() => {
    if (!myId || disabled || !notificationsSupported()) return undefined;
    if (isNative) initNativeNotifications();
    const channel = supabase.channel(`notify-${myId}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, async (payload) => {
      const m = payload.new;
      if (!m || m.sender_id === myId || m.deleted_for_everyone) return;
      const hidden = isNative ? !isAppActive() : document.hidden;
      if (notificationPermission() !== 'granted' || !hidden) return;
      if (!names.current[m.sender_id]) {
        const { data } = await supabase.from('profiles').select('username').eq('id', m.sender_id).maybeSingle();
        names.current[m.sender_id] = data?.username || 'пользователь';
      }
      show('Findly', notificationText(names.current[m.sender_id], m.message_type), `chat-${m.chat_id}`, { chatId: m.chat_id });
    }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [myId, disabled]);

  // Уже выдано разрешение — убеждаемся, что push-подписка на месте
  useEffect(() => {
    if (myId && !disabled && notificationPermission() === 'granted') subscribePush(myId);
  }, [myId, disabled]);
}
