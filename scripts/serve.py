"""Serve Chartform's local editor and bridge its AI requests to Node."""

import json
import os
import re
import selectors
import socket
import subprocess
import threading
import time
from collections import deque
from contextlib import closing, contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from pdf_vendor import pdf_vendor_assets


ROOT = Path(__file__).resolve().parents[1]
BRIDGE = ROOT / "scripts" / "ai_bridge.mjs"
MAX_BODY = 200_000
MAX_BRIDGE_LINE = 4 * 1024 * 1024
AI_TIMEOUT = 500
HEARTBEAT_INTERVAL = 15
RATE_LIMIT = 20
RATE_WINDOW = 3600
MAX_AI_PROCESSES = 4

ASSETS = {
    "/": ("index.html", "text/html"),
    "/index.html": ("index.html", "text/html"),
    "/presenter-audience.html": ("presenter-audience.html", "text/html"),
    "/presenter-remote.html": ("presenter-remote.html", "text/html"),
    "/presenter-remote.css": ("presenter-remote.css", "text/css"),
    "/presenter-audience.css": ("presenter-audience.css", "text/css"),
    "/styles.css": ("styles.css", "text/css"),
    "/home.css": ("home.css", "text/css"),
    "/gallery.css": ("gallery.css", "text/css"),
    "/source-refresh-ui.css": ("source-refresh-ui.css", "text/css"),
    "/formula-units-ui.css": ("formula-units-ui.css", "text/css"),
    **{
        "/" + name: (name, "text/javascript")
        for name in (
            "app.js",
            "category-layout.js",
            "source-refresh.js",
            "screenshot-digitizer.js",
            "screenshot-transcription.js",
            "screenshot-two-series-digitizer.js",
            "worldbank-source.js",
            "worldbank-observed-scope.js",
            "worldbank-source-profile-kernel.js",
            "worldbank-selectable-profiles.js",
            "worldbank-renewing-session.js",
            "worldbank-review-ui.js",
            "source-refresh-ui.js",
            "formula-units-ui.js",
            "datasets-worker.js",
            "studio-library.js",
            "studio-brand-mapping.js",
            "studio-arrange.js",
            "deck-review.js",
            "pptx-import.js",
            "pptx-deck-import.js",
            "pdf-deck-import.js",
            "pdfjs-deck-import.mjs",
            "deck-preflight.js",
            "deck-preflight-ui.js",
            "repeated-facts.js",
            "repeated-facts-ui.js",
            "ai-context-preview.js",
            "pptx-revise.js",
            "pptx-dashboard-import.js",
            "pptx-dashboard-import-ui.js",
            "pptx-meeting-local.js",
            "pptx-meeting-batch.js",
            "pptx-native-batch.js",
            "pptx-native-source.js",
            "pptx-native-workbook.js",
            "pptx-generated-percent-inspect.js",
            "pptx-generated-percent-refresh.js",
            "pptx-generated-percent-refresh-ui.js",
            "pptx-native-recipe.js",
            "pptx-native-circular-xlsx.js",
            "pptx-native-donut-xlsx.js",
            "pptx-native-pie-xlsx.js",
            "pptx-native-two-series-xlsx.js",
            "pptx-native-two-series-recipe.js",
            "pptx-native-category-rollover.js",
            "pptx-native-mixed.js",
            "pptx-native-mixed-ui.js",            "pptx-meeting-refresh-plan.js",            "pptx-meeting-refresh-ui.js", "pptx-native-meeting-refresh-copy.js", "meeting-action-ledger.js",
            "pptx-native-meeting-refresh-copy-ui.js",
            "local-review-conflicts.js",
            "sort-oracle.js",
            "explicit-sort.js",
            "filter-oracle.js",
            "explicit-filter.js",
            "aggregate-arithmetic.js",
            "comparison-annotation.js",
            "comparison-annotation-ui.js",
            "chart-advisor.js",
            "chart-advisor-ui.js",
            "presenter-chart-command.js",
            "presenter-table.js",
            "presenter-linked-type-only.js",
            "presenter-audience-core.js",
            "presenter-audience-render.js",
            "presenter-audience-ui.js",
            "presenter-audience-window.js",
            "presenter-command-router.js",
            "presenter-local-speech.js",
            "presenter-remote-phone.js",
            "presenter-remote-host.js",
            "presenter-smart-pointer.js",
            "presenter-metric-swap.js",
            "presenter-mapped-metric.js",
            "presenter-metric-swap-ui.js",
            "presenter-answer.js",
            "presenter-comparison.js",
            "presenter-metric-comparison.js",
            "presenter-period-comparison.js",
            "presenter-literal-series.js",
            "presenter-grouped-breakdown.js",
            "presenter-extrema.js",
            "presenter-breakdown.js",
            "presenter-followup.js",
            "presenter-followup-transaction.js",
            "presenter-followup-table-format.js",
            "presenter-followup-table.js",
            "presenter-followup-output-transaction.js",
            "presenter-followup-ui.js",
            "presenter-answer-ui.js",
            "presenter-linked-metric-only.js",
            "presenter-linked-metric-sum.js",
            "presenter-linked-metric-all-period.js",
            "presenter-linked-metric-selected-sheet-sum.js",
            "presenter-linked-metric-selected-sheet-all-period.js",
            "presenter-linked-metric-ui.js",
            "presenter-source-registry.js",
            "presenter-cross-workbook-comparison.js",
            "presenter-cross-workbook-categories.js",
            "presenter-cross-workbook-ui.js",
            "presenter-source-preflight.js",
            "presenter-prepared-schema.js",
            "presenter-permetric-schema.js",
            "presenter-source-preflight-ui.js",
            "conversation-local-speech-ui.js",
            "voice-session.js",
            "voice-conversation.js",
            "variance-bridge.js",
            "variance-bridge-ui.js",
            "variance-waterfall.js",
            "variance-waterfall-ui.js",
            "metric-dependencies.js",
            "metric-dependencies-worker.js",
            "linked-metric-review-ui.js",
            "xlsx-excel-formula-profile.js",
            "xlsx-formula-review.js",
            "xlsx-quantity-price-review-ui.js",
            "xlsx-quantity-price-chart.js",
            "xlsx-quantity-price-chart-ui.js",
            "xlsx-quantity-price-refresh.js",
            "xlsx-quantity-price-refresh-ui.js",
            "xlsx-same-unit-ratio-refresh.js",
            "xlsx-same-unit-ratio-refresh-ui.js",
            "xlsx-same-unit-ratio-review-ui.js",
            "xlsx-same-unit-ratio-chart.js",
            "xlsx-same-unit-ratio-chart-ui.js",
            "xlsx-calculated-chart.js",
            "pptx-native-calculated-source.js",            "pptx-native-quantity-price-source.js",
            "pptx-native-calculated-callout.js",
            "pptx-native-calculated-source-ui.js",            "pptx-native-quantity-price-source-ui.js",
            "pptx-native-raw-ratio-source.js",
            "pptx-native-raw-ratio-source-ui.js",
            "pptx-native-two-calculated.js",
            "pptx-native-two-calculated-callout.js",
            "pptx-native-two-calculated-ui.js",
            "xlsx-calculated-refresh.js",
            "xlsx-calculated-refresh-ui.js",
            "xlsx-formula-review-ui.js",
            "aggregate-current.js",
            "explicit-aggregate.js",
            "weighted-review.js",
            "ratio-oracle.js",
            "ratio-provenance.js",
            "ratio-intent.js",
            "ratio-review-ui.js",
            "unit-scale-oracle.js",
            "unit-scale-provenance.js",
            "unit-scale-intent.js",
            "unit-scale-review-ui.js",
            "report-diagnostic.js",
            "pptx-report-recipe-compatibility.js",
            "two-series-diagnostic.js",
            "pptx-two-recipe-compatibility.js",
            "recipe-diagnostic.js",
            "source-recipe-recovery.js",
            "recipe-diagnostic-binding.js",
            "pptx-recipe-compatibility.js",
            "pptx-workbook-notes-review.js",
            "pptx-workbook-notes-multi-review.js",
            "pptx-native-two-chart-meeting-copy.js",
            "pptx-workbook-notes-multi-ui.js",
            "pptx-native-table-source.js",
            "pptx-native-table-ui.js",
            "pptx-native-chart-table-ui.js",
            "paired-review-scale.js",
            "claim-audit.js",
            "claim-review-binding.js",
            "pptx-native-source-chart-body.js",
            "pptx-native-combined-recipe.js",
            "two-source-reconcile.js",
            "two-source-intake.js",
            "long-data-pivot.js",
            "long-data-pivot-refresh.js",
            "long-data-pivot-refresh-ui.js",
            "long-data-pivot-batch.js",
            "long-data-pivot-batch-ui.js",
            "long-data-pivot-ui.js",
            "wide-report.js",
            "wide-report-ui.js",
            "excel-mini-report.js",
            "excel-mini-report-ui.js", "excel-mini-report-refresh.js", "excel-mini-report-refresh-ui.js", "presenter-mini-report-ask.js", "presenter-mini-report-ask-ui.js", "presenter-mini-report-view.js", "presenter-mini-report-view-ui.js",
            "wide-report-refresh.js",
            "wide-report-refresh-ui.js",
            "snapshot-coverage.js",
            "snapshot-coverage-ui.js",
            "snapshot-coverage-calculated.js",
            "snapshot-coverage-calculated-ui.js",
            "snapshot-coverage-mixed.js",
            "snapshot-coverage-mixed-ui.js",
            "studio-chart-table-reconcile.js",
            "studio-chart-table-refresh-plan.js",
            "studio-chart-table-xlsx-reconcile.js",
            "studio-chart-table-xlsx-refresh-plan.js",
            "studio-chart-table-reconcile-ui.js",
            "executive-summary.js",
            "executive-summary-portable.js",
            "executive-summary-native.js",
            "executive-summary-ui.js",
            "executive-summary-calculated.js",
            "executive-summary-calculated-ui.js",
            "pptx-native-source-chart-body-ui.js",
            "pptx-native-dual-axis-xlsx.js",
            "pptx-native-dual-axis-ui.js",
            "pptx-native-ai-evidence.js",
            "pptx-native-ai-ui.js",
            "pptx-revise-ui.js",
            "pptx-native-xlsx-batch.js",
            "pptx-native-frame-xlsx-batch.js",
            "pptx-native-large-xlsx-batch.js",
            "pptx-native-large-report-recipe.js",
            "pptx-native-xlsx-batch-ui.js", "pptx-native-two-workbook-report.js", "pptx-native-two-workbook-meeting-copy.js", "pptx-native-two-workbook-meeting-copy-ui.js", "pptx-native-report-variants.js", "pptx-native-report-variants-ui.js", "pptx-native-workbook-meeting-title.js", "pptx-native-two-workbook-ui.js", "pptx-native-version-comparison.js", "pptx-native-version-comparison-ui.js", "pptx-native-three-chart-two-workbook-report.js", "pptx-native-three-two-workbook-recipe.js", "pptx-native-three-chart-two-workbook-ui.js", "pptx-native-workbook-meeting-title-ui.js",
            "deck-export.js",
            "infographics.js",
            "metric-formulas.js",
            "motion-build.js",
            "statistics.js",
            "studio-recovery.js",
            "vendor/jspdf.umd.min.js",
            "vendor/pptxgen.bundle.js",
            "vendor/xlsx.full.min.js",
        )
    },
    **{
        "/" + name: (name, "text/plain")
        for name in (
            "vendor/LICENSE.jspdf.txt",
            "vendor/LICENSE.pptxgenjs.txt",
            "vendor/LICENSE.sheetjs.txt",
            "vendor/NOTICE.txt",
        )
    },
}
ASSETS.update({"/" + name: (name, mime) for name, (mime, _, _) in pdf_vendor_assets(ROOT).items()})


