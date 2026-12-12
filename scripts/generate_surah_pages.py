#!/usr/bin/env python3
"""Generate 114 crawlable Quran Surah landing pages and the XML sitemap."""
from pathlib import Path
import html
import json
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
CORE = ROOT / "js/core.js"
BASE = "https://quranhub1.github.io"


def load_surahs():
    source = CORE.read_text(encoding="utf-8")
    pattern = re.compile(
        r'\{\s*number:\s*(\d+),\s*name:\s*("[^"]*"),'
        r'\s*nameArabic:\s*("[^"]*"),'
        r'\s*meaning:\s*("[^"]*"),'
        r'\s*type:\s*("[^"]*"),\s*verses:\s*(\d+)\s*\}'
    )
    rows = []
    for match in pattern.finditer(source):
        number, name, arabic, meaning, revelation, verses = match.groups()
        rows.append({
            "number": int(number), "name": json.loads(name),
            "arabic": json.loads(arabic), "meaning": json.loads(meaning),
            "revelation": json.loads(revelation), "verses": int(verses)
        })
    if len(rows) != 114 or [row["number"] for row in rows] != list(range(1, 115)):
        raise SystemExit(f"Expected exactly 114 ordered Surahs in {CORE}; found {len(rows)}")
    return rows


def slugify(name):
    value = name.lower().replace("'", "").replace("’", "")
    value = re.sub(r"[^a-z0-9]+", "-", value).strip("-")
    return value


