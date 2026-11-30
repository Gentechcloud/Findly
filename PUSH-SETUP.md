# Уведомления при закрытом приложении (Web Push)

Пока вкладка Findly открыта (даже свёрнута), уведомления приходят сами. Чтобы они приходили и при полностью закрытом
приложении, один раз настройте сервер:

1. **Ключи VAPID.** На компьютере: `npx web-push generate-vapid-keys`. Получите публичный и приватный ключ.
2. **GitHub → Settings → Secrets and variables → Actions → New repository secret:**
   `VITE_VAPID_PUBLIC_KEY` = публичный ключ. Затем запустите Deploy заново.
3. **Supabase → Edge Functions → Secrets** (или `supabase secrets set`):
   `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (например `mailto:you@example.com`).
4. **Развернуть функцию:** `supabase functions deploy send-push --no-verify-jwt`
   (папка `supabase/functions/send-push`).
5. **Supabase → Database → Webhooks → Create:** таблица `messages`, событие `INSERT`,
   тип «Supabase Edge Functions», функция `send-push`.
6. Запустите весь `supabase-setup.sql` (там таблица `push_subscriptions` и настройка «Отключить все уведомления»).

Формат уведомлений: «@ник отправил(а) сообщение / голосовое сообщение / фото / видео / файл / стикер» — без текста сообщения.
Android-приложение (Capacitor) использует FCM, это отдельная настройка.
