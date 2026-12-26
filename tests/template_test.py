import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
IDENTITY = {
    "GIT_AUTHOR_NAME": "Test",
    "GIT_AUTHOR_EMAIL": "test@example.com",
    "GIT_COMMITTER_NAME": "Test",
    "GIT_COMMITTER_EMAIL": "test@example.com",
    "GIT_CONFIG_GLOBAL": "/dev/null",
}


class TemplateTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.template = self.root / "template"
        self.template.mkdir()
        self.env = {**os.environ, **IDENTITY, "PB_TEMPLATE_URL": str(self.template)}
        self.git(self.template, "init", "-qb", "main")
        (self.template / "scripts").mkdir()
        for name in ("template.sh", "pull-template.sh", "check-template.sh"):
            shutil.copy(SCRIPTS / name, self.template / "scripts")
        self.commit(
            self.template,
            {"lib.txt": "one\n", "README.md": "template\n", "site/config": "template\n"},
        )
        self.blog = self.root / "blog"
        self.git(self.root, "clone", "-q", str(self.template), str(self.blog))
        self.commit(
            self.blog,
            {
                "README.md": "blog\n",
                "site/config": "blog\n",
                "site/local-paths": "# comment\nprivate/\n",
                "private/own.txt": "own\n",
            },
        )

    def git(self, repo, *args):
        run = subprocess.run(
            ["git", "-C", str(repo), *args], env=self.env, capture_output=True, text=True
        )
        self.assertEqual(run.returncode, 0, run.stderr)
        return run.stdout.strip()

    def commit(self, repo, files):
        for name, content in files.items():
            path = repo / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(content)
        self.git(repo, "add", "-A")
        self.git(repo, "commit", "-qm", "change")

    def script(self, name, *args):
        command = ["bash", str(self.blog / "scripts" / name), *args]
        return subprocess.run(command, env=self.env, capture_output=True, text=True)

    def read(self, name):
        return (self.blog / name).read_text()

    def assert_pulled(self, result):
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.git(self.blog, "status", "--porcelain"), "")
        self.assertEqual(len(self.git(self.blog, "log", "-1", "--format=%P").split()), 2)
        self.assertEqual(self.read("site/config"), "blog\n")
        self.assertEqual(self.read("README.md"), "blog\n")
        self.assertEqual(self.read("private/own.txt"), "own\n")
        check = self.script("check-template.sh")
        self.assertEqual(check.returncode, 0, check.stderr)

    def test_pull_takes_shared_changes_and_keeps_own_paths(self):
        changes = {"lib.txt": "two\n", "site/config": "new\n", "site/extra": "x", "README.md": "new\n"}
        self.commit(self.template, changes)
        self.assert_pulled(self.script("pull-template.sh"))
        self.assertEqual(self.read("lib.txt"), "two\n")
        self.assertFalse((self.blog / "site/extra").exists())
        self.assertIn("Already up to date", self.script("pull-template.sh").stdout)

    def test_first_pull_after_a_history_rewrite(self):
        env = {**self.env, "GIT_AUTHOR_EMAIL": "new@example.com"}
        self.env = env
        self.git(self.template, "commit", "-q", "--amend", "--reset-author", "--no-edit")
        self.commit(self.template, {"lib.txt": "two\n", "site/config": "new\n"})
        self.assert_pulled(self.script("pull-template.sh"))
        self.assertEqual(self.read("lib.txt"), "two\n")
        self.commit(self.template, {"lib.txt": "three\n"})
        self.assert_pulled(self.script("pull-template.sh"))
        self.assertEqual(self.read("lib.txt"), "three\n")

    def test_conflict_stops_with_the_file_listed(self):
        self.commit(self.template, {"lib.txt": "two\n", "site/config": "new\n"})
        self.commit(self.blog, {"lib.txt": "mine\n"})
        head = self.git(self.blog, "rev-parse", "HEAD")
        result = self.script("pull-template.sh")
        self.assertEqual(result.returncode, 1)
        self.assertEqual(result.stderr.splitlines()[1:], ["lib.txt"])
        self.assertEqual(self.git(self.blog, "rev-parse", "HEAD"), head)
        self.assertEqual(self.read("site/config"), "blog\n")
        self.git(self.blog, "merge", "--abort")
        self.assertEqual(self.read("lib.txt"), "mine\n")

    def test_failed_merge_changes_nothing(self):
        self.commit(self.template, {"lib.txt": "two\n"})
        head = self.git(self.blog, "rev-parse", "HEAD")
        stub = self.root / "bin/git"
        stub.parent.mkdir()
        stub.write_text(
            f"""#!/bin/sh
if [ "$1" = merge-recursive ]; then echo broken > lib.txt; exit 128; fi
exec {shutil.which("git")} "$@"
"""
        )
        stub.chmod(0o755)
        real, self.env = self.env, {**self.env, "PATH": f"{stub.parent}:{self.env['PATH']}"}
        result = self.script("pull-template.sh")
        self.assertEqual(result.returncode, 1)
        self.assertIn("git exit 128", result.stderr)
        self.env = real
        self.assertEqual(self.git(self.blog, "rev-parse", "HEAD"), head)
        self.assertEqual(self.git(self.blog, "status", "--porcelain"), "")
        self.assertFalse((self.blog / ".git/MERGE_HEAD").exists())
        self.assertEqual(self.read("lib.txt"), "one\n")
        self.assert_pulled(self.script("pull-template.sh"))

    def test_adopt_takes_every_shared_file(self):
        self.commit(self.template, {"lib.txt": "two\n", "site/config": "new\n"})
        self.commit(self.blog, {"lib.txt": "mine\n", "old.txt": "moved into the template\n"})
        self.assert_pulled(self.script("pull-template.sh", "--adopt"))
        self.assertEqual(self.read("lib.txt"), "two\n")
        self.assertFalse((self.blog / "old.txt").exists())
        self.assertIn("Already up to date", self.script("pull-template.sh").stdout)

    def test_uncommitted_work_is_refused(self):
        (self.blog / "lib.txt").write_text("unsaved\n")
        self.assertEqual(self.script("pull-template.sh").returncode, 1)
        self.assertEqual(self.read("lib.txt"), "unsaved\n")

    def test_check_lists_shared_changes_only(self):
        self.assertEqual(self.script("check-template.sh").returncode, 0)
        self.commit(self.blog, {"lib.txt": "mine\n", "site/config": "again\n"})
        (self.blog / "stray.txt").write_text("x")
        result = self.script("check-template.sh")
        self.assertEqual(result.returncode, 1)
        self.assertEqual(result.stderr.splitlines()[1:], ["lib.txt", "stray.txt"])


if __name__ == "__main__":
    unittest.main()
