import asyncio
import json

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app import services as ext
from app import storage
from app.config import MEDIA
from app.main import app

JPG = b"\xff\xd8\xff\xe0" + b"0" * 50
M4A = b"\x00\x00\x00\x20ftypM4A " + b"0" * 50
client = TestClient(app)


@pytest.fixture(autouse=True)
def clean():
    storage.reset()


def add(**files):
    return client.post("/api/stories", data={"text": "Мы жили у реки.", "title": "Река"}, files=files)


def test_story_lifecycle():
    story = add(photo=("p", JPG), audio=("a", M4A)).json()
    assert story["photo"].endswith(".jpg") and story["audio"].endswith(".m4a")
    assert client.get(f"/media/{story['photo']}").content == JPG
    part = client.get(f"/media/{story['audio']}", headers={"range": "bytes=0-3"})
    assert part.status_code == 206 and len(part.content) == 4  # без этого iOS не играет звук
    answer = client.post("/api/ask", json={"archive": "mine", "question": "Расскажи про реку"}).json()
    assert answer["sources"][0]["id"] == story["id"]
    assert client.delete(f"/api/stories/{story['id']}").status_code == 200
    assert list(MEDIA.iterdir()) == []


@pytest.mark.parametrize("head, ext", [(b"OggS", "ogg"), (b"fLaC", "flac"), (b"ID3", "mp3")])
def test_uploaded_audio_formats(head, ext):
    story = add(audio=("voice", head + b"0" * 50)).json()
    assert story["audio"].endswith(f".{ext}")
    assert client.get(f"/media/{story['audio']}").headers["content-type"].startswith("audio/")


def test_bad_files_leave_nothing_behind():
    assert add(photo=("p", JPG), audio=("a", b"not audio")).status_code == 400
    assert add(photo=("p.jpg", M4A)).status_code == 400
    assert list(MEDIA.iterdir()) == [] and client.get("/api/state?archive=mine").json()["stories"] == []


def test_blank_story_and_path_escape():
    assert client.post("/api/stories", data={"text": "   "}).status_code == 422
    assert client.get("/media/..%2Farchive.json").status_code == 404


def test_llm_failure_falls_back_to_literal_story(monkeypatch):
    async def broken(*_):
        raise HTTPException(502, "Alem Plus: исчерпан лимит.")

    monkeypatch.setenv("ALEM_API_KEY", "x")
    monkeypatch.setattr(ext, "llm", broken)
    r = client.post("/api/ask", json={"archive": "demo", "question": "Кем ты работала?"}).json()
    assert r["found"] and r["warning"].startswith("Alem Plus")


def test_invented_answer_is_marked(monkeypatch):
    async def liar(*_):
        return {
            "found": True,
            "answer": "Я летала на Луну.",
            "sources": [{"id": "demo-1", "quote": "я летала на Луну"}],
        }

    monkeypatch.setenv("ALEM_API_KEY", "x")
    monkeypatch.setattr(ext, "llm", liar)
    invented = {"found": False, "answer": "Я летала на Луну.", "sources": [], "invented": True}
    for archive in ("demo", "mine"):  # в пустом архиве тоже можно поговорить
        assert client.post("/api/ask", json={"archive": archive, "question": "Ты летала?"}).json() == invented


def test_voice_consent_cache_and_wipe(monkeypatch):
    calls = []

    async def create(clips):
        return "voice-1"

    async def tts(*_):
        calls.append("tts")
        return b"mp3"

    async def refuse(_):
        raise HTTPException(502, "Fish Audio не отвечает.")

    async def delete(_):
        calls.append("delete")

    monkeypatch.setattr(ext, "create_voice", create)
    monkeypatch.setattr(ext, "tts", tts)
    add(audio=("a", M4A))
    assert client.post("/api/voice", json={"consent": False}).status_code == 400
    assert client.post("/api/voice", json={"consent": True}).status_code == 200
    body = {"archive": "mine", "text": "Привет"}
    assert client.post("/api/tts", json=body).json() == client.post("/api/tts", json=body).json()
    assert calls == ["tts"]

    monkeypatch.setattr(ext, "delete_voice", refuse)
    assert client.delete("/api/archive").status_code == 502
    assert client.get("/api/state?archive=mine").json()["stories"]
    monkeypatch.setattr(ext, "delete_voice", delete)
    assert client.delete("/api/archive").status_code == 200
    assert list(MEDIA.iterdir()) == [] and not storage.people["mine"]["person"]["voiceId"]


