"""AICOS single-owner private service. Keep off the public internet."""
import logging
import os
import secrets
import sqlite3
import time
from contextlib import closing, contextmanager
from pathlib import Path
from typing import Literal
from uuid import UUID

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from . import gateway


class Task(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    id: UUID
    role: Literal["extract", "research", "content", "support"]
    text: str = Field(min_length=1, max_length=20000)


class Decision(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal["approved", "rejected"]


def create_app():
    owner = os.environ.get("AICOS_OWNER_TOKEN", "")
    worker = os.environ.get("AICOS_WORKER_TOKEN", "")
    if any(len(k) < 32 or not k.isascii() or any(c.isspace() for c in k)
           for k in (owner, worker) if k) or not owner or owner == worker:
        raise RuntimeError("Set distinct random credentials (32+ ASCII characters)")
    budget = int(os.getenv("AICOS_DAILY_CENTS", "0")) * 10_000_000
    if not 0 <= budget <= 1_000_000_000:
        raise RuntimeError("Daily cents must be 0 to 100")
    path = Path(os.getenv("AICOS_DB", str(Path.home() / ".aicos" / "private.sqlite3")))
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    path.touch(mode=0o600, exist_ok=True)

    @contextmanager
    def db():
        with closing(sqlite3.connect(path, timeout=5)) as conn, conn:
            conn.row_factory = sqlite3.Row
            conn.execute("BEGIN IMMEDIATE")
            yield conn

    with db() as con:
        con.executescript("""
        CREATE TABLE IF NOT EXISTS tasks(
          id TEXT PRIMARY KEY, actor TEXT, role TEXT, created INTEGER, status TEXT,
          model TEXT, draft TEXT, input_tokens INTEGER, output_tokens INTEGER, held_nusd INTEGER);
        CREATE TABLE IF NOT EXISTS events(
          stamp INTEGER, actor TEXT, task TEXT, action TEXT);
        CREATE TABLE IF NOT EXISTS hits(stamp INTEGER, bucket TEXT);
        """)

    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

    @app.exception_handler(RequestValidationError)
    async def invalid(request, exc):
        return JSONResponse({"detail": "Invalid input"}, 422)

    @app.middleware("http")
    async def protect(request: Request, call_next):
        if request.url.path not in {"/", "/desk.js", "/health"}:
            auth = request.headers.get("authorization", "").encode()
            actor = "unknown"
            for name, key in (("owner", owner), ("worker", worker)):
                if key and secrets.compare_digest(auth, ("Bearer " + key).encode()):
                    actor = name
            now = int(time.time())
            with db() as con:
                con.execute("DELETE FROM hits WHERE stamp<=?", (now-60,))
                count = con.execute("SELECT count(*) FROM hits WHERE bucket=?", (actor,)).fetchone()[0]
                if count >= 30:
                    return JSONResponse({"detail": "Rate limit"}, 429)
                con.execute("INSERT INTO hits VALUES (?,?)", (now, actor))
            if actor == "unknown":
                return JSONResponse({"detail": "Authentication required"}, 401)
            request.state.actor = actor
            if actor != "owner" and (request.method, request.url.path) != ("POST", "/tasks"):
                return JSONResponse({"detail": "Owner required"}, 403)
            if request.method == "POST":
                size = request.headers.get("content-length", "")
                if not size.isdigit() or len(size) > 6 or int(size) > 100000:
                    return JSONResponse({"detail": "Length required, max 100 KB"}, 413)
                if request.headers.get("content-type", "").split(";")[0] != "application/json":
                    return JSONResponse({"detail": "JSON required"}, 415)
        response = await call_next(request)
        response.headers.update({"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
                                 "Content-Security-Policy": "default-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"})
        return response

    @app.get("/")
    def desk():
        return FileResponse(Path(__file__).with_name("desk.html"))

    @app.get("/desk.js")
    def scripts():
        return FileResponse(Path(__file__).with_name("desk.js"), media_type="text/javascript")

    @app.get("/health")
    def health():
        return {"status": "ok"}

    @app.post("/tasks", status_code=201)
    def run(task: Task, request: Request):
        actor, uid, now = request.state.actor, str(task.id), int(time.time())
        paid = task.role != "extract"
        reserve = 0
        if paid:
            if not budget or not os.getenv("AICOS_AI_KEY"):
                raise HTTPException(503, "Cloud calls disabled")
            body, ceiling = gateway.payload(task.role, task.text)
            reserve = ceiling * 400 + gateway.MAX_OUTPUT * 1600
        with db() as con:
            if con.execute("SELECT 1 FROM tasks WHERE id=?", (uid,)).fetchone():
                raise HTTPException(409, "Duplicate task")
            spent = con.execute("SELECT coalesce(sum(held_nusd),0) FROM tasks WHERE created>=?",
                                (now-now%86400,)).fetchone()[0]
            if paid and spent + reserve > budget:
                raise HTTPException(429, "UTC daily limit")
            con.execute("""INSERT INTO tasks(id,actor,role,created,status,model,held_nusd)
                           VALUES(?,?,?,?,'running',?,?)""",
                        (uid, actor, task.role, now, gateway.MODEL if paid else "local", reserve))
            con.execute("INSERT INTO events VALUES(?,?,?,?)", (now, actor, uid, "started"))
        try:
            draft, tin, tout = gateway.generate(body, ceiling) if paid else (gateway.extract(task.text), 0, 0)
            cost = tin * 400 + tout * 1600
            result = "review"
        except Exception:
            logging.warning("Worker failed for task %s", uid)
            draft, tin, tout, cost, result = None, None, None, reserve, "failed"
        with db() as con:
            con.execute("""UPDATE tasks SET status=?,draft=?,input_tokens=?,output_tokens=?,
                           held_nusd=? WHERE id=?""", (result, draft, tin, tout, cost, uid))
            con.execute("INSERT INTO events VALUES(?,?,?,?)", (int(time.time()), actor, uid, result))
        if result == "failed":
            raise HTTPException(502, "Worker failed. Reservation retained.")
        return {"id": uid, "status": result}

    @app.get("/tasks")
    def tasks():
        with db() as con:
            return [dict(r) for r in con.execute("SELECT * FROM tasks ORDER BY rowid DESC LIMIT 30")]

    @app.get("/events")
    def events():
        with db() as con:
            return [dict(r) for r in con.execute("SELECT * FROM events ORDER BY rowid DESC LIMIT 100")]

    @app.post("/tasks/{uid}/decision")
    def decide(uid: UUID, decision: Decision):
        with db() as con:
            changed = con.execute("UPDATE tasks SET status=? WHERE id=? AND status='review'",
                                  (decision.status, str(uid))).rowcount
            if not changed:
                raise HTTPException(409, "No draft awaiting review")
            con.execute("INSERT INTO events VALUES(?,?,?,?)",
                        (int(time.time()), "owner", str(uid), decision.status))
        return {"status": decision.status}

    return app
