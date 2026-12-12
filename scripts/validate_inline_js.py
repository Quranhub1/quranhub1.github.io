#!/usr/bin/env python3
"""Extract and syntax-check every inline JavaScript block in index.html."""
import pathlib
import re
import subprocess
import tempfile

root = pathlib.Path(__file__).resolve().parents[1]
html = (root / "index.html").read_text(encoding="utf-8")
blocks = []
pattern = re.compile(r"<script\\b([^>]*)>(.*?)</script\\s*>", re.IGNORECASE | re.DOTALL)
for match in pattern.finditer(html):
    attrs, body = match.group(1), match.group(2).strip()
    if not body or re.search(r"\\bsrc\\s*=", attrs, re.IGNORECASE):
        continue
    if re.search(r'application/(?:ld\\+)?json', attrs, re.IGNORECASE):
        continue
    blocks.append((f"inline-{len(blocks) + 1}.js", body))

# Also validate every first-party JavaScript module referenced by the page.
for match in re.finditer(r'<script\\b[^>]*\\bsrc=["\\']([^"\\']+\\.js)["\\']', html, re.IGNORECASE):
    src = match.group(1)
    if src.startswith(("http://", "https://", "//")):
        continue
    path = root / src.lstrip("/")
    if not path.is_file():
        raise SystemExit(f"Missing JavaScript module: {src}")
    blocks.append((src, path.read_text(encoding="utf-8")))

if not blocks:
    raise SystemExit("No JavaScript blocks or modules found")

with tempfile.TemporaryDirectory() as directory:
    for index, (name, body) in enumerate(blocks, 1):
        path = pathlib.Path(directory) / f"module-{index}.js"
        path.write_text(body, encoding="utf-8")
        subprocess.run(["node", "--check", str(path)], check=True)

print(f"Validated {len(blocks)} JavaScript blocks/modules")
