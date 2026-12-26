#!/usr/bin/env python3
"""Deploy a Vercel routing project that proxies a domain to a self-hosted editor over HTTPS."""
import argparse
import json
import time
import urllib.parse
from pathlib import Path

import releases
import vercel

SETTINGS = {"framework": None, "buildCommand": "", "installCommand": "", "outputDirectory": None}


def load(path):
    config = json.loads(path.read_text())
    origin = urllib.parse.urlsplit(config["origin"])
    if (
        origin.scheme != "https"
        or not origin.hostname
        or origin.username
        or origin.query
        or origin.fragment
    ):
        raise SystemExit("The origin must be an HTTPS URL without credentials, query or fragment")
    if not config["domain"] or "/" in config["domain"]:
        raise SystemExit("Expected a domain name")
    return config


def find_project(config, create):
    try:
        return vercel.request(config, "/v9/projects/" + config["projectName"])
    except RuntimeError as error:
        if not create or "HTTP 404 " not in str(error):
            raise
    return vercel.request(config, "/v11/projects", {"name": config["projectName"], **SETTINGS})


def attach_domain(config, project_id):
    path = f"/v9/projects/{project_id}/domains"
    domains = vercel.request(config, path).get("domains", [])
    if not any(item["name"] == config["domain"] for item in domains):
        path = f"/v10/projects/{project_id}/domains"
        domain = vercel.request(config, path, {"name": config["domain"]})
        print("Editor domain attached; verified:", domain.get("verified"))


def routing(config):
    def header(op, key, **values):
        return {"type": "request.headers", "op": op, "target": {"key": key}, **values}

    route = {
        "src": "/(.*)",
        "dest": config["origin"].rstrip("/") + "/$1",
        "headers": {"Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow"},
        "transforms": [
            header("delete", "x-vercel-forwarded-for"),
            header("delete", "x-real-ip"),
            header(
                "set",
                "x-editor-proxy-key",
                args="$EDITOR_PROXY_SECRET",
                env=["EDITOR_PROXY_SECRET"],
            ),
        ],
    }
    return {"version": 2, "git": {"deploymentEnabled": False}, "routes": [route]}


def wait_until_ready(config, deployment_id):
    for _ in range(60):
        status = vercel.request(config, "/v13/deployments/" + deployment_id)
        if status.get("readyState") == "READY":
            return status
        if status.get("readyState") in ("ERROR", "CANCELED"):
            raise SystemExit("Editor routing deployment failed; inspect the Vercel build logs")
        time.sleep(3)
    raise SystemExit("Editor routing deployment still pending; inspect Vercel before retrying")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    default = releases.ROOT / ".local/editor-deploy-config.json"
    parser.add_argument("--config", type=Path, default=default)
    parser.add_argument("--setup", action="store_true", help="Create the project and its domain")
    parser.add_argument("--check", action="store_true", help="Only validate the config")
    args = parser.parse_args()
    config = load(args.config)
    if args.check:
        print("Editor proxy configuration valid (credentials not read).")
        return
    proxy_key = Path(config["proxyKeyFile"]).read_text().strip()
    if len(proxy_key) < 32:
        raise SystemExit("Proxy key must contain at least 32 random characters")
    project_id = find_project(config, args.setup)["id"]
    if config.get("projectId", project_id) != project_id:
        raise SystemExit("Editor project identity mismatch")
    releases.write_json(args.config, {**config, "projectId": project_id})
    # The key is stored as an encrypted variable, never in the deployment source.
    secret = {
        "key": "EDITOR_PROXY_SECRET",
        "value": proxy_key,
        "type": "encrypted",
        "target": ["production", "preview"],
    }
    vercel.request(config, f"/v10/projects/{project_id}/env?upsert=true", secret)
    if args.setup:
        attach_domain(config, project_id)
    body = {
        "name": config["projectName"],
        "project": project_id,
        "target": "production",
        "files": [
            {"file": "vercel.json", "data": json.dumps(routing(config))},
            {"file": "proxy-info.txt", "data": "PBEngBlog authenticated editor proxy\n"},
        ],
        "projectSettings": SETTINGS,
    }
    result = vercel.request(config, "/v13/deployments", body)
    print("Editor routing deployment created:", result["id"], flush=True)
    status = wait_until_ready(config, result["id"])
    record = {key: status.get(key) for key in ("id", "url", "readyState")}
    record.update(projectId=project_id, domain=config["domain"])
    releases.write_json(releases.deployments() / "editor-production.json", record)
    print(json.dumps(record))


if __name__ == "__main__":
    main()
