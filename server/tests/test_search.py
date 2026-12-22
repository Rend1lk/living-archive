import pytest

from app.demo import DEMO
from app.search import answer_literally, verify

STORIES = DEMO["stories"]


def find(q):
    sources = answer_literally(q, STORIES, DEMO["person"])["sources"]
    return sources[0]["id"] if sources else None


@pytest.mark.parametrize(
    "question, story",
    [
        ("Как ты познакомилась с дедушкой?", "demo-1"),
        ("Как вы встретились с дедом?", "demo-1"),
        ("Как приготовить баурсаки?", "demo-2"),
        ("Как вы отмечали Наурыз?", "demo-3"),
        ("Кем ты работала?", "demo-4"),
        ("О чём ты жалеешь?", "demo-5"),
        ("Какой совет ты дашь внукам?", "demo-6"),
        ("Ты когда-нибудь летала в космос?", None),
        ("Какая у тебя была машина?", None),
        ("Как звали твою собаку?", None),
        ("За кого ты голосовала?", None),
        ("Кто ты?", None),
    ],
)
def test_search(question, story):
    assert find(question) == story


def check(story_id, quote):
    return verify({"found": True, "answer": "x", "sources": [{"id": story_id, "quote": quote}]}, STORIES)


def test_real_quote_is_accepted():
    assert len(check("demo-1", "мы встретились на вокзале")["sources"]) == 1


@pytest.mark.parametrize(
    "story_id, quote",
    [
        ("demo-1", "мы встретились в театре"),
        ("demo-2", "мы встретились на вокзале"),
        ("demo-1", "на вокзале"),
        ("нет", "мы встретились на вокзале"),
    ],
)
def test_bad_quote_is_rejected(story_id, quote):
    assert check(story_id, quote) is None
