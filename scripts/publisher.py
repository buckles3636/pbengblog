#!/usr/bin/env python3
"""Publishes queued articles, one at a time. Runs fixed local scripts, never queued commands."""
import argparse
import fcntl
import json
import os
import signal
import subprocess
import time
import uuid
from pathlib import Path

import psycopg
from psycopg.rows import dict_row

import deploy_directory
import deploy_vercel
import releases

STEP_TIMEOUT = 900
MAX_LOG_BYTES = 10 * 1024 * 1024
RECONCILE_SECONDS = 30
ADVISORY_LOCK = 563632027
MESSAGES = {
    "succeeded": "Published to website",
    "failed": "Deployment failed. Your draft is saved; you can try publishing again.",
    "needs_review": "Deployment status is uncertain. Check the deployment before publishing again.",
}
STOP = False


def request_stop(*_):
    global STOP
    STOP = True


def remove_container(name):
    subprocess.run(
        ["docker", "rm", "-f", name],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        timeout=20,
    )


def terminate(process):
    os.killpg(process.pid, signal.SIGTERM)
    try:
        process.wait(timeout=5)
    except subprocess.TimeoutExpired:
        os.killpg(process.pid, signal.SIGKILL)
        process.wait()


def recover(job_id, record):
    """Decide how an unfinished or finished deployment ended. Never deploys again."""
    try:
        config = releases.load_config()
    except (OSError, ValueError):
        config = {}
    if record.get("provider") != "local":
        return deploy_vercel.recover(config, record)
    if record.get("publicationId") != job_id:
        return "needs_review"
    return deploy_directory.recover(config, record)


class Publisher:
    def __init__(self, config):
        self.connection = psycopg.connect(
            config["databaseUrl"],
            autocommit=True,
            row_factory=dict_row,
            connect_timeout=10,
            options="-c statement_timeout=15000",
        )
        query = "SELECT pg_try_advisory_lock(%s) AS locked"
        if not self.connection.execute(query, (ADVISORY_LOCK,)).fetchone()["locked"]:
            raise RuntimeError("Another publisher already owns this database")
        self.folder = releases.ROOT / ".local/publications"
        self.folder.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.last_reconcile = 0

    def heartbeat(self):
        self.connection.execute(
            """INSERT INTO publisher_state(id,heartbeat_at) VALUES (true,now())
               ON CONFLICT(id) DO UPDATE SET heartbeat_at=now()"""
        )

    def update(self, job, state, message, deployment_id=None, release_id=None):
        self.connection.execute(
            """UPDATE publication_jobs SET state=%s,message=%s,updated_at=now(),
                   deployment_id=COALESCE(%s,deployment_id),release_id=COALESCE(%s,release_id),
                   finished_at=CASE WHEN %s IN ('succeeded','failed') THEN now() ELSE NULL END
               WHERE id=%s""",
            (state, message, deployment_id, release_id, state, job["id"]),
        )
        print(f"Publication {job['id']}: {state}", flush=True)

    def paths(self, job):
        """The private log and the deployment record of a job."""
        name = str(uuid.UUID(str(job["id"])))
        return self.folder / f"{name}.log", self.folder / f"{name}.json"

    def run(self, args, job):
        """Run one step with a heartbeat, a time limit and a log size limit."""
        log, _ = self.paths(job)
        container = f"pb-publish-{job['id']}"
        env = {**os.environ, "PB_RELEASE_LOCK_HELD": "1", "PB_NODE_CONTAINER_NAME": container}
        with log.open("ab") as output:
            process = subprocess.Popen(
                args,
                cwd=releases.ROOT,
                env=env,
                stdout=output,
                stderr=subprocess.STDOUT,
                start_new_session=True,
            )
            deadline = time.monotonic() + STEP_TIMEOUT
            try:
                while process.poll() is None:
                    self.heartbeat()
                    too_long = time.monotonic() > deadline
                    if STOP or too_long or log.stat().st_size > MAX_LOG_BYTES:
                        raise RuntimeError("Publication interrupted or exceeded its limits")
                    time.sleep(2)
                return process.returncode
            finally:
                if process.poll() is None:
                    terminate(process)
                    remove_container(container)

    def reconcile(self, job):
        _, record_path = self.paths(job)
        try:
            record = json.loads(record_path.read_text())
        except (FileNotFoundError, ValueError):
            record = {}
        result = recover(str(job["id"]), record)
        self.update(job, result, MESSAGES[result], record.get("id"), record.get("release"))

    def execute(self, job):
        job_id = str(job["id"])
        self.update(job, "building", "Building website from the saved publication")
        prepare = ["bash", "scripts/prepare-release.sh", "--publication-id", job_id]
        try:
            code = self.run(prepare, job)
        except Exception:
            code = 1
        if code:
            message = "Website build failed or was interrupted."
            self.update(job, "failed", f"{message} Your draft is saved; try publishing again.")
            return
        pointer = (releases.ROOT / ".local/prepared-release").read_text().strip()
        release = (releases.ROOT / pointer).resolve()
        manifest = json.loads((release / "manifest.json").read_text())
        if manifest.get("publicationId") != job_id:
            message = "Publication integrity check failed. Your draft is saved."
            self.update(job, "failed", message)
            return
        self.update(job, "deploying", "Deploying website", release_id=manifest["id"])
        _, record_path = self.paths(job)
        deploy = ["python3", "scripts/deploy.py", str(release), "--production"]
        deploy += ["--publication-id", job_id, "--record-file", str(record_path)]
        try:
            self.run(deploy, job)
        except Exception:
            pass  # The record tells how far the deployment got.
        self.reconcile(job)

    def resume(self, job):
        if job["state"] == "queued":
            self.execute(job)
        elif job["state"] == "building":
            # An unclean stop may have left the build running.
            remove_container(f"pb-publish-{job['id']}")
            message = "The publisher restarted during the build."
            self.update(job, "failed", f"{message} Your draft is saved; publish again.")
        elif time.monotonic() - self.last_reconcile > RECONCILE_SECONDS:
            self.reconcile(job)
            self.last_reconcile = time.monotonic()

    def tick(self):
        self.heartbeat()
        job = self.connection.execute(
            """SELECT id,state FROM publication_jobs
               WHERE state IN ('queued','building','deploying','needs_review')
               ORDER BY created_at LIMIT 1"""
        ).fetchone()
        if not job:
            return
        with (releases.ROOT / ".local/publish.lock").open("a") as lock:
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                return
            self.resume(job)

    def close(self):
        self.connection.execute("UPDATE publisher_state SET heartbeat_at='epoch' WHERE id=true")
        self.connection.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path)
    parser.add_argument("--once", action="store_true", help="Process at most one job")
    parser.add_argument("--write-config", action="store_true", help="Save DATABASE_URL and exit")
    args = parser.parse_args()
    config = args.config or releases.ROOT / ".local/publisher-config.json"
    os.umask(0o077)
    if args.write_config:
        releases.write_json(config, {"databaseUrl": os.environ["DATABASE_URL"]})
        return
    signal.signal(signal.SIGTERM, request_stop)
    signal.signal(signal.SIGINT, request_stop)
    worker = Publisher(json.loads(config.read_text()))
    try:
        while not STOP:
            worker.tick()
            if args.once:
                break
            for _ in range(3):
                if not STOP:
                    time.sleep(1)
    finally:
        worker.close()


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        # Connection strings and build output stay out of the journal.
        name = type(error).__name__
        print(f"Publisher stopped ({name}); inspect private job logs.", flush=True)
        raise SystemExit(1)
