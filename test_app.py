import unittest
from unittest.mock import patch

from app import app
from course import CHUNKS, ORIGINAL


class WebsiteTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()
        offline = patch("course.similarities", side_effect=ConnectionError)
        offline.start()
        self.addCleanup(offline.stop)

    def ask(self, question, **options):
        response = self.client.post("/api/ask", json={"question": question, **options})
        self.assertEqual(response.status_code, 200)
        return response.get_json()

    def test_course(self):
        self.assertIn(b"Sigma AI", self.client.get("/").data)
        for number in ORIGINAL:
            lines = self.client.get("/api/transcript/" + number).get_json()
            self.assertEqual(len(lines), len(CHUNKS[number]))
            with self.client.get("/media/" + number, headers={"Range": "bytes=100-199"}) as clip:
                self.assertEqual(clip.status_code, 206)
                self.assertEqual(len(clip.data), 100)
                self.assertEqual(clip.mimetype, "video/webm")

    @unittest.skipUnless({"2", "6", "10"} <= set(ORIGINAL), "Optional course media unavailable")
    def test_suggestions_without_ollama(self):
        for question, number, start in [
            ("How do I build my first HTML website?", "2", 292),
            ("What are Core Web Vitals and why do they matter?", "6", 102),
            ("How do I embed a video in HTML?", "10", 56),
        ]:
            result = self.ask(question)
            self.assertEqual(result["mode"], "search")
            source = result["sources"][0]
            self.assertEqual((source["number"], source["start"]), (number, start))
            self.assertIn(start, [int(c["start"]) for c in CHUNKS[number]])

    @unittest.skipUnless({"2", "6", "10"} <= set(ORIGINAL), "Optional course media unavailable")
    def test_filter_and_followup(self):
        self.assertFalse(self.ask("What is SEO?", number="2")["sources"])
        response = self.ask("Give me an example", previous="How do I link CSS?")
        self.assertIn("style.css", response["text"])
        self.assertEqual(response["sources"][0]["number"], "2")

    def test_unrelated(self):
        for question in ("how to make pizza", "what is the weather today?", "capital of France?"):
            self.assertEqual(self.ask(question)["sources"], [])

    @unittest.skipUnless({"2", "6", "10"} <= set(ORIGINAL), "Optional course media unavailable")
    def test_model_cannot_set_playback_time(self):
        with patch("course.similarities", return_value=[0.3] * sum(map(len, CHUNKS.values()))), \
             patch("course.ollama", return_value={"response": "Go to video 8 at 09:12."}):
            response = self.ask("What is HTML?")
            self.assertNotIn("09:12", response["text"])
            self.assertEqual(response["sources"][0]["start"], 292)

    def test_invalid_requests(self):
        for data in ({}, {"question": " "}, {"question": "q", "number": "not-a-video"},
                     {"question": "q" * 1001}, {"question": "q", "previous": []}):
            self.assertEqual(self.client.post("/api/ask", json=data).status_code, 400)
        self.assertEqual(self.client.get("/media/unknown").status_code, 404)
        self.assertEqual(self.client.get("/api/transcript/unknown").status_code, 404)


if __name__ == "__main__":
    unittest.main()
