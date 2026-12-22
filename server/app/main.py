import hashlib
import logging
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated
from uuid import uuid4

from fastapi import (
    APIRouter,
    FastAPI,
    File,
    Form,
    HTTPException,
    UploadFile,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, StringConstraints

from . import services as ext
from . import storage
from .config import MEDIA, env, services

log = logging.getLogger("uvicorn.error")
STATIC = Path(__file__).parent / "static"
Archive = str  # demo или id человека
MAX_AVATAR_PHOTO = 4_500_000  # предел Anam


def Text(limit: int, minimum: int = 0):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=minimum, max_length=limit)]


@asynccontextmanager
async def lifespan(_: FastAPI):
    names = {
        "llm": "Ответы (Alem Plus)",
        "stt": "Речь (Groq)",
        "voice": "Голос (Fish)",
        "avatar": "Аватар (Anam)",
    }
    for key, on in services().items():
        log.info("%s: %s", names[key], "включено" if on else "нет ключа")
    yield


app = FastAPI(title="Живой архив", lifespan=lifespan)
# Нужен только веб-версии при разработке.
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_methods=["*"],
    allow_headers=["*"],
)
api = APIRouter(prefix="/api")


def voice_for(archive: Archive) -> str | None:
    return (env("FISH_DEMO_VOICE_ID") if archive == "demo" else storage.own(archive)["person"]["voiceId"]) or None


def avatar_for(archive: Archive) -> str | None:
    """Лицо из .env только у «Примера»: у своих людей чужое лицо показывать нельзя."""
    return (env("ANAM_AVATAR_ID") if archive == "demo" else storage.own(archive)["person"]["avatarId"]) or None


@api.get("/state")
def state(archive: Archive = "demo") -> dict:
    return {
        "services": services(),
        "hasVoice": bool(voice_for(archive)),
        "hasAvatar": bool(avatar_for(archive)),
        **storage.pick(archive),
    }


@api.get("/people")
def people() -> list[dict]:
    return [
        {
            "id": id,
            "name": one["person"]["name"],
            "photo": one["person"]["photo"],
            "hasVoice": bool(one["person"]["voiceId"]),
            "hasAvatar": bool(one["person"]["avatarId"]),
            "stories": len(one["stories"]),
        }
        for id, one in storage.people.items()
    ]


class Turn(BaseModel):
    question: str
    answer: str


class AskIn(BaseModel):
    archive: Archive
    question: Text(500, 1)
    history: list[Turn] = []


@api.post("/ask")
async def ask(body: AskIn) -> dict:
    history = [{"question": t.question[:500], "answer": t.answer[:1500]} for t in body.history[-4:]]
    return await ext.ask(storage.pick(body.archive), body.question, history)


@api.post("/transcribe")
async def transcribe(file: UploadFile) -> dict:
    return {"text": await ext.transcribe(*await storage.read_upload(file, "audio"))}


class FollowupIn(BaseModel):
    question: str
    answer: str


@api.post("/followup")
async def followup(body: FollowupIn) -> dict:
    return {"question": await ext.followup(body.question[:500], body.answer[:6000])}


@api.post("/stories")
async def add_story(
    text: Annotated[Text(20000, 1), Form()],
    question: Annotated[Text(300), Form()] = "",
    title: Annotated[Text(120), Form()] = "",
    year: Annotated[Text(20), Form()] = "",
    place: Annotated[Text(120), Form()] = "",
    photo: Annotated[UploadFile | None, File()] = None,
    audio: Annotated[UploadFile | None, File()] = None,
    archive: Annotated[Archive, Form()] = "mine",
) -> dict:
    owner = storage.own(archive)
    # Сначала проверяем оба файла, потом пишем: иначе при ошибке останутся лишние.
    image = await storage.read_upload(photo, "image") if photo else None
    sound = await storage.read_upload(audio, "audio") if audio else None
    story = {
        "id": str(uuid4()),
        "question": question,
        "title": title or question or " ".join(text.split()[:6])[:120],
        "year": year,
        "place": place,
        "text": text,
        "photo": storage.store(*image) if image else None,
        "audio": storage.store(*sound) if sound else None,
        "createdAt": datetime.now(UTC).isoformat(),
    }
    owner["stories"].append(story)
    storage.save()
    return story


@api.delete("/stories/{story_id}")
def delete_story(story_id: str) -> dict:
    owner, story = next(
        ((one, s) for one in storage.people.values() for s in one["stories"] if s["id"] == story_id), (None, None)
    )
    if not owner or not story:
        raise HTTPException(404, "Рассказ не найден.")
    owner["stories"].remove(story)
    storage.save()
    storage.remove(story["audio"])
    storage.remove(story["photo"])
    return {"ok": True}


@api.post("/people")
async def add_person(
    name: Annotated[Text(80, 1), Form()],
    years: Annotated[Text(80), Form()] = "",
    photo: Annotated[UploadFile | None, File()] = None,
) -> dict:
    image = await storage.read_upload(photo, "image") if photo else None
    return _save_person(storage.add_person(), name, years, image)


@api.post("/person")
async def save_person(
    name: Annotated[Text(80, 1), Form()],
    years: Annotated[Text(80), Form()] = "",
    photo: Annotated[UploadFile | None, File()] = None,
    archive: Annotated[Archive, Form()] = "mine",
) -> dict:
    storage.own(archive)
    image = await storage.read_upload(photo, "image") if photo else None
    return _save_person(archive, name, years, image)


