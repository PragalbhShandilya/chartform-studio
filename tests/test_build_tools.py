# Keep cache keys and deployable assets in sync while preserving the original source during read-only checks.
"""Regression checks for asset versioning and the self-contained hosting Worker."""

import hashlib
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from build_host import build, bundle_ai
from version_assets import VERSIONED_ASSETS


class VersionAssetsTests(unittest.TestCase):
    def test_check_is_read_only_and_refresh_preserves_source_bytes(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "scripts").mkdir()
            script = root / "scripts" / "version_assets.py"
            script.write_bytes((ROOT / "scripts" / script.name).read_bytes())

            formulas = "// Formula $&: \\ and é\r\n".encode()
            infographics = b"// Infographics\r\n"
            recovery = b"const StudioRecovery=()=>{};\r\n"
            worker = b"// Dataset worker\r\n"
            (root / "metric-formulas.js").write_bytes(formulas)
            (root / "infographics.js").write_bytes(infographics)
            (root / "datasets-worker.js").write_bytes(worker)
            for name in VERSIONED_ASSETS:
                (root / name).parent.mkdir(exist_ok=True)
                (root / name).write_bytes(b"// Bytes to hash\r\n")
            (root / "studio-recovery.js").write_bytes(recovery)
            linked_worker = b"importScripts('./aggregate-arithmetic.js', './metric-formulas.js', './metric-dependencies.js');\r\n"
            (root / "metric-dependencies-worker.js").write_bytes(linked_worker)
            dependency = b"// linked reference core\r\n"
            (root / "metric-dependencies.js").write_bytes(dependency)


            html = b'<script src="./app.js?v=old"></script>\r\n<script src="./statistics.js"></script>\r\n'
            app = (
                b"new Worker('./datasets-worker.js?v=old');\r\n"
                b"new Worker('./metric-dependencies-worker.js?v=old');\r\n"
                b"// BEGIN INFOGRAPHIC ENGINE\nold infographic\n// END INFOGRAPHIC ENGINE\r\n"
                b"// BEGIN RECOVERY FALLBACK\nold recovery\n// END RECOVERY FALLBACK\r\n"
            )
            html_path, app_path = root / "index.html", root / "app.js"
            html_path.write_bytes(html)
            app_path.write_bytes(app)

            command = [sys.executable, str(script)]
            stale = subprocess.run(command + ["--check"], capture_output=True)
            self.assertEqual(stale.returncode, 1)
            self.assertIn(b"Asset versions are stale", stale.stderr)
            self.assertEqual(html_path.read_bytes(), html)
            self.assertEqual(app_path.read_bytes(), app)
            self.assertEqual((root / "metric-dependencies-worker.js").read_bytes(), linked_worker)

            subprocess.run(command, check=True, capture_output=True)
            worker_version = hashlib.sha256(worker).hexdigest()[:12].encode()
            expected_linked = linked_worker
            for name in ("aggregate-arithmetic.js", "metric-formulas.js", "metric-dependencies.js"):
                value = hashlib.sha256((root / name).read_bytes()).hexdigest()[:12].encode()
                expected_linked = expected_linked.replace(name.encode(), name.encode() + b"?v=" + value)
            linked_version = hashlib.sha256(expected_linked).hexdigest()[:12].encode()
            self.assertEqual((root / "metric-dependencies-worker.js").read_bytes(), expected_linked)
            expected_app = (
                b"new Worker('./datasets-worker.js?v=" + worker_version + b"');\r\n"
                b"new Worker('./metric-dependencies-worker.js?v=" + linked_version + b"');\r\n"
                b"// BEGIN INFOGRAPHIC ENGINE\n" + formulas + b"\n" + infographics
                + b"\n// END INFOGRAPHIC ENGINE\r\n"
                b"// BEGIN RECOVERY FALLBACK\n{\nconst recoveryAPI=()=>{};\r\n"
                b"\nif(typeof StudioRecovery==='undefined')globalThis.StudioRecovery=recoveryAPI;"
                b"else Object.assign(StudioRecovery,recoveryAPI);\n}\n// END RECOVERY FALLBACK\r\n"
            )
            app_version = hashlib.sha256(expected_app).hexdigest()[:12].encode()
            stats_version = hashlib.sha256(b"// Bytes to hash\r\n").hexdigest()[:12].encode()
            expected_html = html.replace(b"app.js?v=old", b"app.js?v=" + app_version)
            expected_html = expected_html.replace(b"statistics.js", b"statistics.js?v=" + stats_version)

            self.assertEqual(app_path.read_bytes(), expected_app)
            self.assertEqual(html_path.read_bytes(), expected_html)
            subprocess.run(command + ["--check"], check=True, capture_output=True)
            subprocess.run(command, check=True, capture_output=True)
            self.assertEqual(app_path.read_bytes(), expected_app)
            self.assertEqual(html_path.read_bytes(), expected_html)


