# Private worker desk
Local pilot for a single trusted operator. GitHub Pages publishes only the demo. The private server is separate. No automatic messaging, banking, publishing or tool execution.

## Start on a supported computer
Use a private terminal in the repository root with Python 3.12. On Windows run

```powershell
py -3.12 -m venv .venv
.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.venv\Scripts\python.exe -m backend.start
```

On Linux or a private development workspace use

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
.venv/bin/python -m backend.start
```

Open http://127.0.0.1:8000 on that host or use an authenticated private HTTPS port preview. Never make port 8000 public. Enter the temporary token printed in the private terminal. Never paste it into Pages, Git, chat or logs. Test Source highlights with fictional notes, then review and approve or reject. Lock clears the form. Stop with Ctrl+C to invalidate the generated token. Preconfigured tokens persist until rotated and restarted.

## Controls
- SQLite defaults to ~/.aicos/private.sqlite3. AICOS_DB overrides it. Use one service instance. Stop before backing up and restore to a separate path to verify. Drafts can contain source text. No built-in disk encryption, data retention policy or remote identity management. Use fictional data until the host and backup plan are secured.
- Optional AICOS_OWNER_TOKEN and AICOS_WORKER_TOKEN must be distinct random ASCII secrets of 32+ characters each. Generate independently with secrets.token_urlsafe(36). Worker can only submit. Owner reads the 30 latest drafts, can record a final decision and can inspect the latest 100 events. Bearer credentials are not individual user accounts.
- POST /tasks uses Authorization Bearer and JSON fields id (fresh UUID per job, reuse on network retry), role (extract, research, content, support) and text (1 to 20,000 characters). GET /tasks and GET /events require owner. POST /tasks/{id}/decision accepts status approved or rejected. Only review tasks can transition. Never render draft HTML. Rate limit is 30 protected requests per role per minute. A decision never sends a message.
- Source highlights is local sentence selection. Cloud roles require AICOS_AI_KEY and AICOS_DAILY_CENTS on the server. Default zero. Do not enable until owner approves budget and data transfer. A configured worker token can consume that budget. No public-page credentials or CI secrets. One OpenAI gpt-4.1-mini request per task, store disabled, 1000 output tokens maximum. No automatic retries. Review provider data policies before use.
- Budget is a UTC-day estimate, 0–100 US cents. One billion nanodollars equals USD 1. Rates used are USD 0.40 input and 1.60 output per million tokens. Recheck [pricing](https://developers.openai.com/api/docs/models/gpt-4.1-mini) before activation. Reserve UTF-8 bytes plus overhead and maximum output before calling. Successful tasks record token totals and estimate, other attempts keep their reservation. A crash can leave a running record. Check provider usage before resubmitting. Provider billing remains authoritative. No account-wide limit across other apps.
- The research CLI uses Wikipedia for public topics. Run python -m backend.worker "Podcast production" in the activated environment. For AI summarization set AICOS_ALLOW_ONE_CALL=yes in the CLI process and configure matching worker tokens in both processes. Each enabled invocation submits a new job to the local gateway. Read the draft in the owner desk.
- Tests use python -m unittest discover -s tests and node tests/logic.cjs. Cloud interaction is simulated. A warning from the injected failure is expected.
