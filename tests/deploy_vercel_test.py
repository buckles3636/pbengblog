import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import deploy
import deploy_vercel as target
import releases

CONFIG = {
    "provider": "vercel",
    "projectId": "prj_test",
    "projectName": "blog",
    "tokenFile": "/unused",
}


class VercelDeploymentTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        root = patch.object(releases, "ROOT", self.root)
        root.start()
        self.addCleanup(root.stop)
        self.calls = []
        self.state = "READY"
        self.project = {"name": "blog", "targets": {"production": {"id": "dpl_old"}}}
        request = patch.object(target.vercel, "request", side_effect=self.respond)
        request.start()
        self.addCleanup(request.stop)
        self.release = self.root / "release"
        (self.release / "site").mkdir(parents=True)
        (self.release / "site/index.html").write_text("page")
        manifest = {"id": "r1", "preview": False, "articles": 1, "publicationId": "job"}
        (self.release / "manifest.json").write_text(json.dumps(manifest))
        checksums = releases.checksums(self.release / "site")
        (self.release / "site-checksums.json").write_text(json.dumps(checksums))

    def respond(self, config, path, body=None, headers=None, timeout=90):
        self.calls.append((path, body))
        if path.startswith("/v9/projects/"):
            return self.project
        if path == "/v2/files":
            return {}
        remote = {"id": "dpl_new", "url": "blog.example.com", "projectId": "prj_test"}
        return {**remote, "readyState": "QUEUED" if body else self.state}

    def submissions(self):
        return [body for path, body in self.calls if path == "/v13/deployments"]

    def test_config_without_a_known_provider_never_deploys(self):
        path = self.root / ".local/deploy-config.json"
        path.parent.mkdir()
        without = {key: value for key, value in CONFIG.items() if key != "provider"}
        for config in (without, {**CONFIG, "provider": "ftp"}, []):
            path.write_text(json.dumps(config))
            with patch.object(sys, "argv", ["deploy.py", str(self.release), "--production"]):
                with self.assertRaises(SystemExit) as stopped:
                    deploy.main()
            message = f'Not deployed. {path}: set "provider" to "vercel" or "directory"'
            self.assertEqual(str(stopped.exception), message)
        self.assertEqual(self.calls, [])

    def test_production_deployment_records_every_step(self):
        record_file = self.root / "job.json"
        record = target.deploy(CONFIG, self.release, True, record_file, "job")
        self.assertEqual(record["previousProduction"], "dpl_old")
        self.assertEqual(self.submissions()[0]["target"], "production")
        saved = json.loads(record_file.read_text())
        self.assertEqual(saved, {"phase": "ready", "id": "dpl_new", "release": "r1"})
        live = json.loads((self.root / ".local/deployments/production.json").read_text())
        self.assertEqual((live["id"], live["readyState"]), ("dpl_new", "READY"))

    def test_wrong_project_or_tampered_release_is_never_submitted(self):
        self.project["name"] = "other"
        with self.assertRaises(SystemExit):
            target.deploy(CONFIG, self.release, True)
        (self.release / "site/index.html").write_text("tampered")
        with self.assertRaises(ValueError):
            target.deploy(CONFIG, self.release, True)
        self.assertEqual(self.submissions(), [])

    def test_failed_deployment_is_recorded(self):
        self.state = "ERROR"
        record_file = self.root / "job.json"
        with self.assertRaises(SystemExit):
            target.deploy(CONFIG, self.release, True, record_file)
        self.assertEqual(json.loads(record_file.read_text())["phase"], "failed")

    def test_uncertain_submission_is_never_blindly_retried(self):
        cases = [
            ({}, "needs_review"),
            ({"phase": "submitting"}, "needs_review"),
            ({"phase": "uploading"}, "failed"),
            ({"phase": "deploying", "id": "dpl_new"}, "reconcile"),
            ({"phase": "ready", "id": "dpl_new"}, "succeeded"),
        ]
        for record, expected in cases:
            self.assertEqual(target.outcome(record), expected)

    def test_recovery_asks_vercel_without_submitting(self):
        record = {"phase": "deploying", "id": "dpl_new"}
        for state, expected in [
            ("READY", "succeeded"),
            ("CANCELED", "failed"),
            ("BUILDING", "needs_review"),
        ]:
            self.state = state
            self.assertEqual(target.recover(CONFIG, record), expected)
        other = {**CONFIG, "projectId": "prj_other"}
        self.assertEqual(target.recover(other, record), "needs_review")
        self.assertEqual(self.submissions(), [])

    def test_recovery_after_a_provider_change_makes_no_request(self):
        record = {"phase": "deploying", "id": "dpl_new"}
        self.assertEqual(target.recover({"provider": "directory"}, record), "needs_review")
        self.assertEqual(self.calls, [])


if __name__ == "__main__":
    unittest.main()
