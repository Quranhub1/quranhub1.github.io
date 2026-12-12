#!/usr/bin/env python3
"""Assemble and compact the deployable page from independently editable sections."""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
template = (ROOT / "index.template.html").read_text(encoding="utf-8")
pattern = re.compile(r"<!-- INCLUDE: ([a-zA-Z0-9_./-]+) -->")
raw_block = re.compile(r"(<(script|style|pre|textarea)\\b[^>]*>.*?</\\2\\s*>)", re.I | re.S)


def include(match):
    relative = match.group(1)
    path = (ROOT / relative).resolve()
    if ROOT.resolve() not in path.parents or not path.is_file():
        raise SystemExit(f"Missing or invalid page component: {relative}")
    return path.read_text(encoding="utf-8").strip()


def minify_html(source):
    """Collapse document whitespace without changing script/style/pre contents."""
    source = re.sub(r"<!--(?!\\[if).*?-->", "", source, flags=re.S)
    chunks = raw_block.split(source)
    # split() includes the captured raw block and its tag name; process only
    # ordinary HTML chunks, leaving executable/data scripts byte-for-byte intact.
    output = []
    for chunk in chunks:
        if not chunk:
            continue
        if re.fullmatch(r"(script|style|pre|textarea)", chunk, re.I):
            output.append(chunk)
        elif raw_block.fullmatch(chunk):
            output.append(chunk)
        else:
            compact = re.sub(r"\\s+", " ", chunk)
            compact = re.sub(r">\\s+<", "><", compact)
            output.append(compact.strip())
    return "".join(output).strip() + "\\n"


rendered, count = pattern.subn(include, template)
if count != 10:
    raise SystemExit(f"Expected 10 page components, found {count}")
rendered = minify_html(rendered)
output = ROOT / "index.html"
if "--check" in sys.argv:
    current = output.read_text(encoding="utf-8") if output.exists() else ""
    if current != rendered:
        raise SystemExit("index.html is out of date. Run: python scripts/build_pages.py")
    print(f"Page assembly check passed ({count} components, {len(rendered.encode('utf-8')):,} bytes).")
else:
    output.write_text(rendered, encoding="utf-8")
    print(f"Generated compact index.html from {count} components ({len(rendered.encode('utf-8')):,} bytes).")
