#!/usr/bin/env python3
"""Findly: собрать APK одной командой, без Android Studio.

Скрипт запускает сборку на серверах GitHub (workflow «Build Android APK»), ждёт её окончания
и скачивает готовый Findly.apk в текущую папку. Нужен только Python 3.8+ (сторонних библиотек нет).

Первый запуск попросит «токен GitHub» (см. tools/README.md) и запомнит его в файле ~/.findly_github_token.
    python tools/build_apk.py
Другой репозиторий: FINDLY_REPO=владелец/репозиторий python tools/build_apk.py
"""
import io
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
import zipfile
from datetime import datetime, timezone

API = os.environ.get('FINDLY_API', 'https://api.github.com')
REPO = os.environ.get('FINDLY_REPO', 'gentechcloud/Findly')
WORKFLOW = 'android-apk.yml'
TOKEN_FILE = os.path.expanduser('~/.findly_github_token')


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):  # скачивание артефакта: адрес перенаправления берём вручную
        return None


def get_token():
    token = os.environ.get('GITHUB_TOKEN', '').strip()
    if not token and os.path.exists(TOKEN_FILE):
        token = open(TOKEN_FILE, encoding='utf-8').read().strip()
    if not token:
        print('Нужен токен GitHub (один раз). Как его получить — в tools/README.md.')
        token = input('Вставьте токен: ').strip()
        if token and input('Запомнить токен на этом компьютере? [Y/n] ').strip().lower() != 'n':
            with open(TOKEN_FILE, 'w', encoding='utf-8') as f:
                f.write(token)
            try:
                os.chmod(TOKEN_FILE, 0o600)
            except OSError:
                pass
    if not token:
        sys.exit('Без токена не получится.')
    return token


def call(method, path, token, body=None, raw=False):
    url = path if path.startswith('http') else f'{API}{path}'
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={
        'Authorization': f'Bearer {token}', 'Accept': 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'findly-build-apk',
    })
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            payload = r.read()
            return payload if raw else (json.loads(payload) if payload else {})
    except urllib.error.HTTPError as e:
        detail = e.read().decode('utf-8', 'replace')[:300]
        if e.code == 401:
            sys.exit('GitHub не принял токен (401). Удалите файл ~/.findly_github_token и создайте токен заново.')
        if e.code == 404:
            sys.exit(f'Не найдено (404): {REPO} или {WORKFLOW}. Проверьте имя репозитория и что файлы проекта загружены в GitHub.\n{detail}')
        raise SystemExit(f'Ошибка GitHub {e.code}: {detail}')


def parse_time(s):
    return datetime.strptime(s, '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=timezone.utc)


def download_artifact(url, token, out_path):
    opener = urllib.request.build_opener(_NoRedirect)
    req = urllib.request.Request(url, headers={'Authorization': f'Bearer {token}', 'User-Agent': 'findly-build-apk'})
    try:
        resp = opener.open(req, timeout=60)
        location = resp.headers.get('Location')
        blob = resp.read() if not location else None
    except urllib.error.HTTPError as e:
        if e.code not in (301, 302, 303, 307, 308):
            raise SystemExit(f'Не удалось скачать файл: {e.code}')
        location = e.headers.get('Location')
        blob = None
    if blob is None:  # подписанный адрес без токена
        with urllib.request.urlopen(urllib.request.Request(location, headers={'User-Agent': 'findly-build-apk'}), timeout=300) as r:
            blob = r.read()
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        names = [n for n in z.namelist() if n.lower().endswith('.apk')]
        if not names:
            raise SystemExit('В артефакте нет .apk файла.')
        with z.open(names[0]) as src, open(out_path, 'wb') as dst:
            shutil.copyfileobj(src, dst)
    return out_path


def main():
    token = get_token()
    poll = float(os.environ.get('FINDLY_POLL', '15'))
    repo = call('GET', f'/repos/{REPO}', token)
    branch = repo.get('default_branch', 'main')
    started = datetime.now(timezone.utc)
    print(f'Запускаю сборку в {REPO} (ветка {branch})…')
    call('POST', f'/repos/{REPO}/actions/workflows/{WORKFLOW}/dispatches', token, {'ref': branch})

    run = None
    for _ in range(40):
        time.sleep(min(poll, 5))
        runs = call('GET', f'/repos/{REPO}/actions/workflows/{WORKFLOW}/runs?event=workflow_dispatch&per_page=5', token)
        fresh = [r for r in runs.get('workflow_runs', []) if parse_time(r['created_at']) >= started.replace(microsecond=0)]
        if fresh:
            run = fresh[0]
            break
    if not run:
        sys.exit('Сборка не появилась в списке запусков. Откройте вкладку Actions в репозитории и проверьте вручную.')
    print(f'Сборка #{run["run_number"]} идёт: {run["html_url"]}')

    last = ''
    while True:
        run = call('GET', f'/repos/{REPO}/actions/runs/{run["id"]}', token)
        if run['status'] != last:
            last = run['status']
            print(f'  статус: {last}')
        if run['status'] == 'completed':
            break
        time.sleep(poll)
    if run['conclusion'] != 'success':
        sys.exit(f'Сборка завершилась с результатом «{run["conclusion"]}». Откройте {run["html_url"]}, нажмите на красный шаг и пришлите последние строки ошибки.')

    arts = call('GET', f'/repos/{REPO}/actions/runs/{run["id"]}/artifacts', token).get('artifacts', [])
    art = next((a for a in arts if 'apk' in a['name']), arts[0] if arts else None)
    if not art:
        sys.exit('Сборка прошла, но файл не найден. Проверьте вкладку Releases.')
    out = os.path.abspath(os.environ.get('FINDLY_OUT', 'Findly.apk'))
    download_artifact(art['archive_download_url'], token, out)
    print(f'\nГотово: {out} ({os.path.getsize(out) // 1024} КБ)')
    if shutil.which('adb'):
        if input('Телефон подключён по USB — установить сразу через adb? [y/N] ').strip().lower() == 'y':
            subprocess.call(['adb', 'install', '-r', out])
            return
    print('Перекиньте файл на телефон (кабель, Telegram «Избранное», Google Диск), откройте его и разрешите установку из этого источника.')
    print(f'Или откройте на телефоне https://github.com/{REPO}/releases и скачайте оттуда.')


if __name__ == '__main__':
    main()
