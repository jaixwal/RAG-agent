"""Local, single-worker ingestion. Only fully indexed lessons enter the library."""
import json
import logging
import math
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import RLock

import numpy as np

from course import LESSONS, ROOT, ollama, register_upload

MAX_BYTES = 1024**3
FORMATS = {".webm", ".mp4", ".mov", ".m4v", ".mkv"}
INPUT_FLAGS = ["-protocol_whitelist", "file", "-format_whitelist", "mov,matroska,webm"]
LOG = logging.getLogger(__name__)


class UploadError(Exception):
    """A message suitable to display to the person uploading a video."""


def write_json(path, value):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(value, ensure_ascii=False), encoding="utf-8")
    tmp.replace(path)


def probe(path):
    try:
        result = subprocess.run(
            ["ffprobe", "-v", "error", *INPUT_FLAGS, "-show_entries",
             "format=duration,format_name:stream=codec_name,codec_type,width,height:stream_disposition=attached_pic",
             "-of", "json", str(path)], capture_output=True, timeout=30, check=True)
        data = json.loads(result.stdout)
        duration = float(data["format"]["duration"])
        streams = data["streams"]
        video = next(s for s in streams if s["codec_type"] == "video"
                     and not s["disposition"]["attached_pic"])
        if not math.isfinite(duration) or duration <= 0 or not video["width"] or not video["height"]:
            raise ValueError
        audio = next((s for s in streams if s["codec_type"] == "audio"), None)
        if not audio:
            raise UploadError("No audio track found. Choose a video with spoken audio.")
        webm = "matroska" in data["format"]["format_name"]
        if webm and video["codec_name"] in ("vp8", "vp9", "av1") and audio["codec_name"] in ("opus", "vorbis"):
            ext = ".webm"
        elif not webm and video["codec_name"] == "h264" and audio["codec_name"] == "aac":
            ext = ".mp4"
        else:
            ext = ".convert"
        return math.ceil(duration), ext
    except FileNotFoundError as exc:
        raise UploadError("Install FFmpeg and ffprobe to process videos.") from exc
    except (StopIteration, ValueError, KeyError, subprocess.SubprocessError) as exc:
        raise UploadError("Cannot read this video. Choose a valid MP4, WebM, MOV, M4V or MKV file.") from exc


def ffmpeg(source, *options):
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", *INPUT_FLAGS, "-i", str(source),
                    *map(str, options)], check=True, timeout=7200)


def transcribe(source):
    import whisper
    import torch

    torch.set_num_threads(min(torch.get_num_threads(), 4))
    model = whisper.load_model("base", device="cpu")
    # As in create_chunks.py, produce English text, with automatic source language detection.
    with tempfile.TemporaryDirectory() as tmp:
        audio = Path(tmp) / "audio.wav"
        ffmpeg(source, "-map", "0:a:0", "-ac", 1, "-ar", 16000, audio)
        result = model.transcribe(str(audio), task="translate", fp16=False, verbose=None)
    chunks = [dict(start=float(s["start"]), end=float(s["end"]), text=s["text"].strip())
              for s in result["segments"] if s["text"].strip()]
    if not chunks:
        raise UploadError("Whisper found no speech. Choose a video with clear spoken audio.")
    return chunks


def embed(chunks, progress):
    rows = []
    for offset in range(0, len(chunks), 16):
        batch = [c["text"] for c in chunks[offset:offset+16]]
        response = ollama("embed", {"model": "bge-m3", "input": batch}, 120)
        matrix = np.asarray(response["embeddings"], dtype=np.float32)
        if matrix.shape != (len(batch), 1024) or not np.isfinite(matrix).all():
            raise ValueError("Invalid bge-m3 response")
        rows.append(matrix)
        progress(min(offset + len(batch), len(chunks)), len(chunks))
    return np.concatenate(rows)


