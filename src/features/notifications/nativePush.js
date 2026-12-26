import { isNative } from '../../native';
import { supabase } from '../../lib/supabaseClient';

// Нативные уведомления Android: FCM (приходят при закрытом приложении) + локальные (когда приложение свёрнуто, но живо).
// Плагины подгружаются только внутри приложения — в браузерной версии этот код не выполняется.
let perm = 'default'; // granted | denied | default
let token = null;
let appActive = true;
let ready = false;
let counter = Math.floor(Date.now() % 100000);

export const nativePermission = () => perm;
export const isAppActive = () => appActive;
export const nativePushToken = () => token;

const openChat = (chatId) => { if (chatId) window.dispatchEvent(new CustomEvent('findly:open-chat', { detail: { chatId } })); };

async function plugins() {
  const [{ PushNotifications }, { LocalNotifications }, { App }] = await Promise.all([
    import('@capacitor/push-notifications'), import('@capacitor/local-notifications'), import('@capacitor/app'),
  ]);
  return { PushNotifications, LocalNotifications, App };
}

// Один раз при запуске: каналы, слушатели нажатий, состояние приложения
export async function initNativeNotifications() {
  if (!isNative || ready) return;
  ready = true;
  try {
    const { PushNotifications, LocalNotifications, App } = await plugins();
    const st = await App.getState(); appActive = st.isActive;
    App.addListener('appStateChange', (s) => { appActive = s.isActive; });
    const channels = [
      { id: 'messages', name: 'Сообщения', description: 'Новые сообщения', importance: 4, visibility: 0, vibration: true, lights: true },
      { id: 'calls', name: 'Звонки', description: 'Входящие звонки', importance: 5, visibility: 0, vibration: true, lights: true },
    ];
    for (const c of channels) { try { await LocalNotifications.createChannel(c); } catch { /* уже есть */ } }
    LocalNotifications.addListener('localNotificationActionPerformed', (e) => openChat(e.notification?.extra?.chatId));
    PushNotifications.addListener('pushNotificationActionPerformed', (e) => openChat(e.notification?.data?.chatId));
    PushNotifications.addListener('registration', async (t) => {
      token = t.value;
      await supabase.rpc('register_device_token', { p_token: token, p_platform: 'android' });
    });
    PushNotifications.addListener('registrationError', () => { /* нет google-services.json — работают только локальные уведомления */ });
    const cur = await LocalNotifications.checkPermissions();
    perm = cur.display === 'granted' ? 'granted' : cur.display === 'denied' ? 'denied' : 'default';
    if (perm === 'granted') await PushNotifications.register();
  } catch { /* плагины недоступны — уведомлений не будет, но приложение работает */ }
}

export async function requestNativeNotifications() {
  if (!isNative) return 'unsupported';
  await initNativeNotifications();
  try {
    const { PushNotifications, LocalNotifications } = await plugins();
    const r = await LocalNotifications.requestPermissions(); // на Android 13+ это системный запрос POST_NOTIFICATIONS
    perm = r.display === 'granted' ? 'granted' : 'denied';
    if (perm === 'granted') { await PushNotifications.requestPermissions(); await PushNotifications.register(); }
  } catch { perm = 'denied'; }
  return perm;
}

export async function showNativeNotification(title, body, tag, data = {}, channelId = 'messages') {
  if (!isNative || perm !== 'granted') return false;
  try {
    const { LocalNotifications } = await plugins();
    counter = (counter + 1) % 2147483000;
    await LocalNotifications.schedule({ notifications: [{ id: counter, title, body, channelId, smallIcon: 'ic_stat_findly', group: tag, extra: data }] });
    return true;
  } catch { return false; }
}

// При выходе из аккаунта этот телефон перестаёт получать уведомления прежнего пользователя
export async function unregisterNativeToken() {
  if (!isNative || !token) return;
  try { await supabase.rpc('unregister_device_token', { p_token: token }); } catch { /* не критично */ }
}
