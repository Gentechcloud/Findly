# Собрать APK одной командой

```
python tools/build_apk.py
```

Скрипт запускает сборку на серверах GitHub, ждёт её окончания и кладёт `Findly.apk` рядом. Нужен только Python 3.8+ (устанавливать ничего не надо).
Сама сборка идёт в облаке GitHub — Android Studio, Java и Android SDK на вашем компьютере не нужны.

## Токен GitHub (один раз, 2 минуты)
1. github.com → фото профиля → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. **Repository access** → Only select repositories → ваш Findly.
3. **Permissions → Repository permissions**: **Actions: Read and write**, **Contents: Read**, **Metadata: Read**.
4. Скопируйте токен и вставьте при первом запуске скрипта (он предложит запомнить его в `~/.findly_github_token`).

Другой репозиторий: `FINDLY_REPO=владелец/репозиторий python tools/build_apk.py`.
Если установлен `adb` и телефон подключён по USB, скрипт предложит установить приложение сразу.
Без скрипта: GitHub → Actions → Build Android APK → Run workflow, готовый файл — во вкладке **Releases** (скачивается прямо с телефона).
