#!/usr/bin/env python3
"""Generate the signed-by-hash manifest used by QuranHub's in-app web updater."""
from pathlib import Path
import hashlib
import json
import re

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "app-update.json"
ASSETS = [
    "index.html",
    "css/styles.css",
    "js/core.js",
    "js/quran.js",
    "js/libraries.js",
    "js/audio.js",
    "js/app.js",
    "js/pwa.js",
    "sw.js",
    "manifest.json",
    "icon.svg",
]
ASSETS.extend(str(path.relative_to(ROOT)) for path in sorted((ROOT / "surah").glob("*/index.html")))


def next_patch(version):
    match = re.fullmatch(r"(\d+)\.(\d+)\.(\d+)", version)
    if not match:
        raise SystemExit(f"Invalid semantic version in {MANIFEST}: {version}")
    major, minor, patch = map(int, match.groups())
    return f"{major}.{minor}.{patch + 1}"


current = json.loads(MANIFEST.read_text(encoding="utf-8")) if MANIFEST.exists() else {
    "version": "1.3.0"
}
version = next_patch(current["version"])
files = []
for relative in ASSETS:
    path = ROOT / relative
    if not path.is_file():
        raise SystemExit(f"Missing update asset: {relative}")
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    files.append({"path": relative, "sha256": digest})

payload = {
    "schemaVersion": 1,
    "version": version,
    "notes": "QuranHub has a new interface or content update. Your saved reciter audio is preserved.",
    "files": files,
}
MANIFEST.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"Generated QuranHub web update {version} with {len(files)} SHA-256 verified files.")
