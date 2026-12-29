"""Synchronize the browser fallbacks and their cache-busting asset versions."""

import argparse
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VERSIONED_ASSETS = (
    "studio-recovery.js",
    "studio-library.js",
    "studio-brand-mapping.js",
    "studio-arrange.js",
    "deck-review.js",
    "pptx-import.js",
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
    "pptx-native-recipe.js",
    "pptx-native-circular-xlsx.js",
    "pptx-native-donut-xlsx.js",
    "pptx-native-pie-xlsx.js",
    "pptx-native-two-series-xlsx.js",
    "pptx-native-two-series-recipe.js",
    "pptx-native-category-rollover.js",
    "pptx-native-mixed.js",
    "pptx-native-mixed-ui.js",
    "local-review-conflicts.js",
    "sort-oracle.js",
    "explicit-sort.js",
    "filter-oracle.js",
    "explicit-filter.js",
    "aggregate-arithmetic.js",
    "linked-metric-review-ui.js",
    "xlsx-excel-formula-profile.js",
    "xlsx-formula-review.js",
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
    "pptx-workbook-notes-multi-ui.js",
    "pptx-native-table-source.js",
    "pptx-native-table-ui.js",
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
    "long-data-pivot-ui.js",
    "two-source-review-ui.js",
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
    "pptx-native-xlsx-batch-ui.js", "pptx-native-two-workbook-report.js", "pptx-native-two-workbook-ui.js",
    "deck-export.js",
    "vendor/pptxgen.bundle.js",
    "styles.css",
    "home.css",
    "gallery.css",
    "app.js",
    "category-layout.js",
    "source-refresh-ui.css",
    "source-refresh.js",
    "screenshot-digitizer.js",
    "screenshot-two-series-digitizer.js",
    "worldbank-source.js",
    "worldbank-observed-scope.js",
    "worldbank-source-profile-kernel.js",
    "worldbank-selectable-profiles.js",
    "worldbank-renewing-session.js",
    "worldbank-review-ui.js",
    "source-refresh-ui.js",
    "formula-units-ui.css",
    "formula-units-ui.js",
    "statistics.js",
    "motion-build.js",
)
# Match the ECMAScript whitespace class used by the original versioner.
JS_WHITESPACE = r"\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"


# A changed file gets a new URL suffix. Identical bytes produce the same suffix across builds.
def content_hash(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()[:12]


def replace_block(app: str, name: str, content: str) -> str:
    start, end = f"// BEGIN {name}", f"// END {name}"
    return re.sub(
        re.escape(start) + r"[\s\S]*?" + re.escape(end),
        lambda match: f"{start}\n{content}\n{end}",
        app,
    )


def versioned_metric_worker(root: Path) -> bytes:
    worker = (root / "metric-dependencies-worker.js").read_bytes().decode("utf-8")
    for name in ("aggregate-arithmetic.js", "metric-formulas.js", "metric-dependencies.js"):
        version = content_hash((root / name).read_bytes())
        worker = re.sub(rf"\./{re.escape(name)}(?:\?v=[^'\"]+)?", f"./{name}?v={version}", worker)
    return worker.encode("utf-8")


def versioned_assets(root: Path, original_html: bytes, original_app: bytes) -> tuple[bytes, bytes]:
    app = original_app.decode("utf-8")
    worker_hash = content_hash((root / "datasets-worker.js").read_bytes())
    app = re.sub(
        rf"""\./datasets-worker\.js\?v=[^'"{JS_WHITESPACE}]+""",
        f"./datasets-worker.js?v={worker_hash}",
        app,
    )

    metric_hash = content_hash(versioned_metric_worker(root))
    app = re.sub(r"""\./metric-dependencies-worker\.js\?v=[^'"\s]+""", f"./metric-dependencies-worker.js?v={metric_hash}", app)

    # Refresh embedded libraries before computing the browser-facing app hash.
    engine = "\n".join(
        (root / name).read_bytes().decode("utf-8")
        for name in ("metric-formulas.js", "infographics.js")
    )
    app = replace_block(app, "INFOGRAPHIC ENGINE", engine)

    recovery = (root / "studio-recovery.js").read_bytes().decode("utf-8")
    recovery = recovery.replace("const StudioRecovery=", "const recoveryAPI=", 1)
    recovery = (
        "{\n" + recovery
        + "\nif(typeof StudioRecovery==='undefined')globalThis.StudioRecovery=recoveryAPI;"
        "else Object.assign(StudioRecovery,recoveryAPI);\n}"
    )
    app = replace_block(app, "RECOVERY FALLBACK", recovery)
    app_bytes = app.encode("utf-8")

    html = original_html.decode("utf-8")
    for name in VERSIONED_ASSETS:
        content = app_bytes if name == "app.js" else (root / name).read_bytes()
        pattern = rf'\./{re.escape(name)}(?:\?v=[^"{JS_WHITESPACE}]+)?'
        html = re.sub(pattern, f"./{name}?v={content_hash(content)}", html)
    return html.encode("utf-8"), app_bytes


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="report stale assets without writing")
    args = parser.parse_args()

    html_path, app_path = ROOT / "index.html", ROOT / "app.js"
    original_html, original_app = html_path.read_bytes(), app_path.read_bytes()
    html, app = versioned_assets(ROOT, original_html, original_app)
    metric_worker_path = ROOT / "metric-dependencies-worker.js"
    metric_worker = versioned_metric_worker(ROOT)
    original_metric_worker = metric_worker_path.read_bytes()
    # CI compares the generated bytes without rewriting tracked files.
    if args.check:
        if html != original_html or app != original_app or metric_worker != original_metric_worker:
            print(
                "Asset versions are stale. Run python3 scripts/version_assets.py before publishing.",
                file=sys.stderr,
            )
            return 1
        print("Asset versions match their content")
        return 0

    if metric_worker != original_metric_worker:
        metric_worker_path.write_bytes(metric_worker)
    if app != original_app:
        app_path.write_bytes(app)
    if html != original_html:
        html_path.write_bytes(html)
        print("Updated asset versions")
    return 0


if __name__ == "__main__":
    sys.exit(main())