def test_avatar_from_portrait(monkeypatch):
    calls = []

    async def create(name, photo):
        assert photo == JPG
        calls.append("create")
        return f"face-{calls.count('create')}"

    async def delete(avatar_id):
        calls.append(f"delete {avatar_id}")

    async def token(avatar_id, model, portrait):
        return f"{avatar_id} {model}"

    async def refuse(_):
        raise HTTPException(502, "Anam не отвечает.")

    monkeypatch.setattr(ext, "create_avatar", create)
    monkeypatch.setattr(ext, "delete_avatar", delete)
    monkeypatch.setattr(ext, "avatar_token", token)
    for key, value in {"FISH_API_KEY": "x", "ANAM_API_KEY": "x", "ANAM_AVATAR_ID": "demo-face"}.items():
        monkeypatch.setenv(key, value)
    monkeypatch.setenv("ANAM_AVATAR_MODEL", "cara-3")

    def session(archive):
        return client.post("/api/avatar-session", json={"archive": archive})

    # Лицо демо-персонажа не достаётся чужому архиву.
    assert session("demo").json()["sessionToken"] == "demo-face cara-3"
    assert session("mine").status_code == 503
    assert not client.get("/api/state?archive=mine").json()["hasAvatar"]

    assert client.post("/api/avatar", json={"consent": True}).status_code == 400  # нет портрета
    client.post("/api/person", data={"name": "Айгуль"}, files={"photo": ("p", JPG)})
    assert client.post("/api/avatar", json={"consent": False}).status_code == 400
    assert client.post("/api/avatar", json={"consent": True}).status_code == 200
    assert client.post("/api/avatar", json={"consent": True}).status_code == 200
    assert calls == ["create", "create", "delete face-1"]
    assert session("mine").json()["sessionToken"] == "face-2 "
    assert client.get("/api/state?archive=mine").json()["hasAvatar"]

    monkeypatch.setattr(ext, "delete_avatar", refuse)
    assert client.delete("/api/archive").status_code == 502
    assert storage.people["mine"]["person"]["avatarId"] == "face-2"
    monkeypatch.setattr(ext, "delete_avatar", delete)
    assert client.delete("/api/archive").status_code == 200
    assert calls[-1] == "delete face-2" and not storage.people["mine"]["person"]["avatarId"]


def test_archive_saved_before_avatars_still_opens():
    old = {"person": {"name": "Айгуль", "years": "", "photo": None, "consentAt": None, "voiceId": None}, "stories": []}
    storage.DB.write_text(json.dumps(old), "utf-8")
    person = storage._load()["mine"]["person"]
    assert person["name"] == "Айгуль" and person["avatarId"] is None


def test_anam_requests(monkeypatch):
    """Настоящие запросы к Anam, но без сети."""
    seen = []

    def answer(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        if request.method == "DELETE":
            return httpx.Response(404)
        return httpx.Response(422 if b"bad" in request.content else 201, json={"id": "face"})

    real = httpx.AsyncClient
    monkeypatch.setattr(ext.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(answer), **kw))
    monkeypatch.setenv("ANAM_API_KEY", "key")
    assert asyncio.run(ext.create_avatar("p.jpg", JPG)) == "face"
    assert seen[0].headers["authorization"] == "Bearer key"
    assert b'name="imageFile"; filename="p.jpg"' in seen[0].content and b"image/jpeg" in seen[0].content
    asyncio.run(ext.delete_avatar("face"))  # 404: уже удалён, это не ошибка
    assert str(seen[1].url).endswith("/v1/avatars/face?hard=true")
    with pytest.raises(HTTPException, match="лицо чётко видно"):
        asyncio.run(ext.create_avatar("p.jpg", b"bad"))


def test_avatar_session_asks_for_portrait_video(monkeypatch):
    seen = []

    def answer(request: httpx.Request) -> httpx.Response:
        seen.append(json.loads(request.content))
        return httpx.Response(200, json={"sessionToken": "t"})

    real = httpx.AsyncClient
    monkeypatch.setattr(ext.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(answer), **kw))
    monkeypatch.setenv("ANAM_API_KEY", "key")
    monkeypatch.setenv("ANAM_AVATAR_ID", "face")
    monkeypatch.setenv("ANAM_AVATAR_MODEL", "")
    monkeypatch.setenv("FISH_API_KEY", "key")
    for portrait in (True, False):
        r = client.post("/api/avatar-session", json={"archive": "demo", "portrait": portrait})
        assert r.json() == {"sessionToken": "t"}
    assert seen[0]["sessionOptions"] == {"videoWidth": 768, "videoHeight": 1152}
    assert "sessionOptions" not in seen[1]


def test_avatar_voice_is_streamed(monkeypatch):
    status = 200

    async def sound():
        yield b"ab"
        yield b"cd"

    def answer(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        assert body["format"] == "pcm" and body["sample_rate"] == 24000
        return httpx.Response(status, content=sound())

    real = httpx.AsyncClient
    monkeypatch.setattr(ext.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(answer), **kw))
    monkeypatch.setenv("FISH_API_KEY", "key")
    monkeypatch.setenv("FISH_DEMO_VOICE_ID", "voice")

    async def chunks():
        return [c async for c in await ext.tts_stream("Привет", "voice")]

    assert asyncio.run(chunks()) == [b"ab", b"cd"]
    r = client.post("/api/tts/pcm", json={"archive": "demo", "text": "Привет"})
    assert r.content == b"abcd" and r.headers["x-accel-buffering"] == "no"
    status = 402  # отказ должен прийти ошибкой, а не обрывом звука
    r = client.post("/api/tts/pcm", json={"archive": "demo", "text": "Привет"})
    assert r.status_code == 502 and "баланс" in r.json()["detail"]


