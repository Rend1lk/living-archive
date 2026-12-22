import hashlib
import logging
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import (
    APIRouter,
    FastAPI,
    File,
    Form,
    HTTPException,
    Response,
    UploadFile,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, StringConstraints

from . import services as ext
from . import storage
from .config import MEDIA, env, services
from .storage import mine

log = logging.getLogger("uvicorn.error")
STATIC = Path(__file__).parent / "static"
Archive = Literal["demo", "mine"]


def Text(limit: int, minimum: int = 0):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=minimum, max_length=limit)]


@asynccontextmanager
async def lifespan(_: FastAPI):
    names = {
        "llm": "Ответы (Gemini)",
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
    return (mine["person"]["voiceId"] if archive == "mine" else env("FISH_DEMO_VOICE_ID")) or None


@api.get("/state")
def state(archive: Archive = "demo") -> dict:
    return {"services": services(), "hasVoice": bool(voice_for(archive)), **storage.pick(archive)}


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
) -> dict:
    # Сначала проверяем оба файла, потом пишем: иначе при ошибке останутся лишние.
    image = await storage.read_upload(photo, "image") if photo else None
    sound = await storage.read_upload(audio, "audio") if audio else None
    story = {
        "id": str(uuid4()),
        "question": question,
        "title": title or question or "Без названия",
        "year": year,
        "place": place,
        "text": text,
        "photo": storage.store(*image) if image else None,
        "audio": storage.store(*sound) if sound else None,
        "createdAt": datetime.now(UTC).isoformat(),
    }
    mine["stories"].append(story)
    storage.save()
    return story


@api.delete("/stories/{story_id}")
def delete_story(story_id: str) -> dict:
    story = next((s for s in mine["stories"] if s["id"] == story_id), None)
    if not story:
        raise HTTPException(404, "Рассказ не найден.")
    mine["stories"].remove(story)
    storage.save()
    storage.remove(story["audio"])
    storage.remove(story["photo"])
    return {"ok": True}


@api.post("/person")
async def save_person(
    name: Annotated[Text(80, 1), Form()],
    years: Annotated[Text(80), Form()] = "",
    photo: Annotated[UploadFile | None, File()] = None,
) -> dict:
    person = mine["person"]
    if photo:
        new = storage.store(*await storage.read_upload(photo, "image"))
        storage.remove(person["photo"])
        person["photo"] = new
    person.update(name=name, years=years)
    storage.save()
    return person


class VoiceIn(BaseModel):
    consent: bool


@api.post("/voice")
async def clone_voice(body: VoiceIn) -> dict:
    if not body.consent:
        raise HTTPException(400, "Без согласия владельца голоса клон не создаётся.")
    names = [s["audio"] for s in mine["stories"] if s["audio"]][-10:]
    if not names:
        raise HTTPException(400, "Сначала запишите голосом хотя бы один рассказ.")
    old = mine["person"]["voiceId"]
    voice_id = await ext.create_voice([(n, storage.media_path(n).read_bytes()) for n in names])
    mine["person"].update(voiceId=voice_id, consentAt=datetime.now(UTC).isoformat())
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
        file.write_bytes(await ext.tts(body.text, voice, "mp3"))
    return {"file": file.name}


@api.post("/tts/pcm")
async def tts_pcm(body: TtsIn) -> Response:
    """Несжатый звук для видеоаватара."""
    return Response(await ext.tts(body.text, _voice_or_503(body.archive), "pcm"), media_type="audio/pcm")


@api.post("/avatar-session")
async def avatar_session() -> dict:
    if not services()["avatar"]:
        raise HTTPException(503, "Для аватара нужны ANAM_API_KEY, ANAM_AVATAR_ID и FISH_API_KEY.")
    return {"sessionToken": await ext.avatar_token()}


@api.delete("/archive")
async def wipe() -> dict:
    # Сначала голос у стороннего сервиса: если не вышло, архив остаётся и можно повторить.
    if voice := mine["person"]["voiceId"]:
        await ext.delete_voice(voice)
    storage.reset()
    return {"ok": True}


app.include_router(api)


@app.get("/media/{name}")
def media(name: str) -> FileResponse:
    file = storage.media_path(name)
    if not file.is_file():
        raise HTTPException(404, "Не найдено.")
    types = {".m4a": "audio/mp4", ".webm": "audio/webm", ".webp": "image/webp"}
    return FileResponse(
        file, media_type=types.get(file.suffix), headers={"x-content-type-options": "nosniff"}
    )


@app.get("/avatar", include_in_schema=False)
def avatar_page() -> FileResponse:
    """Страница для WebView. Имя архива приложение передаёт после #."""
    return FileResponse(STATIC / "avatar.html")


app.mount("/static", StaticFiles(directory=STATIC), name="static")
