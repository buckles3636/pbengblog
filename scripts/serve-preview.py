#!/usr/bin/env python3
"""Serve the last website build on loopback: serve-preview.py [PORT]. Maps /page to page.html."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import sys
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
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 3012
    server = ThreadingHTTPServer(("127.0.0.1", port), partial(Handler, directory=str(SITE)))
    print(f"Private preview: http://127.0.0.1:{port}", flush=True)
    server.serve_forever()
