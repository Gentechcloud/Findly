# Уведомления Findly (Android и браузер)

Что работает **без всякой настройки**: когда приложение открыто или свёрнуто, но ещё живо, вы получаете уведомления о сообщениях
(Android — системные локальные уведомления с каналом «Сообщения»).

Чтобы уведомления и **звонки приходили и при полностью закрытом приложении**, нужен Firebase (бесплатно) и 6 шагов.
Панель Supabase открывать не нужно — всё делает GitHub.

## 1. Firebase: файл для приложения
1. console.firebase.google.com → **Create a project** (название любое, аналитику можно выключить).
2. На главной странице проекта нажмите значок Android → **Package name**: `com.findly.app` → Register app.
3. Скачайте **google-services.json**.
4. GitHub → ваш репозиторий → **Settings → Secrets and variables → Actions → New repository secret**:
   имя `GOOGLE_SERVICES_JSON`, значение — **весь текст файла** (откройте его блокнотом, скопируйте всё).

## 2. Firebase: ключ для сервера
1. Firebase → ⚙ **Project settings → Service accounts → Generate new private key** → скачается JSON.
2. Секрет GitHub: `FCM_SERVICE_ACCOUNT` = **весь текст этого файла**.

## 3. Доступ GitHub к Supabase и общий секрет
1. supabase.com → иконка аккаунта → **Account → Access Tokens → Generate new token** → скопируйте.
2. Секреты GitHub: `SUPABASE_ACCESS_TOKEN` = этот токен; `PUSH_SECRET` = любая длинная случайная строка (запомните её для шага 5).

## 4. Выложить функцию
GitHub → **Actions → Deploy push function → Run workflow**. Через минуту будет зелёная галочка.
В конце лога напечатан адрес вида `https://ВАШ-ПРОЕКТ.supabase.co/functions/v1/send-push`.

## 5. База данных
В Supabase SQL Editor выполните `supabase-1_7_0.sql` (если ставите с нуля — все части `supabase-части.zip`).
Затем выполните ещё один маленький запрос (подставьте свой адрес и **тот же** PUSH_SECRET):

```sql
insert into public.push_settings (id, functions_url, secret)
values (1, 'https://ВАШ-ПРОЕКТ.supabase.co/functions/v1/send-push', 'ваш-PUSH_SECRET')
on conflict (id) do update set functions_url = excluded.functions_url, secret = excluded.secret;
```
(Нужно расширение **pg_net**: Database → Extensions → pg_net → включить. Если вы запускали блок с кодом на почту, оно уже включено.)

## 6. Пересобрать APK
Actions → **Build Android APK** → Run workflow (или `python tools/build_apk.py`). Установите новый APK поверх старого,
при первом запуске разрешите уведомления.

### Проверка
Войдите на телефоне, закройте приложение (смахните из списка), с другого аккаунта отправьте сообщение — придёт «@ник отправил(а) сообщение».
Нажатие открывает нужный чат. Звонок приходит каналом «Звонки».

### Если не приходит
* Шаг 5: в таблице `push_settings` должна быть строка, а `device_tokens` — токен вашего телефона (появляется после разрешения уведомлений).
* GitHub → Actions → последний запуск Build Android APK: в начале шага «Подключить Firebase» не должно быть предупреждения.
* Supabase → Edge Functions → send-push → Logs покажет ошибки отправки.
* Android → Настройки → Приложения → Findly → Уведомления: каналы «Сообщения» и «Звонки» должны быть включены; у некоторых оболочек (Xiaomi, Huawei, Samsung) нужно отключить «экономию батареи» для Findly.

## Уведомления в браузере (Web Push, по желанию)
Ключи VAPID: `npx web-push generate-vapid-keys`. Секреты GitHub: `VITE_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (например `mailto:you@example.com`),
затем снова **Deploy push function** и **Deploy** сайта. Формат везде одинаковый: «@ник отправил(а) сообщение / голосовое / фото…» — без текста сообщения.
