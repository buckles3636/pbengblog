import json
import os
import shutil
import stat
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

TEST_DB_SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "test-db.sh"


def write_exec(path: Path, content: str):
    path.write_text(content)
    path.chmod(path.stat().st_mode | stat.S_IXUSR)


class TestDbScriptTests(unittest.TestCase):
    def make_repo(self, root: Path, next_body: str):
        (root / "scripts").mkdir(parents=True)
        (root / "apps" / "editor").mkdir(parents=True)
        (root / "node_modules" / ".bin").mkdir(parents=True)
        shutil.copy(TEST_DB_SCRIPT, root / "scripts" / "test-db.sh")
        (root / ".env").write_text(
            "\n".join(
                [
                    "DATABASE_URL=postgresql://wrong:wrong@127.0.0.1:1/wrong",
                    "DATA_DIR=/wrong/data",
                    "EDITOR_PORT=1234",
                    "EDITOR_ORIGIN=https://editor.example.com",
                    "EDITOR_PASSWORD=wrong-password",
                    "EDITOR_SESSION_SECRET=wrong-session-secret-0123456789abcdef",
                    "EDITOR_PROXY_SECRET=proxy-secret-from-dotenv-0123456789abcdef",
                    "PUBLISHER_ENABLED=false",
                ]
            )
            + "\n"
        )
        write_exec(
            root / "node_modules" / ".bin" / "tsx",
            f"""#!{sys.executable}
import socket, sys
if len(sys.argv) > 1 and sys.argv[1].endswith("free-port.ts"):
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        print(s.getsockname()[1])
""",
        )
        write_exec(root / "node_modules" / ".bin" / "next", next_body)
        write_exec(root / "node_modules" / ".bin" / "playwright", "#!/usr/bin/env bash\nexit 0\n")

    def test_missing_docker_without_server_fails_clearly(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "repo"
            no_docker = Path(tmp) / "bin"
            no_docker.mkdir()
            self.make_repo(root, "#!/usr/bin/env bash\nexit 0\n")
            for cmd in ("bash", "dirname", "mktemp", "rm"):
                found = shutil.which(cmd)
                self.assertIsNotNone(found, f"missing {cmd}")
                (no_docker / cmd).symlink_to(found)
            env = {k: v for k, v in os.environ.items() if k != "PB_TEST_SERVER"}
            env["PATH"] = str(no_docker)
            run = subprocess.run(
                [str(no_docker / "bash"), str(root / "scripts" / "test-db.sh")],
                env=env,
                capture_output=True,
                text=True,
                timeout=10,
            )
            self.assertNotEqual(run.returncode, 0)
            self.assertIn("PB_TEST_SERVER", run.stderr)
            self.assertIn("Docker", run.stderr)

    def test_editor_env_isolated_from_dotenv_and_caller(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            captured = root / "captured-env.json"
            next_body = f"""#!{sys.executable}
import json, os, sys
from http.server import BaseHTTPRequestHandler, HTTPServer
port = int(sys.argv[sys.argv.index("--port") + 1])
with open({str(captured)!r}, "w") as f:
    json.dump(dict(os.environ), f)
class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.end_headers()
    def log_message(self, *args):
        pass
HTTPServer(("127.0.0.1", port), Handler).serve_forever()
"""
            self.make_repo(root, next_body)
            server = "postgresql://test:test@127.0.0.1:54321"
            env = {
                **os.environ,
                "PB_TEST_SERVER": server,
                "STRAY_TEST_SECRET": "should-not-leak",
                "EDITOR_PROXY_SECRET": "caller-proxy-secret-0123456789abcdef",
            }
            run = subprocess.run(
                ["bash", str(root / "scripts" / "test-db.sh"), "e2e"],
                env=env,
                capture_output=True,
                text=True,
                timeout=15,
            )
            self.assertEqual(run.returncode, 0, run.stderr)
            got = json.loads(captured.read_text())
            self.assertEqual(got.get("EDITOR_PROXY_SECRET"), "")
            self.assertEqual(got.get("DATABASE_URL"), f"{server}/publish_test")
            self.assertEqual(got.get("EDITOR_PASSWORD"), "e2e-test-password")
            self.assertEqual(got.get("PUBLISHER_ENABLED"), "true")
            self.assertEqual(got.get("EDITOR_ORIGIN"), f"http://localhost:{got['EDITOR_PORT']}")
            self.assertNotEqual(got.get("EDITOR_SESSION_SECRET"), "wrong-session-secret-0123456789abcdef")
            self.assertNotEqual(got.get("DATA_DIR"), "/wrong/data")
            self.assertNotIn("STRAY_TEST_SECRET", got)

    def test_editor_early_exit_prints_log(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.make_repo(root, "#!/usr/bin/env bash\necho 'boom from editor'\nexit 1\n")
            env = {**os.environ, "PB_TEST_SERVER": "postgresql://test:test@127.0.0.1:54321"}
            run = subprocess.run(
                ["bash", str(root / "scripts" / "test-db.sh"), "e2e"],
                env=env,
                capture_output=True,
                text=True,
                timeout=10,
            )
            self.assertNotEqual(run.returncode, 0)
            self.assertIn("--- editor log", run.stderr)
            self.assertIn("boom from editor", run.stderr)


if __name__ == "__main__":
    unittest.main()