def page_for(surah, previous, following):
    number = surah["number"]
    slug = f'{number:03d}-{slugify(surah["name"])}'
    url = f"{BASE}/surah/{slug}/"
    name = html.escape(surah["name"])
    arabic = html.escape(surah["arabic"])
    meaning = html.escape(surah["meaning"])
    revelation = html.escape(surah["revelation"])
    verses = surah["verses"]
    title = f"Surah {name} ({arabic}) – {meaning}, {verses} Verses | QuranHub"
    description = (
        f"Explore Surah {surah['name']} ({surah['arabic']}), chapter {number} of the Quran. "
        f"Read about its meaning, {verses} verses and {surah['revelation']} revelation classification."
    )
    description = html.escape(description, quote=True)
    canonical = html.escape(url, quote=True)
    schema = {
        "@context": "https://schema.org",
        "@type": "WebPage",
        "name": title,
        "url": url,
        "description": html.unescape(description),
        "inLanguage": ["en", "ar"],
        "isPartOf": {"@type": "WebSite", "name": "QuranHub", "url": BASE + "/"},
        "about": {"@type": "Book", "name": "The Quran", "inLanguage": "ar"},
        "mainEntity": {
            "@type": "CreativeWork",
            "name": f"Surah {surah['name']}",
            "alternateName": surah["arabic"],
            "position": number,
            "text": f"{verses} verses"
        }
    }
    nav = []
    if previous:
        prev_slug = f'{previous["number"]:03d}-{slugify(previous["name"])}'
        nav.append(f'<a rel="prev" href="/surah/{prev_slug}/">← Previous: Surah {html.escape(previous["name"])}</a>')
    nav.append('<a href="/">All 114 Surahs</a>')
    if following:
        next_slug = f'{following["number"]:03d}-{slugify(following["name"])}'
        nav.append(f'<a rel="next" href="/surah/{next_slug}/">Next: Surah {html.escape(following["name"])} →</a>')
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)}</title>
<meta name="description" content="{description}">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="{canonical}">
<meta name="theme-color" content="#1a472a">
<meta property="og:type" content="article">
<meta property="og:site_name" content="QuranHub">
<meta property="og:title" content="{html.escape(title, quote=True)}">
<meta property="og:description" content="{description}">
<meta property="og:url" content="{canonical}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="{html.escape(title, quote=True)}">
<meta name="twitter:description" content="{description}">
<script type="application/ld+json">{json.dumps(schema, ensure_ascii=False, separators=(",", ":"))}</script>
<style>
:root{{color-scheme:dark;--bg:#101b16;--panel:#192820;--text:#f4f5ef;--muted:#c0cabe;--gold:#d4a853;--green:#1a472a}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--text);font:16px/1.7 system-ui,-apple-system,Segoe UI,sans-serif}}
main{{width:min(820px,calc(100% - 32px));margin:48px auto}}header,article,footer{{background:var(--panel);border:1px solid #ffffff18;border-radius:18px;padding:clamp(20px,5vw,36px);margin-bottom:18px}}
a{{color:var(--gold)}}.brand{{font-weight:700;text-decoration:none}}.arabic{{font-size:clamp(2.2rem,8vw,4rem);text-align:center;line-height:1.6;margin:18px 0}}h1{{line-height:1.25;font-size:clamp(1.6rem,5vw,2.4rem)}}.muted{{color:var(--muted)}}.facts{{display:flex;flex-wrap:wrap;gap:10px;margin:20px 0}}.facts span{{background:#ffffff10;border-radius:999px;padding:7px 12px}}nav{{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}}.cta{{display:inline-block;background:var(--green);color:white;padding:12px 18px;border-radius:10px;text-decoration:none;font-weight:650}}
</style>
</head>
<body>
<main>
<header><a class="brand" href="/">QuranHub</a><p class="muted">The Holy Quran · Surah guide</p>
<h1>Surah {name} – {meaning}</h1>
<p class="arabic" lang="ar" dir="rtl">{arabic}</p>
<div class="facts"><span>Chapter {number} of 114</span><span>{verses} verses</span><span>{revelation}</span></div>
<p>{html.escape(surah["name"])} (Arabic: {arabic}) is chapter {number} of the Holy Quran. Its name is commonly rendered in English as “{meaning}”. This chapter is classified as {revelation} and contains {verses} verses.</p>
</header>
<article>
<h2>About Surah {name}</h2>
<p>This QuranHub guide identifies the chapter, its Arabic name, English rendering, verse count and revelation classification. Open the Quran reader to read the Arabic text and access available translations and tafsir for this Surah.</p>
<p><a class="cta" href="/#surah-card-{number}">Open Surah {name} in QuranHub</a></p>
<p class="muted">Quran text and translations are presented in the Quran reader with their respective source and attribution information.</p>
</article>
<footer><nav>{"".join(nav)}</nav><p class="muted">QuranHub – Quran reading, translations, tafsir and recitation resources.</p></footer>
</main>
</body>
</html>
'''


def main():
    surahs = load_surahs()
    output_root = ROOT / "surah"
    expected = set()
    urls = [BASE + "/"]
    for index, surah in enumerate(surahs):
        slug = f'{surah["number"]:03d}-{slugify(surah["name"])}'
        expected.add(slug)
        previous = surahs[index - 1] if index else None
        following = surahs[index + 1] if index < len(surahs) - 1 else None
        directory = output_root / slug
        directory.mkdir(parents=True, exist_ok=True)
        (directory / "index.html").write_text(
            page_for(surah, previous, following), encoding="utf-8"
        )
        urls.append(f"{BASE}/surah/{slug}/")

    if output_root.exists():
        for directory in output_root.iterdir():
            if directory.is_dir() and directory.name not in expected:
                import shutil
                shutil.rmtree(directory)

    links = ['<details class="surah-seo-index"><summary>Browse all 114 Surah guides</summary><ul>']
    for surah in surahs:
        slug = f'{surah["number"]:03d}-{slugify(surah["name"])}'
        label = html.escape(surah["name"])
        links.append(f'<li><a href="/surah/{slug}/">Surah {surah["number"]}: {label}</a></li>')
    links.append('</ul></details>')
    (ROOT / "components" / "surah-seo-index.html").write_text("\\n".join(links) + "\\n", encoding="utf-8")

    sitemap = ['<?xml version="1.0" encoding="UTF-8"?>',
               '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    sitemap.extend(f"  <url><loc>{url}</loc></url>" for url in urls)
    sitemap.append("</urlset>")
    (ROOT / "sitemap.xml").write_text("\n".join(sitemap) + "\n", encoding="utf-8")
    print(f"Generated {len(surahs)} crawlable Surah pages and sitemap ({len(urls)} URLs).")


if __name__ == "__main__":
    main()
