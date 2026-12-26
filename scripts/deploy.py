#!/usr/bin/env python3
"""Verify a prepared release and deploy it with the provider in .local/deploy-config.json."""
import argparse
import fcntl
import os
from pathlib import Path

import deploy_directory
import deploy_vercel
import releases

PROVIDERS = {"directory": deploy_directory, "vercel": deploy_vercel}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("release", type=Path)
    parser.add_argument("--production", action="store_true", help="Make the release live")
    parser.add_argument("--check", action="store_true", help="Only verify the release")
    parser.add_argument("--publication-id")
    parser.add_argument("--record-file", type=Path, help="Progress file for the publisher")
    parser.add_argument("--config", type=Path)
    args = parser.parse_args()
    os.umask(0o077)
    release = args.release.resolve()
    manifest, files = releases.validate(release, args.publication_id)
    if args.check:
        print(f"Verified {len(files)} files for {manifest['articles']} articles. Not deployed.")
        return
    try:
        config = releases.load_config(args.config)
    except (OSError, ValueError) as error:
        raise SystemExit(f"Not deployed. {error}")
    (releases.ROOT / ".local").mkdir(exist_ok=True)
    with (releases.ROOT / ".local/publish.lock").open("a") as lock:
        if os.environ.get("PB_RELEASE_LOCK_HELD") != "1":
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        PROVIDERS[config["provider"]].deploy(
            config, release, args.production, args.record_file, args.publication_id
        )


if __name__ == "__main__":
    main()