def load_environment(root, environ=None):
    """Read the three preview settings, giving the existing environment priority."""
    environment = dict(os.environ if environ is None else environ)
    settings = {"OPENAI_API_KEY", "OPENAI_MODEL", "PORT"}
    parsed = {}
    env_path = root / ".env.local"
    if env_path.is_file():
        for line in env_path.read_text(encoding="utf-8-sig").splitlines():
            match = re.fullmatch(r"\s*(?:export\s+)?(\w+)\s*=\s*(.*)", line)
            if not match or match[1] not in settings:
                continue
            value = match[2].strip()
            if value and value[0] in ("'", '"', "`"):
                end = value.find(value[0], 1)
                if end < 0:
                    continue
                value = value[1:end]
            else:
                value = value.partition("#")[0].rstrip()
            parsed[match[1]] = value
    return {**parsed, **environment}


# Share request limits and track AI subprocesses across preview handler threads.
class PreviewServer(ThreadingHTTPServer):
    def __init__(self, port, root=ROOT, bridge=None, environment=None):
        self.root = root.resolve()
        self.bridge = bridge if bridge is not None else ("node", str(BRIDGE))
        self.environment = load_environment(root) if environment is None else environment
        self.requests_lock = threading.Lock()
        # All accepted connections are from IPv4 loopback and share this budget.
        self.requests = deque()
        self.ai_slots = threading.BoundedSemaphore(MAX_AI_PROCESSES)
        self.children_lock = threading.Lock()
        self.children = set()
        self.closing = False
        super().__init__(("127.0.0.1", port), PreviewHandler)

    @contextmanager
    def ai_process(self):
        with self.children_lock:
            if self.closing:
                raise BridgeError
            process = subprocess.Popen(
                self.bridge,
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL,
                env=self.environment,
            )
            self.children.add(process)
        try:
            yield process
        finally:
            try:
                process.kill()
                process.wait()
            finally:
                process.stdin.close()
                process.stdout.close()
                with self.children_lock:
                    self.children.discard(process)

    def server_close(self):
        with self.children_lock:
            self.closing = True
            children = tuple(self.children)
        super().server_close()
        # Handlers are daemon threads, so close must reap their active children.
        for process in children:
            process.kill()
        for process in children:
            process.wait()

    def take_request(self):
        with self.requests_lock:
            now = time.monotonic()
            while self.requests and now - self.requests[0] >= RATE_WINDOW:
                self.requests.popleft()
            if len(self.requests) >= RATE_LIMIT:
                return False
            self.requests.append(now)
            return True


