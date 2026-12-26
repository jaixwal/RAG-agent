"""Retrieve timestamped course passages locally, with optional Ollama support."""
import json
import re
from collections import Counter
from functools import lru_cache
from math import log
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen

from chapters import CHAPTERS

ROOT = Path(__file__).resolve().parent
DURATIONS = {"2": 1710, "6": 795, "10": 887}
LESSONS = {}
CHUNKS = {}
VIDEOS = {}
for path in sorted((ROOT / "json").glob("*.json")):
    chunks = json.loads(path.read_text(encoding="utf-8"))["chunks"]
    if not chunks:
        continue
    first = chunks[0]
    number = str(first["number"])
    video = next((ROOT / "samplevids").glob(f"*#{number} *.webm"), None)
    if video:
        VIDEOS[number] = video
    if not video:
        continue
    youtube = re.search(r"\[([\w-]+)\]", video.name) if video else None
    CHUNKS[number] = chunks
    LESSONS[number] = dict(number=number, title=first["title"],
                           duration=DURATIONS.get(number, int(chunks[-1]["end"])),
                           youtube=youtube[1] if youtube else None, local=bool(video))

STOP = set("""a an the to how can could should would do doing does did i my in on and or with why
    me show tell explain where when is it are for of there this that which we you he they his
    what about from as by use using get want know course lesson tutorial sigma taught teach
    timestamp time at please find learn more any give question who have has was be into html5
    make create build put set start today now first add need work works does help explained
    discuss discussed cover covers covered talks talk instructor video videos""".split())


def words(text):
    return re.findall(r"[a-z0-9]+", text.lower().replace("html5", "html"))


def terms(text):
    return {w.rstrip("s") if len(w) > 4 and not w.endswith("ss") else w
            for w in words(text) if w not in STOP and len(w) > 1}


ORIGINAL = tuple(CHUNKS)
UPLOAD_VECTORS = {}


def register_upload(job, path, chunks, matrix):
    import numpy as np
    n = job["number"]
    if matrix.shape != (len(chunks), 1024):
        raise ValueError("Transcript and embeddings disagree")
    UPLOAD_VECTORS[n] = matrix / np.maximum(np.linalg.norm(matrix, axis=1, keepdims=True), 1e-8)
    VIDEOS[n] = path
    CHUNKS[n] = chunks
    # Publishing the lesson last keeps concurrent searches on a consistent snapshot.
    LESSONS[n] = dict(number=n, title=job["title"], duration=job["duration"],
                      uploaded=True, local=True, youtube=None)


@lru_cache(maxsize=2)
def documents(numbers):
    rows = [(n, i, terms(c["text"])) for n in numbers for i, c in enumerate(CHUNKS[n])]
    frequency = Counter(w for _, _, doc in rows for w in doc)
    return rows, {w: log(1 + len(rows) / count) for w, count in frequency.items()}


def ollama(endpoint, data, timeout):
    req = Request(f"http://127.0.0.1:11434/api/{endpoint}", json.dumps(data).encode(),
                  {"Content-Type": "application/json"})
    with urlopen(req, timeout=timeout) as response:
        return json.load(response)


@lru_cache(maxsize=1)
def vectors():
    import joblib
    import numpy as np
    # Match by metadata because read_chunks.py traverses the files in OS order.
    frame = joblib.load(ROOT / "embeddings.joblib")
    lookup = {(str(r.number), r.start, r.text): r.embedding for r in frame.itertuples()}
    matrix = np.asarray([lookup[n, c["start"], c["text"]]
                         for n in ORIGINAL for c in CHUNKS[n]], dtype="float32")
    return matrix / np.maximum(np.linalg.norm(matrix, axis=1, keepdims=True), 1e-8)


def similarities(question, numbers):
    vector = ollama("embed", {"model": "bge-m3", "input": [question]}, 8)["embeddings"][0]
    import numpy as np
    unit = np.asarray(vector, dtype=np.float32) / np.linalg.norm(vector)
    scores = []
    if ORIGINAL:
        try:
            scores.append(vectors() @ unit)
        except (FileNotFoundError, KeyError):
            scores.append(np.zeros(sum(len(CHUNKS[n]) for n in ORIGINAL)))
    scores.extend(UPLOAD_VECTORS[n] @ unit for n in numbers if n not in ORIGINAL)
    return np.concatenate(scores)


def chapter_matches(question):
    phrase = " " + " ".join(words(question)) + " "
    matches = []
    for num, start, title, aliases, note in CHAPTERS:
        n = str(num)
        if n not in ORIGINAL:
            continue
        keys = [key for key in aliases.split("|") if f" {' '.join(words(key))} " in phrase]
        if not keys:
            continue
        weight = max(0.4 if k in ("html", "video", "website") else len(k.split()) for k in keys)
        matches.append((weight, n, start, title, note))
    matches.sort(key=lambda m: -m[0])
    if matches and matches[0][0] >= 1:
        matches = [m for m in matches if m[0] >= 1]
    return matches[:3]


