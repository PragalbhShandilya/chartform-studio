"""Pinned, exact local PDF.js browser asset manifest; no directory exposure."""
import hashlib
import json
from pathlib import Path

PREFIX = "vendor/pdfjs-6.5.438/"
MANIFEST = PREFIX + "assets.json"
INTEGRITY = "sha512-vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA=="
MIME = {".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".ttf": "font/ttf", ".pfb": "application/octet-stream", ".bcmap": "application/octet-stream", ".icc": "application/octet-stream"}


def pdf_vendor_assets(root: Path):
    root = root.resolve()
    manifest = json.loads((root / MANIFEST).read_text(encoding="utf-8"))
    if manifest.get("version") != "6.5.438" or manifest.get("integrity") != INTEGRITY or len(manifest.get("files", [])) != 201:
        raise ValueError("Unexpected pinned PDF.js asset manifest")
    assets = {}
    for entry in manifest["files"]:
        name = entry["path"]
        path = root / name
        if not name.startswith(PREFIX) or ".." in Path(name).parts or name in assets or path.resolve(strict=True) != path or not path.is_file():
            raise ValueError("Invalid PDF.js asset path")
        suffix = path.suffix.lower()
        mime = MIME.get(suffix, "text/plain" if path.name.startswith("LICENSE") else None)
        binary = mime not in ("text/plain", "text/javascript")
        if mime is None or entry["mime"] != mime or entry["binary"] != binary:
            raise ValueError("Invalid PDF.js asset type")
        raw = path.read_bytes()
        if len(raw) != entry["bytes"] or len(raw) > 2 * 1024 * 1024 or hashlib.sha256(raw).hexdigest() != entry["sha256"]:
            raise ValueError("Pinned PDF.js asset bytes changed: " + name)
        assets[name] = (mime, binary, raw)
    if sum(len(raw) for _, _, raw in assets.values()) != 4767289:
        raise ValueError("Unexpected PDF.js total asset size")
    return assets
