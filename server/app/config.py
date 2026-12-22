import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")

DATA = Path(os.getenv("DATA_DIR") or ROOT / "data")
MEDIA = DATA / "media"
MEDIA.mkdir(parents=True, exist_ok=True)


def env(name: str, default: str = "") -> str:
    return (os.getenv(name) or default).strip()


def services() -> dict[str, bool]:
    voice = bool(env("FISH_API_KEY"))
    return {
        "llm": bool(env("GEMINI_API_KEY")),
        "stt": bool(env("GROQ_API_KEY")),
        "voice": voice,
        "avatar": bool(voice and env("ANAM_API_KEY") and env("ANAM_AVATAR_ID")),
    }
