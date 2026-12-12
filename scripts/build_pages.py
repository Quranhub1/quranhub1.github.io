#!/usr/bin/env python3
"""Assemble and compact the deployable page from independently editable sections."""
from pathlib import Path
import json
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
template = (ROOT / "index.template.html").read_text(encoding="utf-8")
pattern = re.compile(r"<!-- INCLUDE: ([a-zA-Z0-9_./-]+) -->")
raw_block = re.compile(
    r"(<(?:script|style|pre|textarea)\b[^>]*>.*?</(?:script|style|pre|textarea)\s*>)",
    re.I | re.S,
)
json_ld = re.compile(
    r"(<script\b[^>]*type=[\"']application/ld\+json[\"'][^>]*>)(.*?)(</script\s*>)",
    re.I | re.S,
)


def include(match):
    relative = match.group(1)
    path = (ROOT / relative).resolve()
    if ROOT.resolve() not in path.parents or not path.is_file():
        raise SystemExit(f"Missing or invalid page component: {relative}")
    return path.read_text(encoding="utf-8").strip()


def minify_html(source):
    """Collapse document whitespace without changing executable/style content."""
    source = re.sub(r"<!--(?!\[if).*?-->", "", source, flags=re.S)
    source = json_ld.sub(
        lambda match: match.group(1)
        + json.dumps(json.loads(match.group(2)), ensure_ascii=False, separators=(",", ":"))
        + match.group(3),
        source,
    )
    chunks = raw_block.split(source)
    output = []
    for index, chunk in enumerate(chunks):
        if index % 2:
            output.append(chunk)
            continue
        compact = re.sub(r"\s+", " ", chunk)
        compact = re.sub(r">\s+<", "><", compact)
        output.append(compact.strip())
    return "".join(output).strip() + "\n"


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