class UploadStore:
    def __init__(self, root=ROOT / "uploads"):
        self.root = Path(root)
        self.jobs = {}
        self.lock = RLock()
        self.worker = ThreadPoolExecutor(max_workers=1, thread_name_prefix="video")
        pending = []
        for meta in sorted(self.root.glob("*/job.json")):
            job = json.loads(meta.read_text(encoding="utf-8"))
            n = job["number"]
            self.jobs[n] = job
            if job["state"] == "ready":
                self.publish(job)
            elif job["state"] != "failed":
                pending.append(n)
        for n in pending:
            self.enqueue(n)

    def statuses(self):
        with self.lock:
            return [dict(job) for job in self.jobs.values()]

    def update(self, n, state, message, **extra):
        with self.lock:
            job = dict(self.jobs[n], state=state, message=message, **extra)
            write_json(self.root / n / "job.json", job)
            self.jobs[n] = job

    def accept(self, file, title):
        name = Path((file.filename or "").replace("\\", "/")).name
        if Path(name).suffix.lower() not in FORMATS:
            raise UploadError("Choose an MP4, WebM, MOV, M4V or MKV video.")
        title = (title.strip() or Path(name).stem).strip()[:120]
        self.root.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=self.root) as tmp:
            source = Path(tmp) / "input"
            file.save(source)
            if source.stat().st_size > MAX_BYTES:
                raise UploadError("Choose a file up to 1 GB.")
            duration, ext = probe(source)
            with self.lock:
                n = str(max(map(int, [*LESSONS, *self.jobs]), default=10) + 1)
                while (self.root / n).exists():
                    n = str(int(n) + 1)
                folder = self.root / n
                folder.mkdir()
                filename = "original" if ext == ".convert" else "video" + ext
                source.replace(folder / filename)
                self.jobs[n] = dict(number=n, title=title, duration=duration,
                                    filename="video.mp4" if ext == ".convert" else filename)
                self.enqueue(n)
                return n

    def enqueue(self, n):
        self.update(n, "queued", "Waiting to process")
        self.worker.submit(self.process, n)

    def retry(self, n):
        with self.lock:
            if self.jobs.get(n, {}).get("state") != "failed":
                return False
            self.enqueue(n)
            return True

    def publish(self, job):
        folder = self.root / job["number"]
        chunks = json.loads((folder / "transcript.json").read_text(encoding="utf-8"))
        matrix = np.load(folder / "embeddings.npy", allow_pickle=False)
        register_upload(job, folder / job["filename"], chunks, matrix)

    def process(self, n):
        folder = self.root / n
        job = self.jobs[n]
        source = folder / job["filename"]
        transcript = folder / "transcript.json"
        error = "Could not prepare this video. Check FFmpeg and available disk space."
        try:
            self.update(n, "processing", "Preparing video")
            if (folder / "original").exists():
                ffmpeg(folder / "original", "-map", "0:V:0", "-map", "0:a:0", "-c:v", "libx264",
                       "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-pix_fmt", "yuv420p",
                       "-preset", "veryfast", "-c:a", "aac", "-movflags", "+faststart", source)
                (folder / "original").unlink()
            ffmpeg(source, "-map", "0:V:0", "-frames:v", 1, "-vf", "scale=720:-2",
                   "-q:v", 3, folder / "poster.jpg")
            if not transcript.exists():
                self.update(n, "processing", "Transcribing with Whisper")
                error = "Transcription failed. Check Whisper, its base model and FFmpeg, then retry."
                write_json(transcript, transcribe(source))
            chunks = json.loads(transcript.read_text(encoding="utf-8"))
            error = "Could not create embeddings. Start Ollama with bge-m3 installed, then retry."
            self.update(n, "processing", "Creating embeddings")
            matrix = embed(chunks, lambda i, total: self.update(
                n, "processing", f"Creating embeddings · {i} of {total}"))
            error = "Could not save the index. Check available disk space and retry."
            np.save(folder / "embeddings.npy", matrix, allow_pickle=False)
            self.publish(job)
            self.update(n, "ready", "Ready", segments=len(chunks))
        except Exception as exc:
            LOG.exception("Processing video %s failed", n)
            self.update(n, "failed", str(exc) if isinstance(exc, UploadError) else error)
