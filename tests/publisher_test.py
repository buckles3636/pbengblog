import json
import sys
import tempfile
import unittest
import uuid
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import publisher
import releases


class PublisherTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        root = patch.object(releases, "ROOT", self.root)
        root.start()
        self.addCleanup(root.stop)
        self.worker = publisher.Publisher.__new__(publisher.Publisher)
        self.worker.folder = self.root / ".local/publications"
        self.worker.folder.mkdir(parents=True)
        self.worker.update = Mock()
        self.worker.run = Mock(return_value=0)
        self.job = {"id": uuid.uuid4(), "state": "queued"}

    def prepare(self, publication_id):
        release = self.root / ".local/releases/test-release"
        release.mkdir(parents=True)
        manifest = {"id": "test-release", "publicationId": str(publication_id)}
        (release / "manifest.json").write_text(json.dumps(manifest))
        (self.root / ".local/prepared-release").write_text(".local/releases/test-release\n")
        return release

    def record(self, **values):
        _, path = self.worker.paths(self.job)
        path.write_text(json.dumps({"release": "test", **values}))

    def assert_state(self, state):
        self.assertEqual(self.worker.update.call_args.args[1], state)

    def test_build_failure_never_calls_deployer(self):
        self.worker.run.return_value = 1
        self.worker.execute(self.job)
        self.assertEqual(self.worker.run.call_count, 1)
        self.assert_state("failed")

    def test_fixed_commands_and_exact_job_release(self):
        release = self.prepare(self.job["id"])
        self.worker.reconcile = Mock()
        self.worker.execute(self.job)
        prepare, deploy = [call.args[0] for call in self.worker.run.call_args_list]
        job_id = str(self.job["id"])
        expected = ["bash", "scripts/prepare-release.sh", "--publication-id", job_id]
        self.assertEqual(prepare, expected)
        expected = ["python3", "scripts/deploy.py", str(release), "--production"]
        self.assertEqual(deploy[:4], expected)
        self.worker.reconcile.assert_called_once()

    def test_mismatched_release_never_deploys(self):
        self.prepare(uuid.uuid4())
        self.worker.execute(self.job)
        self.assertEqual(self.worker.run.call_count, 1)
        self.assert_state("failed")

    def test_interrupted_deployment_is_reconciled(self):
        self.prepare(self.job["id"])
        self.worker.run.side_effect = [0, RuntimeError("interrupted")]
        self.worker.execute(self.job)
        self.assert_state("needs_review")

    def test_missing_deployment_receipt_requires_review(self):
        self.worker.reconcile(self.job)
        self.assert_state("needs_review")

    def test_unusable_config_requires_review_and_never_deploys(self):
        config = self.root / ".local/deploy-config.json"
        job_id = str(self.job["id"])
        vercel = {"phase": "deploying", "id": "dpl_test"}
        directory = {**vercel, "provider": "local", "id": "local-test", "publicationId": job_id}
        for text in (None, "not json", "[]", '{"projectId": "prj", "tokenFile": "/unused"}'):
            if text is not None:
                config.write_text(text)
            for record in (vercel, directory):
                with patch.object(publisher.deploy_vercel.vercel, "request") as request:
                    self.assertEqual(publisher.recover(job_id, record), "needs_review")
                request.assert_not_called()

    def test_completed_vercel_receipt_recovers_success(self):
        self.record(phase="ready", id="dpl_test")
        self.worker.reconcile(self.job)
        self.assert_state("succeeded")

    def test_directory_receipt_recovers_from_disk(self):
        job_id = str(self.job["id"])
        self.record(provider="local", phase="deploying", id="local-test", publicationId=job_id)
        with patch.object(publisher.deploy_directory, "recover", return_value="succeeded") as call:
            self.worker.reconcile(self.job)
        call.assert_called_once()
        self.assert_state("succeeded")

    def test_directory_receipt_of_another_job_requires_review(self):
        self.record(provider="local", phase="ready", id="local-test", publicationId="wrong")
        with patch.object(publisher.deploy_directory, "recover") as call:
            self.worker.reconcile(self.job)
        call.assert_not_called()
        self.assert_state("needs_review")


if __name__ == "__main__":
    unittest.main()
