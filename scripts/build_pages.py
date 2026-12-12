#!/usr/bin/env python3
"""Assemble the deployable index.html from independently editable page sections."""
from pathlib import Path
import re
import sys
ROOT = Path(__file__).resolve().parents[1]
template = (ROOT / "index.template.html").read_text(encoding="utf-8")
pattern = re.compile(r"<!-- INCLUDE: ([a-zA-Z0-9_./-]+) -->")
def include(match):
    relative = match.group(1)
    path = (ROOT / relative).resolve()
    if ROOT.resolve() not in path.parents or not path.is_file():
        raise SystemExit(f"Missing or invalid page component: {relative}")
    return path.read_text(encoding="utf-8").rstrip()
rendered, count = pattern.subn(include, template)
if count != 10:
    raise SystemExit(f"Expected 10 page components, found {count}")
output = ROOT / "index.html"
if "--check" in sys.argv:
    current = output.read_text(encoding="utf-8") if output.exists() else ""
    if current != rendered:
        raise SystemExit("index.html is out of date. Run: python scripts/build_pages.py")
    print(f"Page assembly check passed ({count} components).")
else:
    output.write_text(rendered, encoding="utf-8")
    print(f"Generated index.html from {count} page components.")
