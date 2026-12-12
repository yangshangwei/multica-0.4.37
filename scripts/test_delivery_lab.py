"""Offline tests. No container, provider or database access."""
import contextlib
import importlib.util
import io
import json
import os
import tempfile
from types import SimpleNamespace
from pathlib import Path
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("delivery_lab", Path(__file__).with_name("delivery-lab.py"))
lab = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lab)


def event(case, provider="script"):
    row = {
        "case": case, "runner": provider,
        "level": "scripted_tools" if provider == "script" else "model_tools",
        "verified": True, "failure": "", "simulated_ci": True,
        "manual_interventions": 0, "refreshes": 0, "elapsed_ms": 7, "squad_version": 2,
        "turns": [{"Version": 1, "DurationMS": 2, "Passed": 0, "Failed": 0,
                   "Usage": None, "Skills": {}, "Prompt": "PRIVATE"}],
        "unexpected": "PRIVATE",
    }
    return "    feature_delivery_lab_integration_test.go:150: DELIVERY_LAB " + json.dumps(row)


class DeliveryLabTest(unittest.TestCase):
    def test_default_clears_ambient_settings(self):
        with patch.dict(os.environ, {"DATABASE_URL": "PRIVATE", "MULTICA_RUN_REAL_AGENT_SMOKE": "1",
                                     "MULTICA_FEATURE_DELIVERY_GATE_PROJECT": "PRIVATE",
                                     "FF_FEATURE_DELIVERY_REVIEW_PROJECT": "PRIVATE"}):
            args = lab.options([])
            self.assertEqual((args.provider, args.rounds), (None, 3))
            self.assertNotIn("PRIVATE", str(lab.environment(Path("/tmp/lab"))))
            self.assertNotIn("MULTICA_RUN_REAL_AGENT_SMOKE", lab.environment(Path("/tmp/lab")))

    def test_opt_in_required(self):
        with patch.dict(os.environ, {}, clear=True), contextlib.redirect_stderr(io.StringIO()):
            for args in (["--provider", "claude"], ["--case", "01"], ["--rounds", "4"],
                         ["--provider", "codex", "--case", "01"]):
                with self.assertRaises(SystemExit):
                    lab.options(args)
            os.environ["MULTICA_RUN_REAL_AGENT_SMOKE"] = "1"
            command = ["--provider", "claude", "--case", "01"]
            self.assertEqual(lab.options(command).rounds, 1)
            with self.assertRaises(SystemExit):
                lab.options(command + ["--rounds", "2"])

    def test_wrong_database_never_migrates_and_stops_own_container(self):
        calls = []
        cid = "a" * 64

        def fake(env, *args, **kwargs):
            calls.append(args)
            if args[:2] == ("docker", "run"):
                self.assertIn("--pull=never", args)
                self.assertIn("127.0.0.1::5432", args)
                self.assertIn("--tmpfs", args)
                self.assertNotIn(env["POSTGRES_PASSWORD"], args)
                Path(args[args.index("--cidfile") + 1]).write_text(cid)
            self.assertNotEqual(args[0], "go")
            result = "127.0.0.1:50001" if args[1] == "port" else "other_database"
            return SimpleNamespace(stdout=result, returncode=0)

        with tempfile.TemporaryDirectory() as tmp, patch.object(lab, "command", fake), patch.dict(
                os.environ, {"DOCKER_HOST": "unix:///fake"}, clear=True):
            with self.assertRaisesRegex(RuntimeError, "empty PostgreSQL"):
                lab.execute(lab.options([]), Path(tmp))
        self.assertEqual(calls[-1], ("docker", "stop", "--time=5", cid))

    def test_runner_selection_is_explicit_and_bounded(self):
        for provider in (None, "claude", "codex"):
            argv = ["--provider", provider, "--case", "04"] if provider else []
            name = "TestDeliveryLabReal" if provider else "TestDeliveryLabScript"
            with patch.dict(os.environ, {"MULTICA_RUN_REAL_AGENT_SMOKE": "1"}), patch.object(
                    lab, "command", return_value=SimpleNamespace(stdout="", returncode=1)) as fake:
                with self.assertRaises(RuntimeError):
                    lab.run_tests(lab.options(argv), {})
                fake.assert_called_once()
                env, *cmd = fake.call_args.args
                self.assertEqual(env.get(lab.OPT_IN), "1" if provider else None)
                self.assertIn("-count=1" if provider else "-count=3", cmd)
                self.assertIn(f"^{name}$", cmd)

    def test_evidence_counts_and_redaction(self):
        args = lab.options(["--rounds", "2"])
        logs = "\n".join(["PRIVATE", *(event(case) for case in lab.CASES), "--- PASS: TestDeliveryLabScript (8s)"])
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertTrue(lab.report(logs + "\n" + logs, args))
        rows = [json.loads(line) for line in out.getvalue().splitlines()]
        self.assertNotIn("PRIVATE", out.getvalue())
        self.assertEqual([row["round"] for row in rows], [1]*10 + [2]*10)

    def test_failures_are_not_successes(self):
        args = lab.options(["--rounds", "1"])
        logs = "\n".join([*(event(case) for case in lab.CASES), "--- PASS: TestDeliveryLabScript (8s)"])
        for bad in (logs + "\n--- SKIP: TestDeliveryLabScript/04 (0s)", logs + "\n--- FAIL: test",
                    logs.replace('"verified": true', '"verified": false', 1),
                    logs.replace('"elapsed_ms": 7', '"elapsed_ms": true', 1),
                    logs.replace('"case": "02"', '"case": "01"', 1), logs + "\n" + event("01"), ""):
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertFalse(lab.report(bad, args))

    def test_failed_model_attempt_is_recorded(self):
        with patch.dict(os.environ, {"MULTICA_RUN_REAL_AGENT_SMOKE": "1"}):
            args = lab.options(["--provider", "codex", "--case", "04"])
        raw = event("04", "codex").replace('"verified": true', '"verified": false').replace(
            '"failure": ""', '"failure": "delivery_provider_timeout"')
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertFalse(lab.report(raw, args))
        self.assertEqual(json.loads(out.getvalue())["failure"], "delivery_provider_timeout")


if __name__ == "__main__":
    unittest.main()
