"""Deploy a release to a Vercel project through its API.

Config: projectId, projectName, tokenFile and an optional teamId.
"""
import hashlib
import json
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor

import releases
import vercel

ROUTING = {
    "version": 2,
    "cleanUrls": True,
    "trailingSlash": False,
    "git": {"deploymentEnabled": False},
    "headers": [
        {
            "source": "/(.*)",
            "headers": [{"key": "X-Content-Type-Options", "value": "nosniff"}],
        }
    ],
}
SETTINGS = {
    "nodeVersion": "24.x",
    "framework": None,
    "buildCommand": "",
    "installCommand": "",
    "outputDirectory": None,
}


def outcome(record):
    """Tell a safe retry from a deployment that Vercel may have accepted."""
    if record.get("phase") == "ready" and record.get("id"):
        return "succeeded"
    if record.get("phase") == "failed":
        return "failed"
    if record.get("id"):
        return "reconcile"
    return "failed" if record.get("phase") == "uploading" else "needs_review"


def remote_outcome(config, record):
    """Ask Vercel how a known deployment ended. Never submits anything."""
    try:
        path = "/v13/deployments/" + urllib.parse.quote(record["id"], safe="")
        remote = vercel.request(config, path, timeout=20)
        if remote.get("projectId") != config["projectId"]:
            return "needs_review"
        states = {"READY": "succeeded", "ERROR": "failed", "CANCELED": "failed"}
        return states.get(remote.get("readyState"), "needs_review")
    except Exception:
        return "needs_review"


def recover(config, record):
    result = outcome(record)
    if result == "reconcile":
        # Receipts from before a move to another provider are left for a person to check.
        known = config.get("provider") == "vercel"
        result = remote_outcome(config, record) if known else "needs_review"
    if result == "succeeded":
        saved = releases.deployments() / (record["id"] + ".json")
        if saved.is_file():
            metadata = {**json.loads(saved.read_text()), "readyState": "READY"}
            releases.write_json(saved.parent / "production.json", metadata)
    return result


def upload(config, site, name):
    data = (site / name).read_bytes()
    digest = hashlib.sha1(data).hexdigest()
    headers = {"x-vercel-digest": digest, "x-vercel-size": str(len(data))}
    for attempt in range(3):
        try:
            vercel.request(config, "/v2/files", data, headers)
            break
        except RuntimeError:
            if attempt == 2:
                raise
            time.sleep(2**attempt)
    return {"file": name, "sha": digest, "size": len(data)}


def wait_until_ready(config, deployment_id):
    for _ in range(60):
        status = vercel.request(config, "/v13/deployments/" + deployment_id)
        if status.get("readyState") in ("READY", "ERROR", "CANCELED"):
            return status
        time.sleep(3)
    raise SystemExit("Deployment still pending; check Vercel before retrying.")


def deploy(config, release, production=False, record_file=None, publication_id=None):
    manifest, expected = releases.validate(release, publication_id)
    progress = releases.progress_writer(record_file)
    progress("uploading")
    project = vercel.request(config, "/v9/projects/" + config["projectId"])
    if project["name"] != config["projectName"]:
        raise SystemExit("Project name/ID mismatch")
    with ThreadPoolExecutor(max_workers=4) as pool:
        files = list(pool.map(lambda name: upload(config, release / "site", name), expected))
    files.append({"file": "vercel.json", "data": json.dumps(ROUTING)})
    body = {
        "name": config["projectName"],
        "project": config["projectId"],
        "files": files,
        "projectSettings": SETTINGS,
        "meta": {"pbengblogRelease": manifest["id"]},
    }
    if production:
        body["target"] = "production"
    if publication_id:
        body["meta"]["pbengblogPublication"] = publication_id
    progress("submitting")
    result = vercel.request(config, "/v13/deployments", body)
    identity = {"id": result["id"], "release": manifest["id"]}
    progress("deploying", **identity)
    live = project.get("targets", {}).get("production") or {}
    record = {
        **{key: result.get(key) for key in ("id", "url", "readyState", "projectId")},
        "release": manifest["id"],
        "production": production,
        "previousProduction": live.get("id"),
    }
    releases.write_json(releases.deployments() / (result["id"] + ".json"), record)
    print("Deployment created:", record["url"], flush=True)
    status = wait_until_ready(config, result["id"])
    if status["readyState"] != "READY":
        progress("failed", **identity)
        raise SystemExit(f"Deployment failed: {status.get('errorMessage', 'Check Vercel logs')}")
    progress("ready", **identity)
    record["readyState"] = "READY"
    kind = "production" if production else "preview"
    releases.write_json(releases.deployments() / f"{kind}.json", record)
    print(json.dumps(record))
    return record
