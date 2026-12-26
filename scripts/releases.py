"""Release files shared by the deploy providers and the publisher."""
import hashlib
import json
import os
import re
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def load_config(path=None):
    """Read the deploy config. There is no default provider: a guess could publish elsewhere."""
    path = path or ROOT / ".local/deploy-config.json"
    config = json.loads(path.read_text())
    if not isinstance(config, dict) or config.get("provider") not in ("vercel", "directory"):
        raise ValueError(f'{path}: set "provider" to "vercel" or "directory"')
    return config


def deployments():
    """Folder with one receipt per deployment and a production.json for the live one."""
    return ROOT / ".local/deployments"


def sync_dir(path):
    fd = os.open(path, os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def write_json(path, data):
    """Replace a private JSON file so that a crash leaves the old or the new one."""
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, name = tempfile.mkstemp(prefix=path.name + ".", dir=path.parent)
    try:
        with os.fdopen(fd, "w") as output:
            json.dump(data, output, indent=2)
            output.write("\n")
            output.flush()
            os.fsync(output.fileno())
        os.replace(name, path)
        sync_dir(path.parent)
    finally:
        Path(name).unlink(missing_ok=True)


def checksums(site):
    """SHA-256 of every file. Refuses symlinks, hidden files and special files."""
    if site.is_symlink() or not site.is_dir():
        raise ValueError("Expected a regular static directory")
    result = {}
    for path in sorted(site.rglob("*")):
        relative = path.relative_to(site)
        if path.is_symlink() or any(part.startswith(".") for part in relative.parts):
            raise ValueError("Static release contains hidden files or symlinks")
        if path.is_file():
            result[relative.as_posix()] = hashlib.sha256(path.read_bytes()).hexdigest()
        elif not path.is_dir():
            raise ValueError("Unsupported static entry")
    return result


def validate(release, publication_id=None):
    """Return the manifest and checksums of a deployable release, or raise."""
    manifest = json.loads((release / "manifest.json").read_text())
    if manifest.get("preview") is not False or not manifest.get("articles"):
        raise ValueError("Only nonempty published snapshots may be deployed")
    if not re.fullmatch(r"[a-zA-Z0-9-]+", manifest["id"]):
        raise ValueError("Invalid release ID")
    if publication_id and manifest.get("publicationId") != publication_id:
        raise ValueError("Publication/release mismatch")
    expected = json.loads((release / "site-checksums.json").read_text())
    if "index.html" not in expected or checksums(release / "site") != expected:
        raise ValueError("Static release integrity check failed")
    return manifest, expected


def progress_writer(record_file):
    """Record each phase in a file, so the publisher can recover an interrupted deployment."""

    def progress(phase, **values):
        if record_file:
            write_json(record_file, {"phase": phase, **values})

    return progress
