#!/usr/bin/env python3
"""Serve the reviewed static build on loopback; supports Next's .html routes."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit

SITE = Path(__file__).resolve().parents[1] / "apps/web/out"

class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        original = self.path
        pathname = urlsplit(self.path).path
        candidate = (SITE / (pathname.lstrip("/") + ".html")).resolve()
        if pathname != "/" and candidate.is_relative_to(SITE) and candidate.is_file():
            self.path = pathname + ".html"
        super().do_GET()
        self.path = original

if __name__ == "__main__":
    if not (SITE / "index.html").is_file():
        raise SystemExit("Build the website first: npm run build --workspace @pbengblog/web")
    server = ThreadingHTTPServer(("127.0.0.1", 3012), partial(Handler, directory=str(SITE)))
    print("Private preview: http://127.0.0.1:3012", flush=True)
    server.serve_forever()