def passage(number, index):
    rows = CHUNKS[number]
    return " ".join(c["text"].strip() for c in rows[index:index+10])


def answer(question, selected=None, previous=""):
    numbers = tuple(LESSONS)
    if not numbers:
        return dict(text="Upload a video to start asking questions.", sources=[], mode="search")
    scope = [selected] if selected else numbers
    rows, weights = documents(numbers)
    if previous and not chapter_matches(question) and re.search(
        r"\b(it|that|this|those|them|example|more|why|elaborate)\b", question, re.I
    ):
        question = f"{previous}\nFollow-up: {question}"
    matches = chapter_matches(question)
    query = terms(question)
    if not (query & {"embed", "embedding", "play", "insert"}) and query - {"html"}:
        matches = [m for m in matches if m[0] != 0.4 or m[1] != "10"]
    outside_scope = bool(matches) and all(m[1] not in scope for m in matches)
    matches = [m for m in matches if m[1] in scope]
    missing = dict(text="I couldn’t find that in " + ("this video. Try searching all videos."
                   if selected else "these lessons. Try asking about HTML, SEO, or media elements."),
                   sources=[], mode="search")
    if outside_scope and selected in ORIGINAL:
        return missing
    semantic = None
    try:
        semantic = similarities(question, numbers)
    except (OSError, URLError, ImportError, ValueError, KeyError, IndexError, EOFError):
        pass
    results = []
    for idx, (n, i, doc) in enumerate(rows):
        if n not in scope:
            continue
        common = query & doc
        sim = float(semantic[idx]) if semantic is not None else 0
        if not common and (not query or sim < 0.69):
            continue
        score = sum(weights[t] for t in common) / max(len(doc), 3)**0.35 + sim * 6
        results.append((score, n, i))

    sources, contexts, notes = [], [], []
    def add(n, i, title):
        start = int(CHUNKS[n][i]["start"])
        if any(s["number"] == n and abs(s["start"] - start) < 40 for s in sources):
            return
        sources.append(dict(number=n, start=start, title=title))
        contexts.append(passage(n, i))

    for _, n, start, title, note in matches:
        i = min(range(len(CHUNKS[n])), key=lambda j: abs(CHUNKS[n][j]["start"] - start))
        add(n, i, title)
        notes.append(note)
        # Include the most relevant demonstration inside the chapter, even if
        # its opening lines only introduce the topic.
        end = min((t for num, t, *_ in CHAPTERS if str(num) == n and t > start),
                  default=LESSONS[n]["duration"])
        best = max(((score, j) for score, num, j in results
                    if num == n and start <= CHUNKS[n][j]["start"] < end), default=None)
        if best and best[1] >= i + 10:
            contexts.append(passage(n, best[1] - 1))
    for score, n, i in sorted(results, reverse=True):
        if len(sources) >= 3:
            break
        if n in ORIGINAL and (matches or score < 1.35):
            continue
        add(n, max(0, i-1), LESSONS[n]["title"])

    if selected in UPLOAD_VECTORS and re.search(r"\b(summary|summarize|overview|beginning|middle|end)\b", question, re.I):
        sources.clear()
        contexts.clear()
        count = len(CHUNKS[selected])
        sections = {"beginning": 0, "middle": count // 2, "end": max(0, count - 10)}
        indices = [i for key, i in sections.items() if key in words(question)]
        for i in indices or sections.values():
            add(selected, i, LESSONS[selected]["title"])
    if not sources:
        return missing
    fallback = " ".join(notes) or "Here are the closest transcript matches. Play a clip to hear the explanation in context."
    if semantic is not None:
        prompt = f"""You are a concise course tutor. Answer the question in plain text,
in 2-4 sentences using only the study notes and translated transcript extracts below.
The notes correct transcription errors. Prefer them. Do not give timestamps, video numbers,
greetings, markdown, or invented examples. If the material cannot answer, reply only NO_MATCH.
Notes: {json.dumps(notes)}
Extracts: {json.dumps(contexts)}
Student question: {json.dumps(question)}
Answer:"""
        try:
            text = ollama("generate", {"model": "llama3.2:1b", "prompt": prompt, "stream": False,
                          "options": {"temperature": 0, "num_predict": 200}}, 20)["response"].strip()
            if text and "NO_MATCH" not in text and not re.search(r"\d+:\d\d|video #?\d+", text, re.I):
                return dict(text=text, sources=sources, mode="ollama")
        except (OSError, URLError, ValueError, KeyError):
            pass
    return dict(text=fallback, sources=sources, mode="search")
