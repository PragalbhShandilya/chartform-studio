# Run a local preview server against a controlled bridge to check streaming, request handling and process cleanup.
import http.client
import json
import os
import socket
import sys
import tempfile
import threading
import time
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

from scripts import serve


STUB_BRIDGE = """\
import json
import os
import sys
import time
from pathlib import Path

payload = json.load(sys.stdin)

def send(event, data, **extra):
    print(json.dumps(dict(event=event, data=data, **extra), ensure_ascii=False), flush=True)

mode = payload.get("mode")
if mode in ("wait", "heartbeat"):
    Path(payload["pidfile"]).write_text(str(os.getpid()))
    if mode == "wait":
        time.sleep(30)
    else:
        time.sleep(0.15)
if payload.get("stream"):
    send("progress", {"stage": "reading"})
if mode == "error":
    secret = os.environ["OPENAI_API_KEY"]
    print(secret, file=sys.stderr, flush=True)
    send("error", {"error": "Bad credential " + secret}, status=503)
else:
    send("done", {"message": "Chart café"})
"""


class PreviewServerTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.pidfile = self.root / "child.pid"
        self.secret = 'test-key-é-"'
        (self.root / "index.html").write_bytes("Chart café".encode("utf-8"))
        (self.root / ".env.local").write_text("OPENAI_API_KEY=" + self.secret, encoding="utf-8")
        stub = self.root / "stub.py"
        stub.write_text(STUB_BRIDGE, encoding="utf-8")
        self.server = serve.PreviewServer(
            0, self.root, (sys.executable, str(stub)), {"OPENAI_API_KEY": self.secret}
        )
        self.addCleanup(self.server.server_close)
        thread = threading.Thread(
            target=self.server.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True
        )
        thread.start()
        self.addCleanup(thread.join)
        self.addCleanup(self.server.shutdown)
        self.port = self.server.server_port

    def request(self, method, path, body=None, headers=None):
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=3)
        try:
            connection.request(method, path, body, headers or {})
            response = connection.getresponse()
            return response.status, dict(response.getheaders()), response.read()
        finally:
            connection.close()

    def chart(self, **payload):
        return self.request("POST", "/api/chart", json.dumps(payload))

    def running_child(self):
        deadline = time.monotonic() + 2
        while time.monotonic() < deadline:
            if self.pidfile.is_file():
                pid = self.pidfile.read_text()
                if pid:
                    return int(pid)
            time.sleep(0.01)
        self.fail("The bridge never started")

    def assert_child_reaped(self, pid):
        deadline = time.monotonic() + 2
        while time.monotonic() < deadline:
            try:
                os.kill(pid, 0)
            except ProcessLookupError:
                return
            time.sleep(0.01)
        self.fail("The bridge subprocess was not reaped")

    # Check served files and allowed preview settings.
    def test_static_utf8_head_and_allowlist(self):
        status, headers, body = self.request("GET", "/?v=2")
        self.assertEqual((status, body), (200, "Chart café".encode("utf-8")))
        self.assertEqual(headers["Content-Type"], "text/html; charset=utf-8")
        self.assertEqual(headers["Cache-Control"], "no-store")
        status, headers, body = self.request("HEAD", "/index.html")
        self.assertEqual((status, body), (200, b""))
        self.assertEqual(headers["Content-Length"], str(len("Chart café".encode("utf-8"))))
        # Explicitly allow the shipped native-revision modules, not a prefix or directory.
        names = ("pptx-meeting-batch.js", "pptx-native-batch.js", "pptx-native-source.js",
                 "pptx-native-workbook.js", "pptx-generated-percent-inspect.js", "pptx-native-recipe.js",
                 "pptx-native-xlsx-batch.js", "pptx-native-frame-xlsx-batch.js", "pptx-native-large-xlsx-batch.js", "pptx-native-large-report-recipe.js", "pptx-native-xlsx-batch-ui.js", "pptx-native-two-workbook-report.js", "pptx-native-two-workbook-ui.js", "pptx-native-circular-xlsx.js", "pptx-native-donut-xlsx.js", "pptx-native-pie-xlsx.js", "pptx-native-two-series-xlsx.js", "pptx-native-two-series-recipe.js", "pptx-native-category-rollover.js", "pptx-native-dual-axis-xlsx.js", "pptx-native-dual-axis-ui.js", "pptx-native-ai-evidence.js", "pptx-native-ai-ui.js", "local-review-conflicts.js", "sort-oracle.js", "explicit-sort.js", "filter-oracle.js", "explicit-filter.js", "aggregate-arithmetic.js", "comparison-annotation.js", "comparison-annotation-ui.js", "chart-advisor.js", "chart-advisor-ui.js", "variance-bridge.js", "variance-bridge-ui.js", "variance-waterfall.js", "variance-waterfall-ui.js", "wide-report.js", "wide-report-ui.js", "wide-report-refresh.js", "wide-report-refresh-ui.js", "snapshot-coverage.js", "snapshot-coverage-ui.js", "pptx-native-calculated-source.js", "pptx-native-calculated-callout.js", "pptx-native-calculated-source-ui.js", "pptx-native-two-calculated.js", "pptx-native-two-calculated-ui.js", "xlsx-quantity-price-review-ui.js", "xlsx-quantity-price-chart.js", "xlsx-quantity-price-chart-ui.js", "xlsx-same-unit-ratio-review-ui.js", "xlsx-same-unit-ratio-chart.js", "xlsx-same-unit-ratio-chart-ui.js", "executive-summary.js", "executive-summary-portable.js", "executive-summary-native.js", "executive-summary-ui.js", "aggregate-current.js", "explicit-aggregate.js", "ratio-oracle.js", "ratio-provenance.js", "ratio-intent.js", "ratio-review-ui.js", "unit-scale-oracle.js", "unit-scale-provenance.js", "unit-scale-intent.js", "unit-scale-review-ui.js", "report-diagnostic.js", "pptx-report-recipe-compatibility.js", "two-series-diagnostic.js", "pptx-two-recipe-compatibility.js", "recipe-diagnostic.js", "source-recipe-recovery.js", "recipe-diagnostic-binding.js", "pptx-recipe-compatibility.js", "pptx-workbook-notes-review.js", "paired-review-scale.js", "claim-audit.js", "claim-review-binding.js", "pptx-native-source-chart-body.js", "pptx-native-combined-recipe.js", "two-source-reconcile.js", "two-source-intake.js", "repeated-facts.js", "repeated-facts-ui.js", "pptx-native-source-chart-body-ui.js")
        for name in names:
            with self.subTest(asset=name):
                data = ("// fixture " + name).encode()
                (self.root / name).write_bytes(data)
                status, headers, body = self.request("GET", "/" + name + "?v=1")
                self.assertEqual((status, body), (200, data))
                self.assertEqual(headers["Content-Type"], "text/javascript; charset=utf-8")
        (self.root / "pptx-native-secret.js").write_text(self.secret)
        (self.root / "app.js").symlink_to(".env.local")
        for path in ("/.env.local", "/../.env.local", "/%2e%2e/.env.local", "/stub.py", "/two-source-review-ui.js", "/app.js", "/pptx-native-secret.js", "/pptx-native-recipe.js/../.env.local"):
            with self.subTest(path=path):
                status, _, body = self.request("GET", path)
                self.assertEqual(status, 404)
                self.assertNotIn(self.secret.encode(), body)

    def test_dotenv_accepts_only_preview_settings(self):
        (self.root / ".env.local").write_text(
            "export OPENAI_API_KEY='test#key' # comment\n"
            "OPENAI_MODEL = local-model # comment\n"
            "PORT=9876\n"
            "NODE_OPTIONS=ignored\n",
            encoding="utf-8",
        )
        self.assertEqual(
            serve.load_environment(self.root, {"OPENAI_MODEL": "override"}),
            {"OPENAI_API_KEY": "test#key", "OPENAI_MODEL": "override", "PORT": "9876"},
        )

    def test_status_and_json(self):
        status, _, body = self.request("GET", "/api/status")
        self.assertEqual((status, json.loads(body)), (200, {"ready": True}))
        status, _, body = self.chart(prompt="chart")
        self.assertEqual((status, json.loads(body)), (200, {"message": "Chart café"}))

    # Verify streamed responses and reject malformed or disallowed requests.
    def test_sse_protocol(self):
        status, headers, body = self.chart(prompt="chart", stream=True)
        self.assertEqual(status, 200)
        self.assertEqual(headers["Content-Type"], "text/event-stream; charset=utf-8")
        self.assertEqual(headers["X-Accel-Buffering"], "no")
        self.assertEqual(
            body,
            b'event: progress\ndata: {"stage":"reading"}\n\n'
            b'event: done\ndata: {"message":"Chart caf\\u00e9"}\n\n',
        )

    def test_error_status_and_secret_redaction(self):
        status, _, body = self.chart(mode="error")
        self.assertEqual((status, json.loads(body)), (503, {"error": "Bad credential [redacted]"}))
        status, _, body = self.chart(mode="error", stream=True)
        self.assertEqual(status, 200)
        self.assertTrue(body.endswith(b'event: error\ndata: {"error":"Bad credential [redacted]"}\n\n'))

    def test_origin(self):
        for domain, port in (("bad.example", self.port), ("localhost", self.port + 1)):
            host = f"{domain}:{port}"
            status, _, _ = self.request(
                "POST", "/api/chart", "{}", {"Origin": f"http://{host}", "Host": host}
            )
            self.assertEqual(status, 403)
        for domain in ("localhost", "127.0.0.1"):
            host = f"{domain}:{self.port}"
            status, _, _ = self.request(
                "POST", "/api/chart", "{}", {"Origin": f"http://{host}", "Host": host}
            )
            self.assertEqual(status, 200)

    def test_byte_limit_and_malformed_json(self):
        body = ('"' + "é" * (serve.MAX_BODY // 2) + '"').encode("utf-8")
        status, _, _ = self.request("POST", "/api/chart", body)
        self.assertEqual(status, 413)
        status, _, _ = self.request("POST", "/api/chart", "{")
        self.assertEqual(status, 400)

    def test_rate_limit_and_expiry(self):
        for _ in range(serve.RATE_LIMIT):
            status, _, _ = self.request("POST", "/api/chart", "{")
            self.assertEqual(status, 400)
        self.assertEqual(self.chart(prompt="chart")[0], 429)
        with patch.object(serve, "RATE_WINDOW", -1):
            self.assertEqual(self.chart(prompt="chart")[0], 200)

    # Exercise slow and disconnected clients so bridge processes do not accumulate.
    def test_sse_heartbeat(self):
        with patch.object(serve, "HEARTBEAT_INTERVAL", 0.03):
            status, _, body = self.chart(mode="heartbeat", pidfile=str(self.pidfile), stream=True)
        self.assertEqual(status, 200)
        self.assertIn(b": keep-alive\n\n", body)
        self.assertIn(b"event: done\n", body)

    def test_timeout_reaps_bridge(self):
        with patch.object(serve, "AI_TIMEOUT", 0.4):
            status, _, body = self.chart(mode="wait", pidfile=str(self.pidfile))
        self.assertEqual((status, json.loads(body)), (504, {"error": "AI timed out. Try again."}))
        self.assert_child_reaped(self.running_child())

    def test_disconnect_reaps_bridge(self):
        for streaming in (False, True):
            with self.subTest(streaming=streaming):
                self.pidfile.unlink(missing_ok=True)
                body = json.dumps(
                    {"mode": "wait", "pidfile": str(self.pidfile), "stream": streaming}
                ).encode()
                with socket.create_connection(("127.0.0.1", self.port), timeout=2) as connection:
                    connection.sendall(
                        b"POST /api/chart HTTP/1.1\r\n"
                        b"Host: localhost\r\n"
                        + f"Content-Length: {len(body)}\r\n\r\n".encode()
                        + body
                    )
                    pid = self.running_child()
                self.assert_child_reaped(pid)

    def test_caps_active_bridges(self):
        connections = []
        try:
            for index in range(serve.MAX_AI_PROCESSES):
                self.pidfile = self.root / f"child-{index}.pid"
                body = json.dumps({"mode": "wait", "pidfile": str(self.pidfile)})
                connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=2)
                connection.request("POST", "/api/chart", body)
                connections.append((connection, self.running_child()))
            status, _, body = self.chart(prompt="chart")
            self.assertEqual(status, 429)
            self.assertIn(b"AI is busy.", body)
        finally:
            for connection, _ in connections:
                connection.close()
            for _, pid in connections:
                self.assert_child_reaped(pid)


    def test_server_close_reaps_active_bridge(self):
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=2)
        with closing(connection):
            body = json.dumps({"mode": "wait", "pidfile": str(self.pidfile)})
            connection.request("POST", "/api/chart", body)
            pid = self.running_child()
            self.server.shutdown()
            self.server.server_close()
            self.assert_child_reaped(pid)


if __name__ == "__main__":
    unittest.main()
