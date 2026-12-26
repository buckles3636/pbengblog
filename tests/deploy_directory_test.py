import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import deploy_directory as target
import releases


class DirectoryDeploymentTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.site = self.root / "hosting"
        self.site.mkdir()
        self.config = {"siteRoot": str(self.site), "url": "https://example.com"}
        root = patch.object(releases, "ROOT", self.root)
        root.start()
        self.addCleanup(root.stop)
        self.release = self.make_release("first")

    def make_release(self, name):
        release = self.root / name
        (release / "site").mkdir(parents=True)
        (release / "site/index.html").write_text(name)
        manifest = {"id": name, "preview": False, "articles": 1, "publicationId": "job-" + name}
        (release / "manifest.json").write_text(json.dumps(manifest))
        checksums = releases.checksums(release / "site")
        (release / "site-checksums.json").write_text(json.dumps(checksums))
        return release

    def deploy(self, release=None, production=True, **options):
        return target.deploy(self.config, release or self.release, production, **options)

    def live_page(self):
        return (self.site / "current/index.html").read_text()

    def production_receipt(self):
        return json.loads((self.root / ".local/deployments/production.json").read_text())

    def test_staging_does_not_activate(self):
        record = self.deploy(production=False)
        self.assertFalse((self.site / "current").exists())
        self.assertFalse(record["committed"])

    def test_receipt_uses_the_configured_url_and_known_format(self):
        record = self.deploy()
        self.assertEqual(record["url"], "https://example.com")
        self.assertEqual((record["provider"], record["id"]), ("local", "local-first"))
        self.assertEqual(self.live_page(), "first")

    def test_relative_or_missing_site_root_is_refused(self):
        missing = self.root / "missing"
        for path in ("hosting", str(missing)):
            self.config["siteRoot"] = path
            with self.assertRaises(ValueError):
                self.deploy()
        self.assertFalse(missing.exists())

    def test_integrity_failure_preserves_current(self):
        self.deploy()
        other = self.make_release("other")
        (other / "site/index.html").write_text("tampered")
        with self.assertRaises(ValueError):
            self.deploy(other)
        self.assertEqual(self.live_page(), "first")

    def test_wrong_publication_cannot_activate(self):
        with self.assertRaises(ValueError):
            self.deploy(publication_id="different")
        self.assertFalse((self.site / "current").exists())

    def test_preview_cannot_activate(self):
        path = self.release / "manifest.json"
        path.write_text(json.dumps({**json.loads(path.read_text()), "preview": True}))
        with self.assertRaises(ValueError):
            self.deploy()

    def test_crash_after_switch_recovers_receipt(self):
        receipt = self.root / "job.json"
        with patch.object(target, "finish", side_effect=OSError("simulated interruption")):
            with self.assertRaises(OSError):
                self.deploy(record_file=receipt, publication_id="job-first")
        record = json.loads(receipt.read_text())
        self.assertEqual(record["phase"], "deploying")
        self.assertEqual(target.recover(self.config, record), "succeeded")
        self.assertTrue(self.production_receipt()["committed"])

    def test_crash_before_switch_never_claims_success(self):
        record = self.deploy(production=False)
        self.assertEqual(target.recover(self.config, record), "needs_review")

    def test_recovery_of_old_commit_does_not_roll_back(self):
        first = self.deploy()
        second = self.deploy(self.make_release("second"))
        self.assertEqual(target.recover(self.config, first), "succeeded")
        self.assertEqual(self.production_receipt()["id"], second["id"])
        with self.assertRaises(ValueError):
            self.deploy()

    def test_repeated_commit_is_idempotent(self):
        first = self.deploy()
        self.assertEqual(self.deploy(), first)

    def test_recovery_rejects_tampering_and_wrong_job(self):
        record = self.deploy()
        other_job = {**record, "publicationId": "other"}
        self.assertEqual(target.recover(self.config, other_job), "needs_review")
        (self.site / "current/index.html").write_text("tampered")
        self.assertEqual(target.recover(self.config, record), "needs_review")

    def test_recovery_without_a_directory_config_needs_review(self):
        self.assertEqual(target.recover({"provider": "vercel"}, self.deploy()), "needs_review")

    def test_symlink_cannot_escape_release(self):
        (self.release / "site/leak").symlink_to("/etc/passwd")
        with self.assertRaises(ValueError):
            self.deploy()


if __name__ == "__main__":
    unittest.main()