# Build the hosted bundle offline and reject unrecognised dependencies.
class BuildHostTests(unittest.TestCase):
    def test_unknown_ai_import_fails_build(self):
        ai = (ROOT / "scripts" / "chart-ai.mjs").read_bytes().decode("utf-8")
        with self.assertRaisesRegex(ValueError, "changed chart-ai.mjs imports"):
            bundle_ai(ai.replace("from '../statistics.js'", "from './unknown.mjs'"))
        with self.assertRaisesRegex(ValueError, "self-contained"):
            bundle_ai(ai + "\nimport {unknown} from './unknown.mjs';\n")

    def test_bundle_is_reproducible_and_runs_offline(self):
        with tempfile.TemporaryDirectory() as directory:
            output_dir = Path(directory)
            output = build(ROOT, output_dir)
            self.assertEqual(output, output_dir / "server" / "index.js")
            bundle = output.read_bytes()
            self.assertEqual(build(ROOT, output_dir).read_bytes(), bundle)
            self.assertNotIn(b"</script>", bundle)

            # Node treats .mjs as a module independently of the repo package type.
            module = output.with_suffix(".mjs")
            module.write_bytes(bundle)
            subprocess.run(
                ["node", "--input-type=module", "-", str(module), str(ROOT)],
                input=WORKER_TEST,
                text=True,
                check=True,
            )


