"""Deploy to a local directory that a web server reads through the `current` symlink.

Config: url and siteRoot, an existing directory that the web server can read. It gets
releases/ and current.
"""
import json
import os
import re
import shutil
import tempfile
from pathlib import Path

import releases


def locate(config, deployment_id):
    """The deployed directory and the private receipt of a deployment."""
    if not re.fullmatch(r"local-[a-zA-Z0-9-]+", deployment_id):
        raise ValueError("Invalid local deployment ID")
    directory = Path(config["siteRoot"]) / "releases" / deployment_id
    return directory, releases.deployments() / (deployment_id + ".json")


def is_live(config, directory):
    current = Path(config["siteRoot"]) / "current"
    return current.is_symlink() and current.resolve() == (directory / "site").resolve()


def finish(record, directory, receipt):
    ready = {**record, "provider": "local", "readyState": "READY", "committed": True}
    releases.write_json(directory / "deployment.json", ready)
    releases.write_json(receipt, ready)
    releases.write_json(receipt.parent / "production.json", ready)
    return ready


def recover(config, record):
    """Outcome of an interrupted deployment. Only reads; never deploys again."""
    try:
        directory, receipt = locate(config, record["id"])
        staged = json.loads((directory / "deployment.json").read_text())
        if any(staged.get(key) != record.get(key) for key in ("id", "release", "publicationId")):
            return "needs_review"
        expected = json.loads((directory / "site-checksums.json").read_text())
        if releases.checksums(directory / "site") != expected:
            return "needs_review"
        if is_live(config, directory):
            finish(staged, directory, receipt)
            return "succeeded"
        # A committed release may have been replaced since; the newer one keeps its metadata.
        return "succeeded" if staged.get("committed") else "needs_review"
    except (OSError, ValueError, KeyError, TypeError):
        return "needs_review"


def make_durable(staging):
    """Set web-readable modes and flush every file and directory."""
    for path in (staging / "site").rglob("*"):
        path.chmod(0o755 if path.is_dir() else 0o644)
        if path.is_file():
            with path.open("rb") as file:
                os.fsync(file.fileno())
    (staging / "site").chmod(0o755)
    folders = [path for path in staging.rglob("*") if path.is_dir()]
    for path in sorted(folders, key=lambda path: len(path.parts), reverse=True):
        releases.sync_dir(path)
    staging.chmod(0o755)
    releases.sync_dir(staging)


def stage(source, expected, record, directory):
    """Copy and verify the release beside the live one, then move it into place."""
    staging = Path(tempfile.mkdtemp(prefix=".stage-", dir=directory.parent))
    try:
        shutil.copytree(source, staging / "site")
        if releases.checksums(staging / "site") != expected:
            raise ValueError("Copied release integrity mismatch")
        releases.write_json(staging / "site-checksums.json", expected)
        releases.write_json(staging / "deployment.json", record)
        make_durable(staging)
        staging.rename(directory)
        releases.sync_dir(directory.parent)
    finally:
        if staging.exists():
            shutil.rmtree(staging)


def activate(config, directory):
    site_root = Path(config["siteRoot"])
    temporary = site_root / f"current.new.{os.getpid()}"
    try:
        temporary.symlink_to(directory / "site")
        temporary.replace(site_root / "current")
        releases.sync_dir(site_root)
    finally:
        if temporary.is_symlink():
            temporary.unlink()


def deploy(config, release, production=False, record_file=None, publication_id=None):
    manifest, expected = releases.validate(release, publication_id)
    site_root = Path(config["siteRoot"])
    if not site_root.is_absolute() or not site_root.is_dir():
        raise ValueError("siteRoot must be the absolute path of an existing directory")
    identity = {
        "provider": "local",
        "id": "local-" + manifest["id"],
        "release": manifest["id"],
        "publicationId": manifest.get("publicationId"),
    }
    directory, receipt = locate(config, identity["id"])
    progress = releases.progress_writer(record_file)
    progress("uploading", **identity)
    directory.parent.mkdir(exist_ok=True)
    directory.parent.chmod(0o755)
    current = site_root / "current"
    record = {
        **identity,
        "url": config["url"],
        "production": production,
        "readyState": "STAGED",
        "committed": False,
        "previousProduction": str(current.resolve()) if current.is_symlink() else None,
    }
    if directory.exists():
        saved = json.loads((directory / "deployment.json").read_text())
        same_job = saved.get("publicationId") == identity["publicationId"]
        if not same_job or releases.checksums(directory / "site") != expected:
            raise ValueError("Existing release identity/content mismatch")
        if saved.get("committed"):
            # Never roll back a newer release silently.
            if not is_live(config, directory):
                raise ValueError("Release was replaced by a newer one; use explicit rollback")
            record = saved
        else:
            releases.write_json(directory / "deployment.json", record)
    else:
        stage(release / "site", expected, record, directory)
    releases.write_json(receipt, record)
    if not production:
        print("Staged local release:", directory / "site")
        return record
    progress("deploying", **identity)
    activate(config, directory)
    ready = finish(record, directory, receipt)
    progress("ready", **identity)
    print("Published local release:", identity["id"])
    return ready
