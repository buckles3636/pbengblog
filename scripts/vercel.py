"""Minimal Vercel API client."""
import json
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path


def request(config, path, body=None, headers=None, timeout=90):
    """Call the API. A bytes body is sent as is, anything else as JSON."""
    raw = isinstance(body, bytes)
    url = "https://api.vercel.com" + path
    if config.get("teamId"):
        separator = "&" if "?" in path else "?"
        url += separator + urllib.parse.urlencode({"teamId": config["teamId"]})
    call = urllib.request.Request(
        url,
        data=body if raw or body is None else json.dumps(body).encode(),
        headers={
            "Authorization": "Bearer " + Path(config["tokenFile"]).read_text().strip(),
            "Content-Type": "application/octet-stream" if raw else "application/json",
            **(headers or {}),
        },
    )
    try:
        with urllib.request.urlopen(call, timeout=timeout) as response:
            return json.loads(response.read() or b"{}")
    except urllib.error.HTTPError as error:
        # The response body may repeat submitted secrets, so it is never printed.
        raise RuntimeError(f"Vercel HTTP {error.code} for {path.split('?')[0]}") from None
