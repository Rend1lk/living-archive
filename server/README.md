# Сервер

FastAPI, Python 3.12+, пакеты через [uv](https://docs.astral.sh/uv/).

    uv sync
    cp .env.example .env   # ключи необязательны
    uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload --no-access-log

Входа по паролю нет: архив доступен всем в вашей сети. Не храните в нём личное, пока вход не появится.

Документация API: http://localhost:8000/docs

## За nginx

Приложение ждёт сервер по адресу https://api.aiogramer.dev/invu. Этот блок ставьте в `server` с HTTPS:

    location ^~ /invu/ {
        proxy_pass http://127.0.0.1:8000/;  # слеш в конце отрезает /invu
        client_max_body_size 60m;
        proxy_read_timeout 180s;
    }

Запуск там: `uv run uvicorn app.main:app --host 127.0.0.1 --port 8000 --root-path /invu`. Процесс нужен один: архив хранится в его памяти и в `data/`. Проверка: https://api.aiogramer.dev/invu/api/state должен вернуть JSON.

- `app/main.py`: маршруты
- `app/services.py`: Alem Plus (Qwen), Groq, Fish Audio, Anam
- `app/search.py`: поиск по архиву и проверка цитат
- `app/storage.py`: хранение в `data/`
- `app/static/avatar.html`: страница видеоаватара для WebView

Проверка: `uv run pytest` и `uv run ruff check`
