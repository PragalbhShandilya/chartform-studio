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
    "pptx-deck-import.js",
    "pdf-deck-import.js",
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
    "presenter-command-router.js",
    "presenter-local-speech.js",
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
    "styles.css",
    "home.css",
    "gallery.css",
    "app.js",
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


# Only the two known private metric Worker callers are versioned. If either
# declaration moves or is duplicated, explicitly update this build contract.
APP_METRIC_CALLER = r"(?m)^([ \t]*workerUrl:')\./metric-dependencies-worker\.js\?v=[a-zA-Z0-9_-]{1,64}('\}\);)(?=\r?$)"
FORMULA_METRIC_CALLER = r"(?m)^(const browserWorkerUrl = ')\./metric-dependencies-worker\.js\?v=[a-zA-Z0-9_-]{1,64}(';)(?=\r?$)"


def version_metric_caller(text: str, pattern: str, version: str, name: str) -> str:
    updated, count = re.subn(
        pattern,
        lambda match: match.group(1) + "./metric-dependencies-worker.js?v=" + version + match.group(2),
        text,
    )
    if count != 1:
        raise ValueError(f"Expected exactly one known metric Worker caller in {name}")
    return updated


def versioned_formula_review(root: Path, metric_hash=None) -> bytes:
    if metric_hash is None:
        metric_hash = content_hash(versioned_metric_worker(root))
    source = (root / "xlsx-formula-review.js").read_bytes().decode("utf-8")
    return version_metric_caller(source, FORMULA_METRIC_CALLER, metric_hash, "xlsx-formula-review.js").encode("utf-8")


def versioned_linked_metric(root: Path, worker_hash=None, name="presenter-linked-metric-only.js") -> bytes:
    if worker_hash is None:
        worker_hash = content_hash((root / "datasets-worker.js").read_bytes())
    source = (root / name).read_bytes().decode("utf-8")
    updated, count = re.subn(
        r"(?m)^([ \t]*return \(\)=>new root\.Worker\(')\./datasets-worker\.js\?v=[a-zA-Z0-9_-]{1,64}('\))(?=\r?$)",
        lambda match: match.group(1) + "./datasets-worker.js?v=" + worker_hash + match.group(2),
        source,
    )
    if count != 1:
        raise ValueError("Expected exactly one known linked metric dataset Worker caller")
    return updated.encode("utf-8")


def versioned_assets(root: Path, original_html: bytes, original_app: bytes) -> tuple[bytes, bytes]:
    app = original_app.decode("utf-8")
    worker_hash = content_hash((root / "datasets-worker.js").read_bytes())
    app = re.sub(
        rf"""\./datasets-worker\.js\?v=[^'"{JS_WHITESPACE}]+""",
        f"./datasets-worker.js?v={worker_hash}",
        app,
    )

    metric_hash = content_hash(versioned_metric_worker(root))
    app = version_metric_caller(app, APP_METRIC_CALLER, metric_hash, "app.js")
    formula = versioned_formula_review(root, metric_hash)
    linked_metric = versioned_linked_metric(root, worker_hash)
    linked_sum = versioned_linked_metric(root, worker_hash, "presenter-linked-metric-sum.js")
    linked_all_period = versioned_linked_metric(root, worker_hash, "presenter-linked-metric-all-period.js")
    linked_selected_sheet_sum = versioned_linked_metric(root, worker_hash, "presenter-linked-metric-selected-sheet-sum.js")
    linked_selected_sheet_all_period = versioned_linked_metric(root, worker_hash, "presenter-linked-metric-selected-sheet-all-period.js")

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
        content = app_bytes if name == "app.js" else formula if name == "xlsx-formula-review.js" else linked_metric if name == "presenter-linked-metric-only.js" else linked_sum if name == "presenter-linked-metric-sum.js" else linked_all_period if name == "presenter-linked-metric-all-period.js" else linked_selected_sheet_sum if name == "presenter-linked-metric-selected-sheet-sum.js" else linked_selected_sheet_all_period if name == "presenter-linked-metric-selected-sheet-all-period.js" else (root / name).read_bytes()
        pattern = rf'\./{re.escape(name)}(?:\?v=[^"{JS_WHITESPACE}]+)?'
        html = re.sub(pattern, f"./{name}?v={content_hash(content)}", html)
    return html.encode("utf-8"), app_bytes


AUDIENCE_ASSETS = ("presenter-audience.css", "presenter-audience-core.js", "presenter-audience-render.js", "presenter-audience-window.js")


