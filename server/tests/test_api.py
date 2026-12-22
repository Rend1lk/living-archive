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


def test_bad_files_leave_nothing_behind():
    assert add(photo=("p", JPG), audio=("a", b"not audio")).status_code == 400
    assert add(photo=("p.jpg", M4A)).status_code == 400
    assert list(MEDIA.iterdir()) == [] and client.get("/api/state?archive=mine").json()["stories"] == []


def test_blank_story_and_path_escape():
    assert client.post("/api/stories", data={"text": "   "}).status_code == 422
    assert client.get("/media/..%2Farchive.json").status_code == 404


def test_gemini_failure_falls_back_to_literal_story(monkeypatch):
    async def broken(*_):
        raise HTTPException(502, "Gemini: исчерпан лимит.")

    monkeypatch.setenv("GEMINI_API_KEY", "x")
    monkeypatch.setattr(ext, "gemini", broken)
    r = client.post("/api/ask", json={"archive": "demo", "question": "Кем ты работала?"}).json()
    assert r["found"] and r["warning"].startswith("Gemini")


def test_invented_answer_is_hidden(monkeypatch):
    async def liar(*_):
        return {
            "found": True,
            "answer": "Я летала на Луну.",
            "sources": [{"id": "demo-1", "quote": "я летала на Луну"}],
        }

    monkeypatch.setenv("GEMINI_API_KEY", "x")
    monkeypatch.setattr(ext, "gemini", liar)
    assert not client.post("/api/ask", json={"archive": "demo", "question": "Ты летала?"}).json()["found"]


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
    assert list(MEDIA.iterdir()) == [] and not storage.mine["person"]["voiceId"]
