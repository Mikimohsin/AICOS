"""Private worker. Run with python -m backend.worker 'public topic'."""
import json
import os
import sys
from urllib.parse import urlencode
from uuid import uuid4

import httpx


def request(url):
    response = httpx.get(url, headers={"User-Agent": "AICOS/0.1 (https://github.com/Mikimohsin/AICOS)"},
                         timeout=20, trust_env=False, follow_redirects=False)
    response.raise_for_status()
    return response.json()


def research(topic, fetch=request):
    if not isinstance(topic, str) or not 1 <= len(topic.strip()) <= 80:
        raise ValueError("Use a public topic of 1 to 80 characters")
    query = urlencode(dict(action="query", generator="search", gsrsearch=topic,
                           gsrlimit=3, prop="extracts", exintro=1, explaintext=1,
                           exchars=700, format="json", formatversion=2))
    rows = fetch("https://en.wikipedia.org/w/api.php?" + query).get("query", {}).get("pages", [])
    return [{"title": row["title"], "excerpt": row["extract"][:700],
             "url": "https://en.wikipedia.org/?curid=" + str(int(row["pageid"]))}
            for row in rows if row.get("extract")]


def prepare(topic, fetch=request):
    sources = research(topic, fetch)
    result = dict(sources=sources, status="sources_only" if sources else "no_evidence")
    if not sources or os.getenv("AICOS_ALLOW_ONE_CALL") != "yes":
        return result
    token = os.environ.get("AICOS_WORKER_TOKEN")
    if not token:
        raise ValueError("Worker credential required")
    response = httpx.post("http://127.0.0.1:8000/tasks",
                          headers={"Authorization": "Bearer " + token},
                          json={"id": str(uuid4()), "role": "research",
                                "text": json.dumps({"topic": topic, "sources": sources})},
                          timeout=35, trust_env=False, follow_redirects=False)
    response.raise_for_status()
    result.update(response.json())
    return result


if __name__ == "__main__":
    try:
        print(json.dumps(prepare(sys.argv[1]), indent=2))
    except (httpx.HTTPError, IndexError, OSError, ValueError, KeyError, TypeError):
        sys.exit("Worker stopped. Check topic, network or private configuration. No message sent.")
