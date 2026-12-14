import os
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient

from backend.api import create_app

OWNER = {"Authorization": "Bearer " + "o"*40}
WORKER = {"Authorization": "Bearer " + "w"*40}


class PrivateDesk(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        env = patch.dict(os.environ, dict(AICOS_OWNER_TOKEN="o"*40, AICOS_WORKER_TOKEN="w"*40,
                         AICOS_DB=temp.name+"/test.sqlite3"), clear=True)
        env.start()
        self.addCleanup(env.stop)
        self.client = TestClient(create_app())
        self.task = {"id": str(uuid4()), "role": "extract", "text": "One. One. Two."}

    def test_roles(self):
        c = self.client
        self.assertEqual(c.get("/tasks").status_code, 401)
        self.assertEqual(c.get("/events", headers=WORKER).status_code, 403)
        self.assertEqual(c.post("/tasks", json=self.task, headers=WORKER).status_code, 201)
        self.assertEqual(c.post("/tasks", json=self.task, headers=WORKER).status_code, 409)
        self.assertEqual(c.get("/tasks", headers=WORKER).status_code, 403)
        url = "/tasks/"+self.task["id"]+"/decision"
        for auth, status in [(WORKER, 403), (OWNER, 200), (OWNER, 409)]:
            self.assertEqual(c.post(url, json={"status": "approved"}, headers=auth).status_code, status)
        row = TestClient(create_app()).get("/tasks", headers=OWNER).json()[0]
        self.assertEqual(row["draft"], "Source highlights\n- One.\n- Two.")
        self.assertEqual(row["status"], "approved")
        self.assertEqual(len(c.get("/events", headers=OWNER).json()), 3)

    def test_fail_closed(self):
        c = self.client
        self.task["role"] = "support"
        self.assertEqual(c.post("/tasks", json=self.task, headers=OWNER).status_code, 503)
        bad = c.post("/tasks", json=dict(self.task, send="sensitive"), headers=OWNER)
        self.assertEqual(bad.status_code, 422)
        self.assertNotIn("sensitive", bad.text)
        for _ in range(30):
            c.get("/tasks")
        self.assertEqual(c.get("/tasks").status_code, 429)
        self.assertEqual(c.get("/tasks", headers=OWNER).status_code, 200)
        del os.environ["AICOS_OWNER_TOKEN"]
        with self.assertRaises(RuntimeError):
            create_app()

    @patch("backend.gateway.httpx.Client")
    def test_provider(self, client):
        post = client.return_value.__enter__.return_value.post
        os.environ.update(AICOS_AI_KEY="fake", AICOS_DAILY_CENTS="1")
        c = TestClient(create_app())
        post.return_value.json.return_value = {
            "choices": [{"finish_reason": "stop", "message": {"content": "Draft"}}],
            "usage": {"prompt_tokens": 20, "completion_tokens": 10}}
        self.task["role"] = "content"
        self.assertEqual(c.post("/tasks", json=self.task, headers=WORKER).status_code, 201)
        row = c.get("/tasks", headers=OWNER).json()[0]
        self.assertEqual(row["held_nusd"], 24000)
        self.assertEqual(row["status"], "review")
        self.assertFalse(post.call_args.kwargs["json"]["store"])
        self.assertEqual(post.call_count, 1)

    @patch("backend.gateway.generate", side_effect=RuntimeError("private-error"))
    def test_budget(self, provider):
        os.environ.update(AICOS_AI_KEY="fake", AICOS_DAILY_CENTS="1")
        c = TestClient(create_app())

        def submit(_):
            return c.post("/tasks", headers=WORKER, json=dict(
                self.task, role="research", id=str(uuid4()), text="a"*14000))

        with ThreadPoolExecutor(2) as pool:
            results = list(pool.map(submit, range(2)))
        self.assertEqual(sorted(r.status_code for r in results), [429, 502])
        self.assertEqual(provider.call_count, 1)
        self.assertEqual(c.get("/tasks", headers=OWNER).json()[0]["status"], "failed")
        self.assertNotIn("private-error", str([r.text for r in results]))
