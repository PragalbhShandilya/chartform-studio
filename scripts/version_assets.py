"""Synchronize the browser fallbacks and their cache-busting asset versions."""

import argparse
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VERSIONED_ASSETS = (
    "studio-recovery.js",
    "deck-export.js",
    "styles.css",
    "home.css",
    "gallery.css",
    "app.js",
    "category-layout.js",
    "statistics.js",
    "motion-build.js",
)
# Match the ECMAScript whitespace class used by the original versioner.
JS_WHITESPACE = r"\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"


def content_hash(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()[:12]


def replace_block(app: str, name: str, content: str) -> str:
    start, end = f"// BEGIN {name}", f"// END {name}"
    return re.sub(
        re.escape(start) + r"[\s\S]*?" + re.escape(end),
        lambda match: f"{start}\n{content}\n{end}",
        app,
    )


def versioned_assets(root: Path, original_html: bytes, original_app: bytes) -> tuple[bytes, bytes]:
    app = original_app.decode("utf-8")
    worker_hash = content_hash((root / "datasets-worker.js").read_bytes())
    app = re.sub(
        rf"""\./datasets-worker\.js\?v=[^'"{JS_WHITESPACE}]+""",
        f"./datasets-worker.js?v={worker_hash}",
        app,
    )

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
    if args.check:
        if html != original_html or app != original_app:
            print(
                "Asset versions are stale. Run python3 scripts/version_assets.py before publishing.",
                file=sys.stderr,
            )
            return 1
        print("Asset versions match their content")
        return 0

    if app != original_app:
        app_path.write_bytes(app)
    if html != original_html:
        html_path.write_bytes(html)
        print("Updated asset versions")
    return 0


if __name__ == "__main__":
    sys.exit(main())
