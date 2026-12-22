"""Поиск по архиву и проверка цитат. Без сети, поэтому легко тестировать."""

import math
import re

STOP = set(
    """
а без бы был была были было быть в вам вас ваш весь во вот все всё вы где да для до его ее её если
есть еще ещё же за и из или им их к как какая какие какой какую когда кто ли меня мне много мой моя
мы на над нам нас наш не него нее неё нет ни но ну о об он она они от по под при про с со своей свой
себя так там твой твоя твои твоей твоего твою тебе тебя то тобой ты у уже чем что чтобы это этот эта
я расскажи расскажите рассказать скажи помнишь самое самый самая самую бабушка бабушке бабуля очень
можешь почему зачем сколько
""".split()
)

NOT_TOLD = "Об этом я не рассказывал(а). Придумывать не буду."


def words(s: str) -> list[str]:
    return re.findall(r"[^\W_]+", s.lower().replace("ё", "е"))


def keywords(s: str) -> list[str]:
    return list(dict.fromkeys(w for w in words(s) if len(w) > 2 and w not in STOP))


def same_word(a: str, b: str) -> bool:
    """Грубое сравнение словоформ: «война» и «войну», «работала» и «работу»."""
    if a == b:
        return True
    short, long = sorted((a, b), key=len)
    if len(short) >= 6 and long.endswith(short):  # приставки: «готовить» и «приготовить»
        return True
    prefix = 0
    while prefix < len(short) and a[prefix] == b[prefix]:
        prefix += 1
    if len(long) <= 5:
        return prefix >= 3 and prefix >= len(long) - 1
    return prefix >= 4 and prefix / len(long) >= 0.6


def search(question: str, stories: list[dict]) -> list[dict]:
    q = keywords(question)
    if not q or not stories:
        return []
    docs = [
        (s, set(words(" ".join(s.get(k) or "" for k in ("title", "question", "text", "place", "tags")))))
        for s in stories
    ]
    hits = [[any(same_word(w, x) for x in bag) for w in q] for _, bag in docs]
    weight = [math.log(1 + len(docs) / (sum(h[i] for h in hits) + 0.5)) for i in range(len(q))]
    total = sum(weight)
    scored = [(sum(w for w, ok in zip(weight, h) if ok) / total, s) for h, (s, _) in zip(hits, docs)]
    return [s for score, s in sorted(scored, key=lambda x: -x[0]) if score >= 0.45]


def not_found(person: dict) -> dict:
    return {"found": False, "answer": person.get("notTold") or NOT_TOLD, "sources": []}


def answer_literally(question: str, stories: list[dict], person: dict) -> dict:
    """Ответ без языковой модели: дословный рассказ человека."""
    found = search(question, stories)
    if not found:
        return not_found(person)
    return {"found": True, "answer": found[0]["text"], "sources": [{"id": found[0]["id"], "quote": ""}]}


def verify(raw: dict, stories: list[dict]) -> dict | None:
    """Модель обязана подтвердить ответ дословными цитатами.

    Выдуманные цитаты отбрасываем. Ответ без единой настоящей не считается воспоминанием.
    """
    answer = str(raw.get("answer") or "").strip()
    if not raw.get("found") or not answer:
        return None
    by_id = {s["id"]: s for s in stories}
    sources: dict[str, dict] = {}
    for s in raw.get("sources") or []:
        if not isinstance(s, dict):
            continue
        story = by_id.get(s.get("id"))
        quote = str(s.get("quote") or "").strip()
        q = words(quote)
        if not story or len(q) < 3 or f" {' '.join(q)} " not in f" {' '.join(words(story['text']))} ":
            continue
        sources.setdefault(story["id"], {"id": story["id"], "quote": quote})
    return {"found": True, "answer": answer, "sources": list(sources.values())} if sources else None
