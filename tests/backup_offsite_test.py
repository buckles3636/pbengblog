import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts/backup-offsite.sh"
COMPLETE = ["20260101T000000-1", "20260102T000000-1", "20260104T000000-1", "20260105T000000-1"]
PARTIAL = "20260103T000000-1"


class OffsiteBackupTests(unittest.TestCase):
    """Runs the script in a scratch folder with stand-ins for backup.sh and rclone."""

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        (self.root / "scripts").mkdir()
        shutil.copy(SCRIPT, self.root / "scripts")
        self.stub("scripts/backup.sh", "echo /backups/20260105T000000-1")
        complete = " ".join(f"{name}/SHA256SUMS" for name in COMPLETE)
        folders = " ".join(f"{name}/" for name in [*COMPLETE, PARTIAL])
        self.stub(
            "bin/rclone",
            f"""echo "$*" >> calls
case "$*" in
  "lsf -R"*) printf '%s\\n' {complete} ;;
  lsf*) printf '%s\\n' {folders} ;;
esac""",
        )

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

    def purged(self):
        return [call.split("/")[-1] for call in self.calls() if call.startswith("purge")]

    def test_pruning_counts_complete_backups_only(self):
        result = self.backup("3")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.purged(), COMPLETE[:1])
        (self.root / "calls").unlink()
        self.backup("2")
        self.assertEqual(self.purged(), [*COMPLETE[:2], PARTIAL])

    def test_a_failed_listing_fails_the_run_without_pruning(self):
        rclone = (self.root / "bin/rclone").read_text().removeprefix("#!/bin/sh\n")
        for failing in ("lsf -R", "lsf --dirs-only"):
            self.stub("bin/rclone", f'case "$*" in "{failing}"*) exit 1 ;; esac\n{rclone}')
            self.assertEqual(self.backup("3").returncode, 1, failing)
        self.assertEqual(self.purged(), [])

    def test_an_unverified_upload_is_not_marked_complete(self):
        self.stub("bin/rclone", 'echo "$*" >> calls; [ "$1" != check ]')
        self.assertEqual(self.backup("3").returncode, 1)
        self.assertEqual([call.split()[0] for call in self.calls()], ["copy", "check"])
        self.assertNotIn("SHA256SUMS", " ".join(self.calls()))

    def test_invalid_retention_stops_before_any_remote_call(self):
        for keep in ("0", "-1", "014", "two", "99999999999999999999"):
            self.assertEqual(self.backup(keep).returncode, 1, keep)
        self.assertEqual(self.calls(), [])


if __name__ == "__main__":
    unittest.main()
