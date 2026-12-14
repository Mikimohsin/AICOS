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

        def fake(url, body=None):
            calls.append(url)
            if body:
                self.assertEqual(body["max_completion_tokens"], 500)
                return {"choices": [{"message": {"content": "Draft"}}]}
            return {"query": {"pages": [{"title": "Audio", "extract": "Sound", "pageid": 4}]}}

        self.assertEqual(prepare("audio", fake)["status"], "sources_only")
        self.assertEqual(len(calls), 1)
        os.environ.update(AICOS_ALLOW_ONE_CALL="yes", AICOS_MODEL="fake", AICOS_AI_KEY="fake")
        result = prepare("audio", fake)
        self.assertEqual(result["status"], "owner_review")
        self.assertEqual(len(calls), 3)
        self.assertTrue(result["sources"][0]["url"].endswith("=4"))