class ClientDisconnected(Exception):
    pass


class BridgeError(Exception):
    pass


class BridgeTimeout(Exception):
    pass


def redact_key(value, key):
    if isinstance(value, str):
        return value.replace(key, "[redacted]")
    if isinstance(value, dict):
        return {redact_key(name, key): redact_key(item, key) for name, item in value.items()}
    if isinstance(value, list):
        return [redact_key(item, key) for item in value]
    return value


# Monitor the child and browser connection together so abandoned requests can stop.
def bridge_events(process, connection, payload, heartbeat):
    """Watch the bridge pipes and the HTTP connection without a polling thread."""
    deadline = time.monotonic() + AI_TIMEOUT
    next_heartbeat = time.monotonic() + HEARTBEAT_INTERVAL
    pending = memoryview(payload)
    output = bytearray()
    with selectors.DefaultSelector() as monitor:
        os.set_blocking(process.stdin.fileno(), False)
        os.set_blocking(process.stdout.fileno(), False)
        monitor.register(connection, selectors.EVENT_READ, "client")
        monitor.register(process.stdout, selectors.EVENT_READ, "output")
        monitor.register(process.stdin, selectors.EVENT_WRITE, "input")
        while True:
            now = time.monotonic()
            if now >= deadline:
                raise BridgeTimeout
            if heartbeat and now >= next_heartbeat:
                yield None
                next_heartbeat = now + HEARTBEAT_INTERVAL
            wake_at = min(deadline, next_heartbeat) if heartbeat else deadline
            for ready, _ in monitor.select(max(0, wake_at - time.monotonic())):
                if ready.data == "client":
                    if not connection.recv(1, socket.MSG_PEEK):
                        raise ClientDisconnected
                    # Ignore pipelined input while handling this one-shot request.
                    monitor.unregister(connection)
                elif ready.data == "input":
                    try:
                        pending = pending[os.write(process.stdin.fileno(), pending):]
                        if pending:
                            continue
                    except BrokenPipeError:
                        pass
                    monitor.unregister(process.stdin)
                    process.stdin.close()
                else:
                    chunk = os.read(process.stdout.fileno(), 65536)
                    if not chunk:
                        raise BridgeError
                    output.extend(chunk)
                    while b"\n" in output:
                        line, _, output = output.partition(b"\n")
                        if len(line) > MAX_BRIDGE_LINE:
                            raise BridgeError
                        event = json.loads(line)
                        if not isinstance(event, dict) or not {"event", "data"} <= event.keys():
                            raise BridgeError
                        yield event
                    if len(output) > MAX_BRIDGE_LINE:
                        raise BridgeError


class PreviewHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    timeout = 30

    def _headers(self, status, content_type=None, length=None):
        self.send_response(status)
        self.send_header("Cache-Control", "no-store")
        if content_type:
            self.send_header("Content-Type", content_type)
        if length is not None:
            self.send_header("Content-Length", str(length))

    def _reply(self, status, content=b"", content_type=None):
        self._headers(status, content_type, len(content))
        if self.close_connection:
            self.send_header("Connection", "close")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(content)

    def _encode(self, value):
        key = self.server.environment.get("OPENAI_API_KEY")
        if key:
            value = redact_key(value, key)
        return json.dumps(value, separators=(",", ":"), allow_nan=False).encode("utf-8")

    def _json(self, status, value):
        self._reply(status, self._encode(value), "application/json")

    # Resolve browser requests against the public file list, never arbitrary project files.
    def _asset(self):
        asset = ASSETS.get(self.path.partition("?")[0])
        if asset is None:
            self._reply(404, b"Not found")
            return
        filename, content_type = asset
        path = self.server.root / filename
        try:
            if path.resolve(strict=True) != path:
                self._reply(404, b"Not found")
                return
            content = path.read_bytes()
        except OSError:
            self._reply(500, b"Could not read the Chartform asset.")
            return
        self._reply(200, content, content_type + ("; charset=utf-8" if content_type.startswith("text/") else ""))

    def do_GET(self):
        if self.path == "/api/status":
            self._json(200, {"ready": bool(self.server.environment.get("OPENAI_API_KEY"))})
        else:
            self._asset()

    do_HEAD = _asset

    def _method_not_allowed(self):
        self.close_connection = True
        self._headers(405, length=0)
        self.send_header("Allow", "GET, HEAD")
        self.send_header("Connection", "close")
        self.end_headers()

    do_OPTIONS = do_PUT = do_PATCH = do_DELETE = _method_not_allowed

    def _event(self, event, data):
        self.wfile.write(b"event: " + event.encode() + b"\ndata: " + self._encode(data) + b"\n\n")

    def _origin_allowed(self):
        origins = self.headers.get_all("Origin", [])
        if not origins:
            return True
        port = self.server.server_port
        hosts = {f"localhost:{port}", f"127.0.0.1:{port}"}
        if port == 80:
            hosts.update(("localhost", "127.0.0.1"))
        host = self.headers.get("Host")
        return host in hosts and origins == [f"http://{host}"]

    # Check request size and decode JSON before starting a generation process.
    # Validate incoming data before assigning work to the model bridge. Keep malformed requests out of the generation path.
    def _chart_body(self):
        lengths = self.headers.get_all("Content-Length", [])
        if (
            self.headers.get("Transfer-Encoding") is not None
            or len(lengths) != 1
            or not re.fullmatch(r"[0-9]+", lengths[0])
        ):
            self._json(400, {"error": "An explicit request length is required."})
            return None
        length = lengths[0].lstrip("0") or "0"
        if len(length) > len(str(MAX_BODY)) or int(length) > MAX_BODY:
            self._json(413, {"error": "Request is too large."})
            return None
        length = int(length)
        body = self.rfile.read(length)
        try:
            if len(body) != length:
                raise ValueError
            payload = json.loads(body.decode("utf-8"))
        except (ValueError, RecursionError):
            self._json(400, {"error": "Request body must be valid JSON."})
            return None
        return body, isinstance(payload, dict) and payload.get("stream") is True

    # Serve the same bridge events as a progress stream or a single JSON reply.
    # The browser can request progress while generation continues. Keep failures readable for both streaming and ordinary responses.
    def _chart(self, body, streaming):
        def fail(status, detail):
            if streaming:
                self._event("error", detail)
            else:
                self._json(status, detail)

        if streaming:
            self._headers(200, "text/event-stream; charset=utf-8")
            self.send_header("X-Accel-Buffering", "no")
            self.send_header("Connection", "close")
            self.end_headers()

        try:
            with self.server.ai_process() as process:
                with closing(bridge_events(process, self.connection, body, streaming)) as events:
                    for message in events:
                        if message is None:
                            self.wfile.write(b": keep-alive\n\n")
                            continue
                        event, data = message["event"], message["data"]
                        if event == "progress":
                            if streaming:
                                self._event(event, data)
                        elif event == "done":
                            if streaming:
                                self._event(event, data)
                            else:
                                self._json(200, data)
                            return
                        elif event == "error":
                            status = message.get("status", 400)
                            if type(status) is not int or not 400 <= status <= 599:
                                status = 400
                            fail(status, data)
                            return
                        else:
                            raise BridgeError
        except BridgeTimeout:
            fail(504, {"error": "AI timed out. Try again."})
        except (BridgeError, ValueError, RecursionError, FileNotFoundError, PermissionError):
            fail(502, {"error": "The AI service could not complete the request."})

    def do_POST(self):
        self.close_connection = True
        try:
            if self.path != "/api/chart":
                self._method_not_allowed()
            elif not self._origin_allowed():
                self._json(403, {"error": "Request origin is not allowed."})
            elif not self.server.take_request():
                self._json(429, {"error": "Please wait before making more AI requests."})
            else:
                request = self._chart_body()
                if request is None:
                    return
                if not self.server.ai_slots.acquire(blocking=False):
                    self._json(429, {"error": "AI is busy. Please try again shortly."})
                    return
                try:
                    self._chart(*request)
                finally:
                    self.server.ai_slots.release()
        except (ClientDisconnected, ConnectionError, TimeoutError):
            pass


def main():
    environment = load_environment(ROOT)
    try:
        port = int(environment.get("PORT", "4173"))
        if not 0 <= port <= 65535:
            raise ValueError
    except ValueError:
        raise SystemExit("Set PORT to an integer from 0 to 65535.")
    with PreviewServer(port, environment=environment) as server:
        print(f"Chartform Studio is running at http://127.0.0.1:{server.server_port}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
