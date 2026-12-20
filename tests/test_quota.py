"""Offline regression tests for the quota plugin; no Codex account required."""
import contextlib
import importlib.util
import io
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "quota", Path(__file__).resolve().parents[1] / "chatgpt.l.5m.py"
)
quota = importlib.util.module_from_spec(spec)
spec.loader.exec_module(quota)


def window(used, minutes):
    return {"usedPercent": used, "windowDurationMins": minutes,
            "resetsAt": 2000000000}


class QuotaTests(unittest.TestCase):
    def test_windows_and_credit_count(self):
        data = {"rateLimitsByLimitId": {"codex": {
            "primary": window(20, 300),
            "secondary": window(25, 10080),
        }}, "rateLimitResetCredits": {"availableCount": 1}}
        self.assertEqual(quota.parse(data), ((80, 2000000000), (75, 2000000000), 1))

    def test_missing_optional_fields(self):
        data = {"rateLimitsByLimitId": None,
                "rateLimits": {"primary": window(40, 10080), "secondary": None},
                "rateLimitResetCredits": None}
        self.assertEqual(quota.parse(data), ((None, None), (60, 2000000000), None))

    def test_invalid_quota_does_not_report_full_allowance(self):
        for data in ({}, {"rateLimits": {"primary": window(101, 300)}},
                     {"rateLimits": {"primary": window(20, 15)}}):
            with self.assertRaises(ValueError):
                quota.parse(data)

    def test_color_boundaries(self):
        expected = {100: "green", 50: "green", 49: "yellow", 25: "yellow",
                    24: "orange", 10: "orange", 9: "red", 0: "red"}
        for n, color in expected.items():
            self.assertEqual(quota.color_for(n), color)

    def test_countdown(self):
        self.assertEqual(quota.reset_time(None), "—")
        self.assertEqual(quota.reset_time(time.time() - 60), "0h 0m")

    def test_error_output(self):
        output = io.StringIO()
        with patch.object(quota, "query", side_effect=TimeoutError), contextlib.redirect_stdout(output):
            quota.main()
        self.assertIn("Quota unavailable", output.getvalue())
        self.assertIn("Refresh | refresh=true", output.getvalue())

    def test_single_window_output(self):
        output = io.StringIO()
        with patch.object(quota, "query", return_value={"rateLimits": {
            "primary": window(20, 300)}}), contextlib.redirect_stdout(output):
            quota.main()
        self.assertIn("5h</span> 80", output.getvalue())
        self.assertIn("7d</span> —", output.getvalue())

    def test_read_only_rpc(self):
        # A fake app server permits only the handshake and read-only method.
        fake_source = """#!/usr/bin/env python3
import json
import sys
assert sys.argv[1:] == ["app-server"]
for expected in ("initialize", "initialized", "account/rateLimits/read"):
    request = json.loads(sys.stdin.readline())
    assert request["method"] == expected
    if "id" in request:
        result = {} if expected == "initialize" else {"rateLimits": {
            "primary": {"usedPercent": 20, "windowDurationMins": 300},
            "secondary": {"usedPercent": 25, "windowDurationMins": 10080}}}
        print(json.dumps({"id": request["id"], "result": result}), flush=True)
"""
        with tempfile.TemporaryDirectory() as tmp:
            fake = Path(tmp) / "codex"
            fake.write_text(fake_source)
            fake.chmod(0o755)
            with patch.object(quota.shutil, "which", return_value=str(fake)):
                self.assertEqual(quota.parse(quota.query()), ((80, None), (75, None), None))


if __name__ == "__main__":
    unittest.main()