def test_slow_llm_does_not_hold_the_conversation(monkeypatch):
    seen = []

    def slow(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        raise httpx.ReadTimeout("долго", request=request)

    real = httpx.AsyncClient
    monkeypatch.setattr(ext.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(slow), **kw))
    monkeypatch.setenv("ALEM_API_KEY", "x")
    r = client.post("/api/ask", json={"archive": "demo", "question": "Кем ты работала?"}).json()
    assert r["found"] and r["warning"] == "Alem Plus отвечает слишком долго."
    assert seen[0].extensions["timeout"]["read"] == ext.LLM_WAIT
    assert json.loads(seen[0].content)["chat_template_kwargs"] == {"enable_thinking": False}


@pytest.mark.parametrize("strict", [False, True])
def test_alem_answer_with_noise_is_understood(monkeypatch, strict):
    """Рассуждения и разметка вокруг JSON не мешают, а отказ от лишних параметров не ломает ответ."""
    seen = []
    quote = "Последнее яблоко в карман спрятал"
    out = {"found": True, "answer": "На вокзале.", "sources": ["мусор", {"id": "demo-1", "quote": quote}]}

    def answer(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        seen.append(body)
        assert str(request.url) == "https://llm.alem.ai/v1/chat/completions"
        assert request.headers["authorization"] == "Bearer x" and body["model"] == "qwen3-6"
        if strict and "response_format" in body:
            return httpx.Response(400, json={"error": "unknown field"})
        text = f"<think>{{думаю}}</think>\n```json\n{json.dumps(out)}\n```"
        return httpx.Response(200, json={"choices": [{"message": {"content": text}}]})

    real = httpx.AsyncClient
    monkeypatch.setattr(ext.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(answer), **kw))
    monkeypatch.setenv("ALEM_API_KEY", "x")
    r = client.post("/api/ask", json={"archive": "demo", "question": "Где вы встретились?"}).json()
    assert r == {"found": True, "answer": "На вокзале.", "sources": [{"id": "demo-1", "quote": quote}]}
    assert len(seen) == (2 if strict else 1)


def test_each_person_has_own_voice_face_and_stories(monkeypatch):
    used, deleted = [], []

    async def create_voice(clips):
        used.append([name for name, _ in clips])
        return f"voice-{len(used)}"

    async def create_avatar(name, _):
        return f"face-{name}"

    async def delete(id):
        deleted.append(id)

    monkeypatch.setattr(ext, "create_voice", create_voice)
    monkeypatch.setattr(ext, "create_avatar", create_avatar)
    monkeypatch.setattr(ext, "delete_voice", delete)
    monkeypatch.setattr(ext, "delete_avatar", delete)
    first = add(audio=("a", M4A)).json()
    assert client.post("/api/people", data={"name": "Дед"}, files={"photo": ("p", M4A)}).status_code == 400
    assert len(client.get("/api/people").json()) == 1  # из-за плохого фото пустой человек не появляется
    other = client.post("/api/people", data={"name": "Дед"}, files={"photo": ("p", JPG)}).json()["id"]
    own = [
        client.post("/api/stories", data={"text": "Я пас овец.", "archive": other}, files={"audio": ("a", M4A)}).json()
        for _ in range(2)
    ]

    def clone(**body):
        return client.post("/api/voice", json={"consent": True, **body}).status_code

    assert clone(archive=other, stories=[own[0]["id"]]) == 200 and clone() == 200
    assert used == [[own[0]["audio"]], [first["audio"]]]
    assert clone(archive=other, stories=[first["id"]]) == 400  # чужая запись в клон не попадёт
    assert client.post("/api/avatar", json={"consent": True, "archive": other}).status_code == 200
    mine, his = client.get("/api/people").json()
    assert mine["hasVoice"] and not mine["hasAvatar"] and mine["stories"] == 1
    assert his["id"] == other and his["name"] == "Дед" and his["hasAvatar"] and his["stories"] == 2
    assert list(storage._load()) == ["mine", other]

    assert client.delete(f"/api/archive?archive={other}").status_code == 200
    assert deleted[0] == "voice-1" and deleted[1].startswith("face-")
    assert [f.name for f in MEDIA.iterdir()] == [first["audio"]]
    assert client.get(f"/api/state?archive={other}").status_code == 404
    assert client.delete("/api/archive?archive=demo").status_code == 404
