# Сервер

FastAPI, Python 3.12+, пакеты через [uv](https://docs.astral.sh/uv/).

    uv sync
    cp .env.example .env   # ключи необязательны
    uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload --no-access-log

Входа по паролю нет: архив доступен всем в вашей сети. Не храните в нём личное, пока вход не появится.

Документация API: http://localhost:8000/docs

- `app/main.py`: маршруты
- `app/services.py`: Gemini, Groq, Fish Audio, Anam
- `app/search.py`: поиск по архиву и проверка цитат
- `app/storage.py`: хранение в `data/`
- `app/static/avatar.html`: страница видеоаватара для WebView

Проверка: `uv run pytest` и `uv run ruff check`
