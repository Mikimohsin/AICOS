"""Start a loopback-only desk with a fresh session token on a private terminal."""
import os
import secrets
import sys
import uvicorn

if __name__ == "__main__":
    if not sys.stdout.isatty():
        sys.exit("Use a private interactive terminal, never a public build log.")
    if not os.environ.get("AICOS_OWNER_TOKEN"):
        os.environ["AICOS_OWNER_TOKEN"] = secrets.token_urlsafe(36)
        print("Private owner token for this session:", os.environ["AICOS_OWNER_TOKEN"])
    uvicorn.run("backend.api:create_app", factory=True, host="127.0.0.1", port=8000,
                proxy_headers=False, access_log=False)