def versioned_audience_html(root: Path) -> bytes:
    html = (root / "presenter-audience.html").read_bytes().decode("utf-8")
    for name in AUDIENCE_ASSETS:
        pattern = rf'\./{re.escape(name)}(?:\?v=[^"{JS_WHITESPACE}]+)?'
        html = re.sub(pattern, f"./{name}?v={content_hash((root / name).read_bytes())}", html)
    return html.encode("utf-8")


REMOTE_ASSETS = ("presenter-remote.css", "presenter-remote-phone.js")


def versioned_remote_html(root: Path) -> bytes:
    html = (root / "presenter-remote.html").read_bytes().decode("utf-8")
    for name in REMOTE_ASSETS:
        pattern = rf'\./{re.escape(name)}(?:\?v=[^"{JS_WHITESPACE}]+)?'
        html = re.sub(pattern, f"./{name}?v={content_hash((root / name).read_bytes())}", html)
    return html.encode("utf-8")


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
    formula_path = ROOT / "xlsx-formula-review.js"
    original_formula = formula_path.read_bytes()
    formula = versioned_formula_review(ROOT)
    linked_metric_path = ROOT / "presenter-linked-metric-only.js"
    original_linked_metric = linked_metric_path.read_bytes()
    linked_metric = versioned_linked_metric(ROOT)
    linked_sum_path = ROOT / "presenter-linked-metric-sum.js"
    original_linked_sum = linked_sum_path.read_bytes()
    linked_sum = versioned_linked_metric(ROOT, name="presenter-linked-metric-sum.js")
    linked_all_period_path = ROOT / "presenter-linked-metric-all-period.js"
    original_linked_all_period = linked_all_period_path.read_bytes()
    linked_all_period = versioned_linked_metric(ROOT, name="presenter-linked-metric-all-period.js")
    linked_selected_sheet_sum_path = ROOT / "presenter-linked-metric-selected-sheet-sum.js"
    linked_selected_sheet_all_period_path = ROOT / "presenter-linked-metric-selected-sheet-all-period.js"
    original_linked_selected_sheet_sum = linked_selected_sheet_sum_path.read_bytes()
    original_linked_selected_sheet_all_period = linked_selected_sheet_all_period_path.read_bytes()
    linked_selected_sheet_sum = versioned_linked_metric(ROOT, name="presenter-linked-metric-selected-sheet-sum.js")
    linked_selected_sheet_all_period = versioned_linked_metric(ROOT, name="presenter-linked-metric-selected-sheet-all-period.js")
    audience_path = ROOT / "presenter-audience.html"
    original_audience = audience_path.read_bytes()
    audience = versioned_audience_html(ROOT)
    remote_path = ROOT / "presenter-remote.html"
    original_remote = remote_path.read_bytes()
    remote = versioned_remote_html(ROOT)
    # CI compares the generated bytes without rewriting tracked files.
    if args.check:
        if html != original_html or app != original_app or metric_worker != original_metric_worker or formula != original_formula or linked_metric != original_linked_metric or linked_sum != original_linked_sum or linked_all_period != original_linked_all_period or linked_selected_sheet_sum != original_linked_selected_sheet_sum or linked_selected_sheet_all_period != original_linked_selected_sheet_all_period or audience != original_audience or remote != original_remote:
            print(
                "Asset versions are stale. Run python3 scripts/version_assets.py before publishing.",
                file=sys.stderr,
            )
            return 1
        print("Asset versions match their content")
        return 0

    if remote != original_remote:
        remote_path.write_bytes(remote)
    if audience != original_audience:
        audience_path.write_bytes(audience)
    if metric_worker != original_metric_worker:
        metric_worker_path.write_bytes(metric_worker)
    if formula != original_formula:
        formula_path.write_bytes(formula)
    if linked_metric != original_linked_metric:
        linked_metric_path.write_bytes(linked_metric)
    if linked_sum != original_linked_sum:
        linked_sum_path.write_bytes(linked_sum)
    if linked_all_period != original_linked_all_period:
        linked_all_period_path.write_bytes(linked_all_period)
    if linked_selected_sheet_sum != original_linked_selected_sheet_sum:
        linked_selected_sheet_sum_path.write_bytes(linked_selected_sheet_sum)
    if linked_selected_sheet_all_period != original_linked_selected_sheet_all_period:
        linked_selected_sheet_all_period_path.write_bytes(linked_selected_sheet_all_period)
    if app != original_app:
        app_path.write_bytes(app)
    if html != original_html:
        html_path.write_bytes(html)
        print("Updated asset versions")
    return 0


if __name__ == "__main__":
    sys.exit(main())
