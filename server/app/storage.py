"""Архив хранится в JSON, записи и фотографии лежат рядом файлами."""

import json
import os
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile

from .config import DATA, MEDIA
from .demo import DEMO

DB = DATA / "archive.json"
MAX_FILE = 25 * 1024 * 1024


def _empty() -> dict:
    return {
        "person": {
            "name": "",
            "years": "",
            "photo": None,
            "consentAt": None,
            "voiceId": None,
            "avatarConsentAt": None,
            "avatarId": None,
        },
        "stories": [],
    }


def _load() -> dict[str, dict]:
    saved = json.loads(DB.read_text("utf-8")) if DB.exists() else _empty()
    # Раньше в архиве был один человек. Он остаётся первым, под прежним именем mine.
    saved = saved.get("people") or {"mine": saved}
    # В архивах, записанных раньше, новых полей ещё нет.
    return {id: {**_empty(), **one, "person": {**_empty()["person"], **one["person"]}} for id, one in saved.items()}


# У каждого человека свои рассказы, портрет, голос и аватар.
people: dict[str, dict] = _load()


def save() -> None:
    tmp = DB.with_suffix(".tmp")
    tmp.write_text(json.dumps({"people": people}, ensure_ascii=False, indent=2), "utf-8")
    os.replace(tmp, DB)


def pick(archive: str) -> dict:
    return DEMO if archive == "demo" else own(archive)


def own(archive: str) -> dict:
    """Архив, который можно менять. «Пример» нельзя."""
    if archive not in people:
        raise HTTPException(404, "Этого человека нет в архиве.")
    return people[archive]


def add_person() -> str:
    archive = str(uuid4())
    people[archive] = _empty()
    return archive


def remove_person(archive: str) -> None:
    gone = people.pop(archive)
    if not people:
        people["mine"] = _empty()
    save()
    for name in [gone["person"]["photo"], *(s[k] for s in gone["stories"] for k in ("photo", "audio"))]:
        remove(name)
    # Чья озвучка в кэше, неизвестно, поэтому убираем всю: она создаётся заново.
    for file in MEDIA.glob("tts-*"):
        file.unlink()


def reset() -> None:
    people.clear()
    people["mine"] = _empty()
    save()
    for file in MEDIA.iterdir():
        file.unlink()


def media_path(name: str) -> Path:
    return MEDIA / Path(name).name


def remove(name: str | None) -> None:
    if name:
        media_path(name).unlink(missing_ok=True)


def sniff(data: bytes) -> tuple[str, str] | None:
    """Тип по содержимому: телефоны присылают разные и не всегда верные заголовки."""
    if data[:3] == b"\xff\xd8\xff":
        return "image", "jpg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image", "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image", "webp"
    if data[:4] == b"RIFF" and data[8:12] == b"WAVE":
        return "audio", "wav"
    if data[4:8] == b"ftyp" and data[8:12] not in (b"heic", b"heix", b"mif1", b"msf1", b"avif"):
        return "audio", "m4a"
    if data[:4] == b"OggS":  # голосовые из WhatsApp и Telegram
        return "audio", "ogg"
    if data[:4] == b"fLaC":
        return "audio", "flac"
    if data[:4] == b"\x1a\x45\xdf\xa3":
        return "audio", "webm"
    if data[:3] == b"ID3" or (data[:1] == b"\xff" and len(data) > 1 and data[1] & 0xE0 == 0xE0):
        return "audio", "mp3"
    return None


async def read_upload(file: UploadFile, kind: str) -> tuple[bytes, str]:
    if (file.size or 0) > MAX_FILE:
        raise HTTPException(413, "Файл больше 25 МБ. Разделите запись на части.")
    data = await file.read()
    found = sniff(data)
    if not found or found[0] != kind:
        raise HTTPException(
            400,
            "Фото нужно в формате JPG, PNG или WebP."
            if kind == "image"
            else "Этот аудиоформат не подходит. Нужен MP3, M4A, WAV, OGG, FLAC или WebM.",
        )
    return data, found[1]


def store(data: bytes, ext: str) -> str:
    name = f"{uuid4()}.{ext}"
    (MEDIA / name).write_bytes(data)
    return name
