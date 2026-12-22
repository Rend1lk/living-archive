import os
import tempfile

# До импорта приложения: тесты не трогают настоящий архив и не ходят в сеть с ключами.
os.environ["DATA_DIR"] = tempfile.mkdtemp()
for key in (
    "GEMINI_API_KEY",
    "GROQ_API_KEY",
    "FISH_API_KEY",
    "ANAM_API_KEY",
    "ANAM_AVATAR_ID",
    "FISH_DEMO_VOICE_ID",
):
    os.environ[key] = ""
