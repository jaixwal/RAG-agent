import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np

import app
import course
import uploads


class UploadTests(unittest.TestCase):
    headers = {"X-Sigma-Upload": "1"}

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.store = uploads.UploadStore(self.root)
        self.client = app.app.test_client()
        for mapping in (course.CHUNKS, course.LESSONS, course.VIDEOS, course.UPLOAD_VECTORS):
            backup = patch.dict(mapping)
            backup.start()
            self.addCleanup(backup.stop)
        self.addCleanup(course.documents.cache_clear)
        store_patch = patch.object(app, "uploads", self.store)
        store_patch.start()
        self.addCleanup(store_patch.stop)
        self.addCleanup(self.store.worker.shutdown)

    def send(self, filename="example.mp4"):
        return self.client.post("/api/uploads", data={
            "video": (io.BytesIO(b"fixture"), filename), "title": "Demo"
        }, headers=self.headers)

    def test_reject_invalid(self):
        self.assertEqual(self.client.post("/api/uploads").status_code, 403)
        self.assertEqual(self.send("notes.txt").status_code, 400)
        self.assertEqual(self.send("invalid.mp4").status_code, 400)
        self.assertFalse(self.store.statuses())

    def test_batches(self):
        rows = [{"text": str(i)} for i in range(20)]
        progress = []
        with patch("uploads.ollama", side_effect=lambda endpoint, data, timeout: {
            "embeddings": [[1] * 1024 for _ in data["input"]]
        }):
            result = uploads.embed(rows, lambda done, total: progress.append((done, total)))
        self.assertEqual(result.shape, (20, 1024))
        self.assertEqual(progress, [(16, 20), (20, 20)])

    @patch("uploads.probe", return_value=(12, ".mp4"))
    @patch("uploads.ffmpeg")
    @patch("uploads.transcribe", return_value=[dict(start=3, end=7, text="HTML and chromatography")])
    def test_retry_search_and_reload(self, transcribe, ffmpeg, probe):
        with self.assertLogs("uploads", level="ERROR"), patch("uploads.ollama", side_effect=ConnectionError):
            response = self.send("../../example.mp4")
            self.assertEqual(response.status_code, 202)
            n = response.json["number"]
            self.store.worker.submit(lambda: None).result(timeout=5)
        self.assertNotIn(n, course.LESSONS)
        self.assertEqual(self.store.jobs[n]["state"], "failed")
        self.assertTrue((self.root / n / "transcript.json").is_file())
        retry = f"/api/uploads/{n}/retry"
        with patch("uploads.ollama", return_value={"embeddings": [[1] * 1024]}):
            self.assertEqual(self.client.post(retry, headers=self.headers).status_code, 202)
            self.store.worker.shutdown()
        transcribe.assert_called_once()
        self.assertEqual(self.client.post(retry, headers=self.headers).status_code, 409)
        self.assertEqual(self.client.get("/api/uploads").json["jobs"][0]["state"], "ready")
        self.assertEqual(self.client.get("/api/transcript/" + n).json[0]["start"], 3)
        self.assertTrue((self.root / n / "embeddings.npy").is_file())
        for mapping in (course.CHUNKS, course.LESSONS, course.VIDEOS, course.UPLOAD_VECTORS):
            del mapping[n]
        restored = uploads.UploadStore(self.root)
        self.addCleanup(restored.worker.shutdown)
        self.assertEqual(course.LESSONS[n]["title"], "Demo")
        with patch("course.ollama", side_effect=ConnectionError):
            self.assertEqual(course.answer("What is HTML?", selected=n)["sources"][0]["number"], n)
            self.assertEqual(course.answer("chromatography")["sources"][0]["number"], n)
        with patch("course.ollama", return_value={"embeddings": [[1] * 1024]}), \
             patch("course.vectors", return_value=np.zeros((sum(len(course.CHUNKS[k])
                   for k in course.ORIGINAL), 1024))):
            numbers = tuple(course.LESSONS)
            scores = course.similarities("chromatography", numbers)
            self.assertEqual(len(scores), len(course.documents(numbers)[0]))
            self.assertAlmostEqual(float(scores[-1]), 1.0)
