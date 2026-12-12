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
    blocks.append(body)

if not blocks:
    raise SystemExit("No inline JavaScript blocks found")

with tempfile.TemporaryDirectory() as directory:
    for index, body in enumerate(blocks, 1):
        path = pathlib.Path(directory) / f"inline-{index}.js"
        path.write_text(body, encoding="utf-8")
        subprocess.run(["node", "--check", str(path)], check=True)

print(f"Validated {len(blocks)} inline JavaScript blocks")