WORKER_TEST = r"""
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const {default: worker, bindInfographicColumns, validateChartResponse} =
    await import(pathToFileURL(process.argv[2]));
globalThis.fetch = () => assert.fail('The hosting smoke test must run offline');

const request = (path, init, env = {}, ctx) =>
    worker.fetch(new Request('https://chartform.example' + path, init), env, ctx);

const page = await request('/');
assert.equal(page.status, 200);
assert.equal(page.headers.get('Content-Type'), 'text/html; charset=utf-8');
assert.equal(page.headers.get('X-Content-Type-Options'), 'nosniff');
const html = await page.text();
assert.match(html, /\.\/app\.js\?v=[0-9a-f]{12}/);
assert.equal(html, await (await request('/index.html')).text());

// Every actual versioned relative script src or stylesheet href in the
// packaged index must be retrievable with the correct MIME and body hash.
// Inspect only the static attributes (not data-src, inline scripts or external
// links); query the precise versioned URL generated for the shipped index.
const indexAssets = [];
for (const [, tag, attrs] of html.matchAll(/<(script|link)\b([^>]*)>/gi)) {
    const isScript = tag.toLowerCase() === 'script';
    if (!isScript && !/\srel\s*=\s*(["'])stylesheet\1/i.test(attrs)) continue;
    const match = new RegExp('\\s' + (isScript ? 'src' : 'href') + '\\s*=\\s*(["\'])([^"\']+)\\1', 'i').exec(attrs);
    if (!match || !match[2].startsWith('./') || !match[2].includes('?v=')) continue;
    const parts = /^\.\/([a-zA-Z0-9_./-]+\.(?:js|css))\?v=([0-9a-f]{12})$/.exec(match[2]);
    assert.ok(parts && !parts[1].split('/').includes('..'), 'Unexpected versioned relative asset: ' + match[2]);
    assert.equal(parts[1].endsWith(isScript ? '.js' : '.css'), true, 'Mismatched index asset type');
    indexAssets.push({path:parts[1], version:parts[2], mime:isScript ? 'text/javascript' : 'text/css'});
}
assert.ok(indexAssets.length >= 90, 'Unexpectedly few index asset URLs');
assert.equal(new Set(indexAssets.map(asset => asset.path)).size, indexAssets.length);
assert.ok(indexAssets.some(asset => asset.path === 'pptx-generated-percent-inspect.js'));
const assetFailures = [];
for (const asset of indexAssets) {
    const response = await request('/' + asset.path + '?v=' + asset.version);
    if (response.status !== 200) {
        assetFailures.push(asset.path + ': HTTP ' + response.status);
        continue;
    }
    const body = await response.text();
    const contentType = response.headers.get('Content-Type') || '';
    if (contentType.split(';')[0] !== asset.mime) assetFailures.push(asset.path + ': wrong MIME ' + contentType);
    const hash = createHash('sha256').update(body, 'utf8').digest('hex').slice(0, 12);
    if (hash !== asset.version) assetFailures.push(asset.path + ': fingerprint mismatch');
    if (body !== await readFile(join(process.argv[3], asset.path), 'utf8')) assetFailures.push(asset.path + ': byte mismatch');
}
assert.deepEqual(assetFailures, [], 'Versioned index asset serving failures');


const app = await (await request('/app.js')).text();
assert.equal(app.match(/\/\/ BEGIN INFOGRAPHIC ENGINE/g).length, 1);
assert.equal(app.match(/\/\/ BEGIN RECOVERY FALLBACK/g).length, 1);
assert.match(app, /\.\/datasets-worker\.js\?v=[0-9a-f]{12}/);
assert.match(app, /\.\/metric-dependencies-worker\.js\?v=[0-9a-f]{12}/);
assert.match(html, /\.\/linked-metric-review-ui\.js\?v=[0-9a-f]{12}/);
for (const asset of ['metric-dependencies-worker.js','metric-dependencies.js','linked-metric-review-ui.js']) {
    const response = await request('/' + asset);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), await readFile(join(process.argv[3], asset), 'utf8'));
}

// Verify the exact versioned Worker request, then every actual importScripts
// dependency through the packaged hosting router, not merely the source tree.
const workerPath = /\.\/(metric-dependencies-worker\.js\?v=[0-9a-f]{12})/.exec(app)[1];
const workerResponse = await request('/' + workerPath);
assert.equal(workerResponse.status, 200, workerPath);
assert.match(workerResponse.headers.get('Content-Type'), /^text\/javascript/);
const workerSource = await workerResponse.text();
const bytesHash = text => createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 12);
assert.equal(workerPath.split('?v=')[1], bytesHash(workerSource));
assert.equal(workerSource, await readFile(join(process.argv[3], 'metric-dependencies-worker.js'), 'utf8'));
const importCall = /^importScripts\(([^\r\n]+)\);$/m.exec(workerSource);
assert.ok(importCall, 'Expected one static Worker importScripts statement');
const imports = [...importCall[1].matchAll(/'\.\/([a-z-]+\.js\?v=[0-9a-f]{12})'/g)].map(match => match[1]);
assert.deepEqual(imports.map(x => x.split('?v=')[0]), ['aggregate-arithmetic.js','metric-formulas.js','metric-dependencies.js']);
assert.equal(importCall[1], imports.map(x => "'./" + x + "'").join(', '), 'No unverified Worker import');
for (const dependency of imports) {
    const response = await request('/' + dependency);
    assert.equal(response.status, 200, 'Worker dependency unavailable: ' + dependency);
    assert.match(response.headers.get('Content-Type'), /^text\/javascript/);
    const body = await response.text();
    const [filename, fingerprint] = dependency.split('?v=');
    assert.equal(bytesHash(body), fingerprint, 'Worker dependency fingerprint: ' + filename);
    assert.equal(body, await readFile(join(process.argv[3], filename), 'utf8'), 'Worker dependency content: ' + filename);
}

const vendorAsset = 'vendor/LICENSE.jspdf.txt';
assert.equal(
    await (await request('/' + vendorAsset)).text(),
    await readFile(join(process.argv[3], vendorAsset), 'utf8'),
);
assert.equal(await (await request('/app.js', {method: 'HEAD'})).text(), '');
assert.equal((await request('/.env.local')).status, 404);
assert.equal((await request('/', {method: 'POST'})).status, 405);
assert.equal((await request('/api/status', {}, {OPENAI_API_KEY: 'test'})).status, 401);
const signed = {'oai-authenticated-user-id': 'synthetic-owner'};
assert.deepEqual(await (await request('/api/status', {headers: signed})).json(), {ready: false});
assert.deepEqual(await (await request('/api/status', {headers: signed}, {OPENAI_API_KEY: 'test'})).json(), {ready: true});
assert.equal((await request('/api/chart')).status, 405);
assert.equal((await request('/api/chart', {
    method: 'POST', headers: {origin: 'https://elsewhere.example'}, body: '{}',
})).status, 403);
assert.equal((await request('/api/chart', {
    method: 'POST', headers: {...signed, 'content-length': '200001'}, body: '{}',
})).status, 413);
assert.equal((await request('/api/chart', {method: 'POST', headers: signed, body: 'x'.repeat(200001)})).status, 413);
assert.equal((await request('/api/chart', {method: 'POST', body: '{}'})).status, 401);
assert.equal((await request('/api/chart', {method: 'POST', headers: signed, body: '{}'})).status, 503);

let pending;
const stream = await request('/api/chart', {method: 'POST', headers: signed, body: '{"prompt":"Retry","stream":true}'},
    {OPENAI_API_KEY: 'test'}, {waitUntil(task) { pending = task; }});
assert.equal(stream.headers.get('Content-Type'), 'text/event-stream; charset=utf-8');
assert.match(await stream.text(), /^event: progress[\s\S]*event: done/);
await pending;

const chart = {type: 'bar', headers: ['Region', 'Sales'], rows: [['North', 20]]};
const formula = {kind: 'metric', operation: 'formula', formula: 'SUM([Sales])'};
assert.deepEqual(bindInfographicColumns({...chart, infographic: {blocks: [formula]}}), []);
const edits = [{blockId: '', field: 'valueMin', value: 0}, {blockId: '', field: 'valueMax', value: 40}];
assert.equal(validateChartResponse({message: 'Range', chart: null, appearanceEdits: edits}, chart)
    .appearanceEdits[1].value, '40');

const capabilityReply = {message: 'I can build charts.', chart: null, dataOrigin: 'conversation'};
globalThis.fetch = async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.match(JSON.parse(options.body).instructions, /Chartform engine capability reference/);
    return Response.json({
        status: 'completed',
        output: [{content: [{type: 'output_text', text: JSON.stringify(capabilityReply)}]}],
    });
};
const capabilityResponse = await request('/api/chart', {
    method: 'POST', headers: signed, body: '{"prompt":"What can you do?"}',
}, {OPENAI_API_KEY: 'test'});
assert.equal(capabilityResponse.status, 200);
assert.equal((await capabilityResponse.json()).message, capabilityReply.message);

const limited = () => request('/api/chart', {
    method: 'POST', headers: {'oai-authenticated-user-id': 'test-user'}, body: '{}',
});
for (let attempt = 0; attempt < 20; attempt++) assert.equal((await limited()).status, 503);
assert.equal((await limited()).status, 429);
"""


if __name__ == "__main__":
    unittest.main()
