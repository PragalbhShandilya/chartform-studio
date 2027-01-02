"""Build the Chartform hosting Worker and its embedded browser assets."""

import argparse
import base64
import hashlib
import gzip
import json
import re
import shutil
from pathlib import Path

from pdf_vendor import pdf_vendor_assets
from version_assets import ROOT, versioned_assets, versioned_metric_worker, versioned_formula_review, versioned_audience_html, versioned_linked_metric, versioned_remote_html

CLIENT_ASSETS = (
    "index.html",
    "app.js",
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
    "pptx-native-mixed-ui.js",    "pptx-meeting-refresh-plan.js",    "pptx-meeting-refresh-ui.js", "pptx-native-meeting-refresh-copy.js", "meeting-action-ledger.js",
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
    "presenter-audience.html",
    "presenter-remote.html",
    "presenter-remote.css",
    "presenter-remote-phone.js",
    "presenter-remote-host.js",
    "presenter-audience.css",
    "presenter-command-router.js",
    "presenter-local-speech.js",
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
    "metric-formulas.js",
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
    "pptx-native-calculated-source.js",    "pptx-native-quantity-price-source.js",
    "pptx-native-calculated-callout.js",
    "pptx-native-calculated-source-ui.js",    "pptx-native-quantity-price-source-ui.js",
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
    "vendor/pptxgen.bundle.js",
    "vendor/jspdf.umd.min.js",
    "vendor/LICENSE.pptxgenjs.txt",
    "vendor/LICENSE.jspdf.txt",
    "vendor/OFL.BebasNeue.txt",
    "styles.css",
    "home.css",
    "gallery.css",
    "statistics.js",
    "motion-build.js",
    "category-layout.js",
    "source-refresh-ui.css",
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
    "formula-units-ui.css",
    "formula-units-ui.js",
    "datasets-worker.js",
    "studio-recovery.js",
    "vendor/xlsx.full.min.js",
    "vendor/NOTICE.txt",
    "vendor/LICENSE.sheetjs.txt",
)
CONTENT_TYPES = {
    ".html": "text/html",
    ".css": "text/css",
    ".txt": "text/plain",
    ".js": "text/javascript",
    ".mjs": "text/javascript",
}
AI_IMPORTS = {
    "import MetricFormulas from '../metric-formulas.js';",
    "import statistics from '../statistics.js';",
    "import {chartDesignInstructions} from './chart-design-guide.mjs';",
    "import {chartCapabilityInstructions} from './chart-capabilities.mjs';",
}


# The hosted worker needs the generation code and its dependencies together. If a new import works only locally, inspect this bundle first.
def bundle_ai(source: str) -> str:
    # chart-ai.mjs has a fixed dependency graph. Reject import changes so the
    # hosted Worker cannot silently build with dependencies it won't resolve.
    lines = source.split("\n", len(AI_IMPORTS))
    imports = [line.strip() for line in lines[:-1]]
    if set(imports) != AI_IMPORTS or len(imports) != len(AI_IMPORTS):
        raise ValueError("Update the hosting bundler for the changed chart-ai.mjs imports")
    body = lines[-1]
    if re.search(r"(?m)^\s*import\b|\bimport\s*\(", body):
        raise ValueError("The hosted chart-ai.mjs must be self-contained after bundling")
    return body


# Isolate each library's module.exports inside the generated Worker.
def commonjs_module(name: str, source: str) -> str:
    return (
        f"const {name} = (() => {{\n"
        "const module = {exports: {}};\n"
        f"{source}\n"
        "return module.exports;\n"
        "})();"
    )


