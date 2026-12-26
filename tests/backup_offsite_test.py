import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts/backup-offsite.sh"
REMOTE = [f"2026010{day}T000000-1/" for day in range(1, 5)]


class OffsiteBackupTests(unittest.TestCase):
    """Runs the script in a scratch folder with stand-ins for backup.sh and rclone."""

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        (self.root / "scripts").mkdir()
        shutil.copy(SCRIPT, self.root / "scripts")
        self.stub("scripts/backup.sh", "echo /backups/20260104T000000-1")
        listing = "\\n".join(REMOTE)
        self.stub("bin/rclone", f"""echo "$*" >> calls; [ "$1" != lsf ] || printf '{listing}\\n'""")

    def stub(self, name, body):
        path = self.root / name
        path.parent.mkdir(exist_ok=True)
        path.write_text(f"#!/bin/sh\n{body}\n")
        path.chmod(0o755)

    def backup(self, keep):
        path = f"{self.root / 'bin'}:{os.environ['PATH']}"
        env = {**os.environ, "PATH": path, "PB_BACKUP_REMOTE": "remote:blog", "PB_BACKUP_KEEP": keep}
        env.pop("PB_BACKUP_KEY", None)
        command = ["bash", str(self.root / "scripts/backup-offsite.sh")]
        return subprocess.run(command, env=env, capture_output=True, text=True)

    def calls(self):
        path = self.root / "calls"
        return path.read_text().splitlines() if path.exists() else []

    def test_only_the_oldest_backups_are_pruned(self):
        result = self.backup("3")
        self.assertEqual(result.returncode, 0, result.stderr)
        purged = [call.split("/")[-1] for call in self.calls() if call.startswith("purge")]
        self.assertEqual(purged, ["incoming", "20260101T000000-1"])

    def test_an_unverified_upload_never_gets_a_dated_name(self):
        self.stub("bin/rclone", 'echo "$*" >> calls; [ "$1" != check ]')
        self.assertEqual(self.backup("3").returncode, 1)
        self.assertEqual([call.split()[0] for call in self.calls()], ["purge", "copy", "check"])
        self.assertNotIn("remote:blog/2026", " ".join(self.calls()))

    def test_invalid_retention_stops_before_any_remote_call(self):
        for keep in ("0", "-1", "014", "two", "99999999999999999999"):
            self.assertEqual(self.backup(keep).returncode, 1, keep)
        self.assertEqual(self.calls(), [])


if __name__ == "__main__":
    unittest.main()
