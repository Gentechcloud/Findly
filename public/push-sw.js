// Подключается к сервис-воркеру приложения (vite-plugin-pwa → importScripts)
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data && event.data.text() }; }
  event.waitUntil(self.registration.showNotification(data.title || 'Findly', {
    body: data.body || 'Новое сообщение',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    tag: data.tag || 'findly',
    data: { chatId: data.chatId || null },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (all.length) { await all[0].focus(); return; }
    await self.clients.openWindow(self.registration.scope);
  })());
});
