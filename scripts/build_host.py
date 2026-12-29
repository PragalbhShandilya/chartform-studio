"""Build the Chartform hosting Worker and its embedded browser assets."""

import argparse
import json
import re
import shutil
from pathlib import Path

from version_assets import ROOT, versioned_assets, versioned_metric_worker

CLIENT_ASSETS = (
    "index.html",
    "app.js",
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
    "pptx-generated-percent-inspect.js",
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
    "metric-formulas.js",
    "metric-dependencies.js",
    "metric-dependencies-worker.js",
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
    versioned = {"index.html": html.decode("utf-8"), "app.js": app.decode("utf-8"), "metric-dependencies-worker.js": versioned_metric_worker(root).decode("utf-8")}
    assets = {
        "/" + name: {
            "content": versioned[name] if name in versioned else source(name),
            "type": CONTENT_TYPES[Path(name).suffix],
        }
        for name in CLIENT_ASSETS
    }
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
    print(f"Built Chartform hosting Worker with {len(CLIENT_ASSETS)} client assets at {output_path}")


if __name__ == "__main__":
    main()
