# Keep cache keys and deployable assets in sync while preserving the original source during read-only checks.
"""Regression checks for asset versioning and the self-contained hosting Worker."""

import hashlib
import shutil
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from build_host import CLIENT_ASSETS, build, bundle_ai
from pdf_vendor import PREFIX, pdf_vendor_assets
from version_assets import VERSIONED_ASSETS, AUDIENCE_ASSETS, REMOTE_ASSETS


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
            for name in AUDIENCE_ASSETS:
                (root / name).write_bytes(b"// Audience bytes\r\n")
            audience_path = root / "presenter-audience.html"
            audience_html = b'<script src="./presenter-audience-window.js?v=old"></script>\r\n'
            audience_path.write_bytes(audience_html)
            for name in REMOTE_ASSETS:
                (root / name).write_bytes(b"// Remote bytes\r\n")
            remote_path = root / "presenter-remote.html"
            remote_html = b'<script src="./presenter-remote-phone.js?v=old"></script>\r\n'
            remote_path.write_bytes(remote_html)
            (root / "studio-recovery.js").write_bytes(recovery)
            linked_worker = b"importScripts('./aggregate-arithmetic.js', './metric-formulas.js', './metric-dependencies.js');\r\n"
            (root / "metric-dependencies-worker.js").write_bytes(linked_worker)
            dependency = b"// linked reference core\r\n"
            (root / "metric-dependencies.js").write_bytes(dependency)


            formula_path = root / "xlsx-formula-review.js"
            formula = (
                b"const browserWorkerUrl = './metric-dependencies-worker.js?v=old';\r\n"
                b"const example = './metric-dependencies-worker.js?v=untouched';\r\n"
            )
            formula_path.write_bytes(formula)
            metric_replay_path = root / "presenter-linked-metric-only.js"
            metric_replay = (
                b" return ()=>new root.Worker('./datasets-worker.js?v=old')\r\n"
                b"const unrelated = './datasets-worker.js?v=untouched';\r\n"
            )
            metric_replay_path.write_bytes(metric_replay)
            sum_replay_path = root / "presenter-linked-metric-sum.js"
            sum_replay = metric_replay + b"// additive scope only\r\n"
            sum_replay_path.write_bytes(sum_replay)
            all_period_replay_path = root / "presenter-linked-metric-all-period.js"
            all_period_replay = metric_replay + b"// all observed period scope only\r\n"
            all_period_replay_path.write_bytes(all_period_replay)
            selected_sheet_replay_path = root / "presenter-linked-metric-selected-sheet-sum.js"
            selected_all_period_replay_path = root / "presenter-linked-metric-selected-sheet-all-period.js"
            selected_sheet_replay = metric_replay + b"// selected worksheet additive scope only\r\n"
            selected_all_period_replay = metric_replay + b"// selected worksheet all observed periods scope only\r\n"
            selected_sheet_replay_path.write_bytes(selected_sheet_replay)
            selected_all_period_replay_path.write_bytes(selected_all_period_replay)
            html = (
                b'<script src="./app.js?v=old"></script>\r\n'
                b'<script src="./statistics.js"></script>\r\n'
                b'<script src="./xlsx-formula-review.js?v=old"></script>\r\n'
                b'<script src="./presenter-linked-metric-only.js?v=old"></script>\r\n'
                b'<script src="./presenter-linked-metric-sum.js?v=old"></script>\r\n'
                b'<script src="./presenter-linked-metric-all-period.js?v=old"></script>\r\n'
                b'<script src="./presenter-linked-metric-selected-sheet-sum.js?v=old"></script>\r\n'
                b'<script src="./presenter-linked-metric-selected-sheet-all-period.js?v=old"></script>\r\n'
            )
            app = (
                b"new Worker('./datasets-worker.js?v=old');\r\n"
                b" workerUrl:'./metric-dependencies-worker.js?v=old'});\r\n"
                b"const example = './metric-dependencies-worker.js?v=untouched';\r\n"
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
            self.assertEqual(formula_path.read_bytes(), formula)
            self.assertEqual(metric_replay_path.read_bytes(), metric_replay)
            self.assertEqual(sum_replay_path.read_bytes(), sum_replay)
            self.assertEqual(all_period_replay_path.read_bytes(), all_period_replay)
            self.assertEqual(selected_sheet_replay_path.read_bytes(), selected_sheet_replay)
            self.assertEqual(selected_all_period_replay_path.read_bytes(), selected_all_period_replay)
            self.assertEqual(audience_path.read_bytes(), audience_html)
            self.assertEqual(remote_path.read_bytes(), remote_html)

            subprocess.run(command, check=True, capture_output=True)
            audience_version = hashlib.sha256((root / "presenter-audience-window.js").read_bytes()).hexdigest()[:12].encode()
            self.assertEqual(audience_path.read_bytes(), audience_html.replace(b"v=old", b"v="+audience_version))
            remote_version = hashlib.sha256((root / "presenter-remote-phone.js").read_bytes()).hexdigest()[:12].encode()
            self.assertEqual(remote_path.read_bytes(), remote_html.replace(b"v=old", b"v="+remote_version))
            worker_version = hashlib.sha256(worker).hexdigest()[:12].encode()
            self.assertEqual(metric_replay_path.read_bytes(), metric_replay.replace(b"v=old", b"v="+worker_version))
            expected_linked = linked_worker
            for name in ("aggregate-arithmetic.js", "metric-formulas.js", "metric-dependencies.js"):
                value = hashlib.sha256((root / name).read_bytes()).hexdigest()[:12].encode()
                expected_linked = expected_linked.replace(name.encode(), name.encode() + b"?v=" + value)
            linked_version = hashlib.sha256(expected_linked).hexdigest()[:12].encode()
            self.assertEqual((root / "metric-dependencies-worker.js").read_bytes(), expected_linked)
            expected_app = (
                b"new Worker('./datasets-worker.js?v=" + worker_version + b"');\r\n"
                b" workerUrl:'./metric-dependencies-worker.js?v=" + linked_version + b"'});\r\n"
                b"const example = './metric-dependencies-worker.js?v=untouched';\r\n"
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
            expected_formula = formula.replace(b"worker.js?v=old", b"worker.js?v=" + linked_version)
            expected_html = expected_html.replace(
                b"xlsx-formula-review.js?v=old",
                b"xlsx-formula-review.js?v=" + hashlib.sha256(expected_formula).hexdigest()[:12].encode(),
            )
            self.assertEqual(formula_path.read_bytes(), expected_formula)
            expected_replay = metric_replay.replace(b"v=old", b"v="+worker_version)
            replay_version = hashlib.sha256(expected_replay).hexdigest()[:12].encode()
            expected_sum = sum_replay.replace(b"v=old", b"v="+worker_version)
            sum_version = hashlib.sha256(expected_sum).hexdigest()[:12].encode()
            self.assertEqual(sum_replay_path.read_bytes(), expected_sum)
            expected_html = expected_html.replace(b"presenter-linked-metric-sum.js?v=old", b"presenter-linked-metric-sum.js?v="+sum_version)
            expected_all_period = all_period_replay.replace(b"v=old", b"v="+worker_version)
            all_period_version = hashlib.sha256(expected_all_period).hexdigest()[:12].encode()
            self.assertEqual(all_period_replay_path.read_bytes(), expected_all_period)
            expected_html = expected_html.replace(b"presenter-linked-metric-all-period.js?v=old", b"presenter-linked-metric-all-period.js?v="+all_period_version)
            expected_selected_sheet = selected_sheet_replay.replace(b"v=old", b"v="+worker_version)
            expected_selected_all_period = selected_all_period_replay.replace(b"v=old", b"v="+worker_version)
            selected_sheet_version = hashlib.sha256(expected_selected_sheet).hexdigest()[:12].encode()
            selected_all_period_version = hashlib.sha256(expected_selected_all_period).hexdigest()[:12].encode()
            self.assertEqual(selected_sheet_replay_path.read_bytes(), expected_selected_sheet)
            self.assertEqual(selected_all_period_replay_path.read_bytes(), expected_selected_all_period)
            expected_html = expected_html.replace(b"presenter-linked-metric-selected-sheet-sum.js?v=old", b"presenter-linked-metric-selected-sheet-sum.js?v="+selected_sheet_version)
            expected_html = expected_html.replace(b"presenter-linked-metric-selected-sheet-all-period.js?v=old", b"presenter-linked-metric-selected-sheet-all-period.js?v="+selected_all_period_version)
            expected_html = expected_html.replace(
                b"presenter-linked-metric-only.js?v=old",
                b"presenter-linked-metric-only.js?v=" + replay_version,
            )

            self.assertEqual(app_path.read_bytes(), expected_app)
            self.assertEqual(html_path.read_bytes(), expected_html)
            subprocess.run(command + ["--check"], check=True, capture_output=True)
            subprocess.run(command, check=True, capture_output=True)
            self.assertEqual(app_path.read_bytes(), expected_app)
            self.assertEqual(html_path.read_bytes(), expected_html)

            # A real Worker byte change in this disposable fixture must stale
            # both known callers and their containing index fingerprints.
            changed_worker = expected_linked + b"// ordinary worker version change\r\n"
            worker_path = root / "metric-dependencies-worker.js"
            worker_path.write_bytes(changed_worker)
            stale = subprocess.run(command + ["--check"], capture_output=True)
            self.assertEqual(stale.returncode, 1)
            self.assertEqual(app_path.read_bytes(), expected_app)
            self.assertEqual(formula_path.read_bytes(), expected_formula)
            self.assertEqual(html_path.read_bytes(), expected_html)
            self.assertEqual(worker_path.read_bytes(), changed_worker)
            subprocess.run(command, check=True, capture_output=True)
            changed_version = hashlib.sha256(changed_worker).hexdigest()[:12].encode()
            changed_app = expected_app.replace(b"worker.js?v=" + linked_version, b"worker.js?v=" + changed_version)
            changed_formula = expected_formula.replace(b"worker.js?v=" + linked_version, b"worker.js?v=" + changed_version)
            changed_html = expected_html.replace(
                app_version, hashlib.sha256(changed_app).hexdigest()[:12].encode()
            ).replace(
                hashlib.sha256(expected_formula).hexdigest()[:12].encode(),
                hashlib.sha256(changed_formula).hexdigest()[:12].encode(),
            )
            self.assertEqual(app_path.read_bytes(), changed_app)
            self.assertEqual(formula_path.read_bytes(), changed_formula)
            self.assertEqual(html_path.read_bytes(), changed_html)
            self.assertEqual(worker_path.read_bytes(), changed_worker)
            subprocess.run(command + ["--check"], check=True, capture_output=True)

            # Restore the Worker and regenerate, yielding the original exact
            # canonical bytes without touching the real checkout.
            worker_path.write_bytes(expected_linked)
            self.assertEqual(subprocess.run(command + ["--check"], capture_output=True).returncode, 1)
            subprocess.run(command, check=True, capture_output=True)
            self.assertEqual(app_path.read_bytes(), expected_app)
            self.assertEqual(formula_path.read_bytes(), expected_formula)
            self.assertEqual(html_path.read_bytes(), expected_html)
            subprocess.run(command + ["--check"], check=True, capture_output=True)

            # A dataset worker byte change stales both the editor worker and
            # the isolated linked replay caller; the check never rewrites them.
            dataset_path = root / "datasets-worker.js"
            changed_dataset = worker + b"// dataset replay version change\r\n"
            dataset_path.write_bytes(changed_dataset)
            self.assertEqual(subprocess.run(command + ["--check"], capture_output=True).returncode, 1)
            self.assertEqual(metric_replay_path.read_bytes(), expected_replay)
            self.assertEqual(sum_replay_path.read_bytes(), expected_sum)
            self.assertEqual(all_period_replay_path.read_bytes(), expected_all_period)
            self.assertEqual(selected_sheet_replay_path.read_bytes(), expected_selected_sheet)
            self.assertEqual(selected_all_period_replay_path.read_bytes(), expected_selected_all_period)
            self.assertEqual(html_path.read_bytes(), expected_html)
            subprocess.run(command, check=True, capture_output=True)
            changed_dataset_version = hashlib.sha256(changed_dataset).hexdigest()[:12].encode()
            changed_replay = expected_replay.replace(worker_version, changed_dataset_version)
            dataset_app = expected_app.replace(worker_version, changed_dataset_version)
            dataset_html = expected_html.replace(
                app_version, hashlib.sha256(dataset_app).hexdigest()[:12].encode()
            ).replace(replay_version, hashlib.sha256(changed_replay).hexdigest()[:12].encode()).replace(sum_version, hashlib.sha256(expected_sum.replace(worker_version, changed_dataset_version)).hexdigest()[:12].encode()).replace(all_period_version, hashlib.sha256(expected_all_period.replace(worker_version, changed_dataset_version)).hexdigest()[:12].encode()).replace(selected_sheet_version, hashlib.sha256(expected_selected_sheet.replace(worker_version, changed_dataset_version)).hexdigest()[:12].encode()).replace(selected_all_period_version, hashlib.sha256(expected_selected_all_period.replace(worker_version, changed_dataset_version)).hexdigest()[:12].encode())
            self.assertEqual(metric_replay_path.read_bytes(), changed_replay)
            self.assertEqual(sum_replay_path.read_bytes(), expected_sum.replace(worker_version, changed_dataset_version))
            self.assertEqual(all_period_replay_path.read_bytes(), expected_all_period.replace(worker_version, changed_dataset_version))
            self.assertEqual(selected_sheet_replay_path.read_bytes(), expected_selected_sheet.replace(worker_version, changed_dataset_version))
            self.assertEqual(selected_all_period_replay_path.read_bytes(), expected_selected_all_period.replace(worker_version, changed_dataset_version))
            self.assertEqual(app_path.read_bytes(), dataset_app)
            self.assertEqual(html_path.read_bytes(), dataset_html)
            subprocess.run(command + ["--check"], check=True, capture_output=True)


# Build the hosted bundle offline and reject unrecognised dependencies.
class BuildHostTests(unittest.TestCase):
    def test_unknown_ai_import_fails_build(self):
        ai = (ROOT / "scripts" / "chart-ai.mjs").read_bytes().decode("utf-8")
        with self.assertRaisesRegex(ValueError, "changed chart-ai.mjs imports"):
            bundle_ai(ai.replace("from '../statistics.js'", "from './unknown.mjs'"))
        with self.assertRaisesRegex(ValueError, "self-contained"):
            bundle_ai(ai + "\nimport {unknown} from './unknown.mjs';\n")

    def test_stale_metric_worker_build_versions_both_callers_in_memory(self):
        with tempfile.TemporaryDirectory() as directory:
            temporary = Path(directory)
            source = temporary / "source"
            extra = (
                "scripts/chart-design-guide.mjs", "scripts/chart-capabilities.mjs",
                "scripts/chart-ai.mjs", "hosting/native-meeting.js", "hosting/worker.mjs", "hosting/presenter-remote.js",
                "metric-formulas.js", "metric-dependencies.js", "infographics.js",
            )
            for name in set(CLIENT_ASSETS) | set(VERSIONED_ASSETS) | set(extra):
                target = source / name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes((ROOT / name).read_bytes())
            shutil.copytree(ROOT / PREFIX, source / PREFIX)
            worker_path = source / "metric-dependencies-worker.js"
            worker_before = worker_path.read_bytes()
            old_version = hashlib.sha256(worker_before).hexdigest()[:12].encode()
            worker_path.write_bytes(worker_before + b"\n// disposable Worker version change\n")
            names = ("index.html", "app.js", "xlsx-formula-review.js", "metric-dependencies-worker.js")
            original = {name: (source / name).read_bytes() for name in names}
            built = build(source, temporary / "output").read_text()
            asset_line = next(line for line in built.splitlines() if line.startswith("const assets = "))
            assets = json.loads(asset_line[len("const assets = "):-1])
            new_version = hashlib.sha256(original["metric-dependencies-worker.js"]).hexdigest()[:12].encode()
            for name in ("app.js", "xlsx-formula-review.js"):
                expected = original[name].replace(b"metric-dependencies-worker.js?v=" + old_version, b"metric-dependencies-worker.js?v=" + new_version)
                self.assertNotEqual(expected, original[name])
                self.assertEqual(assets["/" + name]["content"].encode(), expected)
                fingerprint = hashlib.sha256(expected).hexdigest()[:12]
                self.assertIn("./" + name + "?v=" + fingerprint, assets["/index.html"]["content"])
            self.assertEqual(assets["/metric-dependencies-worker.js"]["content"].encode(), original["metric-dependencies-worker.js"])
            self.assertEqual({name: (source / name).read_bytes() for name in names}, original)
            dataset_path = source / "datasets-worker.js"
            dataset_before = dataset_path.read_bytes()
            old_dataset_version = hashlib.sha256(dataset_before).hexdigest()[:12].encode()
            dataset_changed = dataset_before + b"\n// disposable dataset Worker version change\n"
            dataset_path.write_bytes(dataset_changed)
            callers = ("presenter-linked-metric-only.js", "presenter-linked-metric-sum.js", "presenter-linked-metric-all-period.js", "presenter-linked-metric-selected-sheet-sum.js", "presenter-linked-metric-selected-sheet-all-period.js")
            before = {name: (source / name).read_bytes() for name in callers}
            updated_build = build(source, temporary / "output").read_text()
            asset_line = next(line for line in updated_build.splitlines() if line.startswith("const assets = "))
            assets = json.loads(asset_line[len("const assets = "):-1])
            new_dataset_version = hashlib.sha256(dataset_changed).hexdigest()[:12].encode()
            for name in callers:
                expected = before[name].replace(b"datasets-worker.js?v=" + old_dataset_version, b"datasets-worker.js?v=" + new_dataset_version)
                self.assertNotEqual(before[name], expected)
                self.assertEqual(assets["/" + name]["content"].encode(), expected)
                self.assertIn("./" + name + "?v=" + hashlib.sha256(expected).hexdigest()[:12], assets["/index.html"]["content"])
            self.assertEqual({name: (source / name).read_bytes() for name in callers}, before)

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
const pdfManifest=JSON.parse(await readFile(join(process.argv[3],'vendor/pdfjs-6.5.438/assets.json'),'utf8'));
for(const entry of pdfManifest.files){const response=await request('/'+entry.path);assert.equal(response.status,200);assert.equal(response.headers.get('Content-Type').split(';')[0],entry.mime);const bytes=Buffer.from(await response.arrayBuffer());assert.equal(createHash('sha256').update(bytes).digest('hex'),entry.sha256);}
assert.equal((await request('/vendor/pdfjs-6.5.438/assets.json')).status,404);
assert.equal((await request('/vendor/pdfjs-6.5.438/legacy/build/pdf.sandbox.min.mjs')).status,404);
assert.equal((await request('/pdfjs-deck-import.mjs')).headers.get('Content-Type'),'text/javascript; charset=utf-8');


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
const formulaResponse = await request('/xlsx-formula-review.js');
assert.equal(formulaResponse.status, 200);
const formulaSource = await formulaResponse.text();
const formulaWorkerPath = /^const browserWorkerUrl = '\.\/(metric-dependencies-worker\.js\?v=[0-9a-f]{12})';$/m.exec(formulaSource);
assert.ok(formulaWorkerPath, 'Expected one static formula review Worker caller');
assert.equal(formulaWorkerPath[1], workerPath, 'Both known callers must identify the same packaged Worker');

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
assert.deepEqual(await (await request('/api/status', {headers: signed})).json(), {ready: false, transcriptionReady: false});
assert.deepEqual(await (await request('/api/status', {headers: signed}, {OPENAI_API_KEY: 'test'})).json(), {ready: true, transcriptionReady: true});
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