def build(root: Path, output_dir: Path) -> Path:
    def source(name: str) -> str:
        return (root / name).read_bytes().decode("utf-8")

    # Calculate asset versions in memory so a build leaves the checkout untouched.
    html, app = versioned_assets(root, (root / "index.html").read_bytes(), (root / "app.js").read_bytes())
    versioned = {
        "index.html": html.decode("utf-8"),
        "presenter-audience.html": versioned_audience_html(root).decode("utf-8"),
        "presenter-remote.html": versioned_remote_html(root).decode("utf-8"),
        "app.js": app.decode("utf-8"),
        "metric-dependencies-worker.js": versioned_metric_worker(root).decode("utf-8"),
        "xlsx-formula-review.js": versioned_formula_review(root).decode("utf-8"),
        "presenter-linked-metric-only.js": versioned_linked_metric(root).decode("utf-8"),
        "presenter-linked-metric-sum.js": versioned_linked_metric(root, name="presenter-linked-metric-sum.js").decode("utf-8"),
        "presenter-linked-metric-all-period.js": versioned_linked_metric(root, name="presenter-linked-metric-all-period.js").decode("utf-8"),
        "presenter-linked-metric-selected-sheet-sum.js": versioned_linked_metric(root, name="presenter-linked-metric-selected-sheet-sum.js").decode("utf-8"),
        "presenter-linked-metric-selected-sheet-all-period.js": versioned_linked_metric(root, name="presenter-linked-metric-selected-sheet-all-period.js").decode("utf-8"),
    }
    assets = {
        "/" + name: {
            "content": versioned[name] if name in versioned else source(name),
            "type": CONTENT_TYPES[Path(name).suffix],
        }
        for name in CLIENT_ASSETS
    }
    for name, (mime, binary, raw) in pdf_vendor_assets(root).items():
        # The vendor package is lazy. Keep compressible assets compact in the
        # Worker isolate and inflate only the exact requested, pinned asset.
        compressed = base64.b64encode(gzip.compress(raw, compresslevel=6, mtime=0)).decode("ascii")
        plain = base64.b64encode(raw).decode("ascii") if binary else raw.decode("utf-8")
        if len(compressed) < len(plain):
            assets["/" + name] = {"content": compressed, "type": mime, "binary": binary, "gzip": True}
        else:
            assets["/" + name] = {"content": plain, "type": mime, "binary": binary}
    adapter_hash = hashlib.sha256((root / "pdfjs-deck-import.mjs").read_bytes()).hexdigest()[:12]
    if "./pdfjs-deck-import.mjs?v=" + adapter_hash not in source("pdf-deck-import.js"):
        raise ValueError("PDF.js lazy adapter version is stale")
    # JSON string escaping preserves asset text through JavaScript parsing.
    # Escape '<' as well so embedded HTML cannot close a script around the bundle.
    asset_json = json.dumps(assets, ensure_ascii=True, separators=(",", ":")).replace("<", "\\u003c")
    # Insert shared helpers before the AI code and the asset map before the router.
    bundle = "\n".join(
        (
            source("scripts/chart-design-guide.mjs"),
            source("scripts/chart-capabilities.mjs"),
            commonjs_module("statistics", assets["/statistics.js"]["content"]),
            commonjs_module("MetricFormulas", source("metric-formulas.js")),
            bundle_ai(source("scripts/chart-ai.mjs")),
            f"const assets = {asset_json};",
            commonjs_module("nativeMeeting", source("hosting/native-meeting.js")),
            commonjs_module("presenterRemote", source("hosting/presenter-remote.js")),
            source("hosting/worker.mjs"),
        )
    )

    output_path = output_dir / "server" / "index.js"
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_bytes(bundle.encode("utf-8"))
    if (root / "drizzle").is_dir():
        shutil.copytree(root / "drizzle", output_dir / "drizzle", dirs_exist_ok=True)
    return output_path


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, default=ROOT / "dist")
    args = parser.parse_args()
    output_path = build(ROOT, args.output_dir)
    print(f"Built Chartform hosting Worker with {len(CLIENT_ASSETS)} core client assets and 201 lazy PDF.js assets at {output_path}")


if __name__ == "__main__":
    main()
