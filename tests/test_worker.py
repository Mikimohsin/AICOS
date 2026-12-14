import os
import unittest
from unittest.mock import patch
from backend.worker import prepare


@patch.dict(os.environ, {}, clear=True)
class WorkerTests(unittest.TestCase):
    def test_limits(self):
        with self.assertRaises(ValueError):
            prepare(" " * 2)
        self.assertEqual(prepare("audio", lambda url: {})["status"], "no_evidence")

    def test_review(self):
        calls = []

        def fake(url):
            calls.append(url)
            return {"query": {"pages": [{"title": "Audio", "extract": "Sound", "pageid": 4}]}}

        self.assertEqual(prepare("audio", fake)["status"], "sources_only")
        self.assertEqual(len(calls), 1)
        os.environ.update(AICOS_ALLOW_ONE_CALL="yes", AICOS_WORKER_TOKEN="w"*40)
        with patch("backend.worker.httpx.post") as post:
            post.return_value.json.return_value = {"status": "review", "id": "task"}
            result = prepare("audio", fake)
            self.assertEqual(result["status"], "review")
            self.assertEqual(post.call_args.kwargs["json"]["role"], "research")
            self.assertEqual(post.call_args.args[0], "http://127.0.0.1:8000/tasks")
            self.assertTrue(result["sources"][0]["url"].endswith("=4"))