def _save_person(archive: Archive, name: str, years: str, image: tuple[bytes, str] | None) -> dict:
    person = storage.own(archive)["person"]
    if image:
        storage.remove(person["photo"])
        person["photo"] = storage.store(*image)
    person.update(name=name, years=years)
    storage.save()
    return {"id": archive}


class ConsentIn(BaseModel):
    consent: bool
    archive: Archive = "mine"


class VoiceIn(ConsentIn):
    stories: list[str] | None = None  # из каких записей делать клон; не указано: из последних


@api.post("/voice")
async def clone_voice(body: VoiceIn) -> dict:
    if not body.consent:
        raise HTTPException(400, "Без согласия владельца голоса клон не создаётся.")
    owner = storage.own(body.archive)
    person = owner["person"]
    names = [s["audio"] for s in owner["stories"] if s["audio"] and (body.stories is None or s["id"] in body.stories)]
    names = names[-10:]
    if not names:
        raise HTTPException(400, "Нужна хотя бы одна запись голоса этого человека.")
    old = person["voiceId"]
    voice_id = await ext.create_voice([(n, storage.media_path(n).read_bytes()) for n in names])
    person.update(voiceId=voice_id, consentAt=datetime.now(UTC).isoformat())
    storage.save()
    if old:
        try:
            await ext.delete_voice(old)
        except HTTPException as e:
            log.error("Старый клон голоса не удалён: %s", e.detail)
    return {"ok": True}


class TtsIn(BaseModel):
    archive: Archive
    text: Text(3000, 1)


def _voice_or_503(archive: Archive) -> str:
    if voice := voice_for(archive):
        return voice
    raise HTTPException(503, "Клон голоса не настроен.")


@api.post("/tts")
async def tts(body: TtsIn) -> dict:
    """Готовая озвучка хранится файлом: повтор ответа не тратит лимит."""
    voice = _voice_or_503(body.archive)
    digest = hashlib.sha256(f"{voice}\n{env('FISH_MODEL')}\n{body.text}".encode()).hexdigest()[:32]
    file = MEDIA / f"tts-{digest}.mp3"
    if not file.exists():
        file.write_bytes(await ext.tts(body.text, voice))
    return {"file": file.name}


@api.post("/tts/pcm")
async def tts_pcm(body: TtsIn) -> StreamingResponse:
    """Несжатый звук для видеоаватара."""
    # Заголовок запрещает nginx копить ответ: первые слова должны прозвучать сразу.
    chunks = await ext.tts_stream(body.text, _voice_or_503(body.archive))
    return StreamingResponse(chunks, media_type="audio/pcm", headers={"X-Accel-Buffering": "no"})


@api.post("/avatar")
async def create_avatar(body: ConsentIn) -> dict:
    """Видеоаватар человека из его портрета."""
    if not body.consent:
        raise HTTPException(400, "Без согласия человека на фото аватар не создаётся.")
    person = storage.own(body.archive)["person"]
    photo = person["photo"]
    if not photo:
        raise HTTPException(400, "Сначала добавьте портрет.")
    data = storage.media_path(photo).read_bytes()
    if len(data) > MAX_AVATAR_PHOTO:
        raise HTTPException(400, "Портрет больше 4,5 МБ. Выберите фото поменьше.")
    old = person["avatarId"]
    avatar_id = await ext.create_avatar(photo, data)
    person.update(avatarId=avatar_id, avatarConsentAt=datetime.now(UTC).isoformat())
    storage.save()
    if old:
        try:
            await ext.delete_avatar(old)
        except HTTPException as e:
            log.error("Старый аватар не удалён: %s", e.detail)
    return {"ok": True}


class AvatarSessionIn(BaseModel):
    archive: Archive
    portrait: bool = False


@api.post("/avatar-session")
async def avatar_session(body: AvatarSessionIn) -> dict:
    avatar_id = avatar_for(body.archive)
    if not services()["avatar"] or not avatar_id:
        raise HTTPException(503, "Видеоаватар для этого архива не настроен.")
    # Модель из .env подобрана под аватар «Примера», свой аватар Anam запускает на подходящей ему.
    model = env("ANAM_AVATAR_MODEL") if body.archive == "demo" else ""
    return {"sessionToken": await ext.avatar_token(avatar_id, model, body.portrait)}


@api.delete("/archive")
async def wipe(archive: Archive = "mine") -> dict:
    """Удаляет человека целиком."""
    person = storage.own(archive)["person"]
    # Сначала голос и лицо у сторонних сервисов: если не вышло, архив остаётся и можно повторить.
    if voice := person["voiceId"]:
        await ext.delete_voice(voice)
    if avatar := person["avatarId"]:
        await ext.delete_avatar(avatar)
    storage.remove_person(archive)
    return {"ok": True}


app.include_router(api)


@app.get("/media/{name}")
def media(name: str) -> FileResponse:
    file = storage.media_path(name)
    if not file.is_file():
        raise HTTPException(404, "Не найдено.")
    types = {".m4a": "audio/mp4", ".webm": "audio/webm", ".ogg": "audio/ogg", ".flac": "audio/flac", ".webp": "image/webp"}
    return FileResponse(
        file, media_type=types.get(file.suffix), headers={"x-content-type-options": "nosniff"}
    )


@app.get("/avatar", include_in_schema=False)
def avatar_page() -> FileResponse:
    """Страница для WebView. Имя архива приложение передаёт после #."""
    return FileResponse(STATIC / "avatar.html")


app.mount("/static", StaticFiles(directory=STATIC), name="static")
