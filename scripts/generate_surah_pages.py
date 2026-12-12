#!/usr/bin/env python3
"""Generate 114 crawlable Surah pages with attributed Arabic text and English meanings."""
from pathlib import Path
import gzip
import hashlib
import html
import json
import re
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
CORE = ROOT / "js/core.js"
BASE = "https://quranhub1.github.io"

QURAN_URL = "https://raw.githubusercontent.com/mjmirza/quran-dataset/37b4aa3351c71bd7bfb14dc2dd577656bcafb41b/data/quran.json"
QURAN_CONTENT_HASH = "sha256:fe8fd2e0ae4fd4c2d53975e7fce4da96480c7347d872adeaf71d2aac37d5e5a2"
TRANSLATION_URL = "https://raw.githubusercontent.com/m-alhamry/Quran-text-assets/d551c28c101b535b6274c8bf0093fefdc820684f/data/english_saheeh/1.1.2-b855f02b905d26d3.json.gz"
TRANSLATION_SHA256 = "b855f02b905d26d3dd7e6ab1b548415fe82a7fa5ebd607f8ff8c2fd7e8409ea5"
TRANSLATION_COMPRESSED_BYTES = 365656
TRANSLATION_UNCOMPRESSED_BYTES = 1237451
TRANSLATION_VERSION = "1.1.2"
TRANSLATION_ID = "en_qe_english_saheeh"
TRANSLATION_NAME = "English Translation - Noor International Center"
TRANSLATION_TRANSCRIPT = """Translation Info:
#---------------------------
# Translation of the meanings of the Noble Qur'an
# Language: English
# Translation ID: english_saheeh
# Source: https://quranenc.com
# URL: https://quranenc.com/en/browse/english_saheeh
# Last update: 2025-06-24 16:37:27 (v1.1.2-csv.1)
# Check for updates: https://quranenc.com/check/english_saheeh/v1.1.2-csv.1
# PLEASE DON'T REMOVE THIS IMPORTANT INFORMATION!
#---------------------------"""


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "QuranHub-Surah-Publisher/1.0"})
    with urllib.request.urlopen(request, timeout=180) as response:
        if response.status != 200:
            raise RuntimeError(f"Source download failed ({response.status}): {url}")
        return response.read()


def load_sources():
    quran_bytes = fetch(QURAN_URL)
    quran = json.loads(quran_bytes)
    if quran.get("dataset", {}).get("content_hash") != QURAN_CONTENT_HASH:
        raise SystemExit("Pinned Quran source content hash changed; review before publishing.")
    surahs = quran.get("surahs", [])
    if len(surahs) != 114 or sum(len(s.get("ayahs", [])) for s in surahs) != 6236:
        raise SystemExit("Arabic Quran source must contain exactly 114 Surahs and 6,236 ayahs.")

    compressed = fetch(TRANSLATION_URL)
    if len(compressed) != TRANSLATION_COMPRESSED_BYTES:
        raise SystemExit("QuranEnc English translation compressed length changed.")
    if hashlib.sha256(compressed).hexdigest() != TRANSLATION_SHA256:
        raise SystemExit("QuranEnc English translation checksum mismatch.")
    raw = gzip.decompress(compressed)
    if len(raw) != TRANSLATION_UNCOMPRESSED_BYTES:
        raise SystemExit("QuranEnc English translation uncompressed length changed.")
    package = json.loads(raw)
    edition = package.get("edition", {})
    if edition.get("id") != TRANSLATION_ID or edition.get("version") != TRANSLATION_VERSION or edition.get("source") != "QuranEnc.com":
        raise SystemExit("QuranEnc edition identity/version mismatch.")
    verses = package.get("verses", {})
    if len(verses) != 114:
        raise SystemExit("QuranEnc translation does not contain all 114 Surahs.")
    for number, surah in enumerate(surahs, 1):
        chapter = verses.get(str(number), {})
        expected = len(surah.get("ayahs", []))
        if len(chapter) != expected:
            raise SystemExit(f"QuranEnc translation incomplete for Surah {number}.")
        for ayah in range(1, expected + 1):
            row = chapter.get(str(ayah), {})
            if not isinstance(row.get("text"), str) or not row["text"].strip() or not isinstance(row.get("footnotes"), str):
                raise SystemExit(f"QuranEnc translation missing text/footnotes at {number}:{ayah}.")
    return surahs, verses


def load_surah_metadata():
    source = CORE.read_text(encoding="utf-8")
    pattern = re.compile(
        r'\{\s*number:\s*(\d+),\s*name:\s*("[^"]*"),'
        r'\s*nameArabic:\s*("[^"]*"),'
        r'\s*meaning:\s*("[^"]*"),'
        r'\s*type:\s*("[^"]*"),\s*verses:\s*(\d+)\s*\}'
    )
    rows = []
    for match in pattern.finditer(source):
        number, name, arabic, meaning, revelation, count = match.groups()
        rows.append({"number": int(number), "name": json.loads(name),
                     "arabic": json.loads(arabic), "meaning": json.loads(meaning),
                     "revelation": json.loads(revelation), "verses": int(count)})
    if len(rows) != 114 or [row["number"] for row in rows] != list(range(1, 115)):
        raise SystemExit(f"Expected exactly 114 ordered Surahs in {CORE}; found {len(rows)}")
    return rows


def slugify(name):
    value = name.lower().replace("'", "").replace("’", "")
    return re.sub(r"[^a-z0-9]+", "-", value).strip("-")


def page_for(meta, arabic_surah, translation_surah, previous, following):
    number = meta["number"]
    slug = f'{number:03d}-{slugify(meta["name"])}'
    url = f"{BASE}/surah/{slug}/"
    name = html.escape(meta["name"])
    arabic_name = html.escape(meta["arabic"])
    meaning = html.escape(meta["meaning"])
    revelation = html.escape(meta["revelation"])
    count = meta["verses"]
    title = f"Surah {meta['name']} ({meta['arabic']}) – Read Arabic & English Meaning | QuranHub"
    description = (
        f"Read all {count} verses of Surah {meta['name']} ({meta['arabic']}) in Arabic with "
        f"the English translation of the meanings by Noor International Center. Includes verse references and source notes."
    )
    canonical = html.escape(url, quote=True)
    schema = {
        "@context": "https://schema.org",
        "@type": "WebPage",
        "name": title, "url": url, "description": description,
        "inLanguage": ["ar", "en"],
        "isPartOf": {"@type": "WebSite", "name": "QuranHub", "url": BASE + "/"},
        "about": {"@type": "Book", "name": "The Quran", "inLanguage": "ar"},
        "mainEntity": {"@type": "CreativeWork", "name": f"Surah {meta['name']}",
                       "alternateName": meta["arabic"], "position": number,
                       "text": f"{count} verses"}
    }
    nav = []
    if previous:
        prev_slug = f'{previous["number"]:03d}-{slugify(previous["name"])}'
        nav.append(f'<a rel="prev" href="/surah/{prev_slug}/">← Previous: Surah {html.escape(previous["name"])}</a>')
    nav.append('<a href="/">All 114 Surahs</a>')
    nav.append('<a href="/surahs/">Surah Directory</a>')
    if following:
        next_slug = f'{following["number"]:03d}-{slugify(following["name"])}'
        nav.append(f'<a rel="next" href="/surah/{next_slug}/">Next: Surah {html.escape(following["name"])} →</a>')

    ayah_rows = []
    for index, ayah in enumerate(arabic_surah["ayahs"], 1):
        translation = translation_surah[str(index)]
        arabic_text = html.escape(ayah["text"])
        translated_text = html.escape(translation["text"])
        footnotes = translation["footnotes"]
        footnote_markup = ""
        if footnotes.strip():
            footnote_markup = (
                '<details class="footnotes"><summary>Translation footnotes</summary><p>'
                + html.escape(footnotes).replace("\n", "<br>") + '</p></details>'
            )
        ayah_rows.append(
            f'<li id="ayah-{number}-{index}" value="{index}">'
            f'<div class="verse-number">Surah {number}, Ayah {index}</div>'
            f'<p class="quran-arabic" lang="ar" dir="rtl">{arabic_text}</p>'
            f'<p class="translation" lang="en">{translated_text}</p>'
            f'{footnote_markup}</li>'
        )

    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(description, quote=True)}">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="{canonical}">
<meta name="theme-color" content="#1a472a">
<meta property="og:type" content="article">
<meta property="og:site_name" content="QuranHub">
<meta property="og:title" content="{html.escape(title, quote=True)}">
<meta property="og:description" content="{html.escape(description, quote=True)}">
<meta property="og:url" content="{canonical}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="{html.escape(title, quote=True)}">
<meta name="twitter:description" content="{html.escape(description, quote=True)}">
<script type="application/ld+json">{json.dumps(schema, ensure_ascii=False, separators=(",", ":"))}</script>
<style>
:root{{color-scheme:dark;--bg:#101b16;--panel:#192820;--text:#f4f5ef;--muted:#c0cabe;--gold:#d4a853;--green:#1a472a}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--text);font:16px/1.7 system-ui,-apple-system,Segoe UI,sans-serif}}
main{{width:min(900px,calc(100% - 32px));margin:40px auto}}header,article,footer{{background:var(--panel);border:1px solid #ffffff18;border-radius:18px;padding:clamp(18px,4vw,32px);margin-bottom:18px}}
a{{color:var(--gold)}}.brand{{font-weight:700;text-decoration:none}}h1{{line-height:1.25;font-size:clamp(1.6rem,5vw,2.4rem)}}h2{{line-height:1.3}}.muted{{color:var(--muted)}}.facts{{display:flex;flex-wrap:wrap;gap:10px;margin:20px 0}}.facts span{{background:#ffffff10;border-radius:999px;padding:7px 12px}}
.quran-arabic{{font-family:"Noto Naskh Arabic","Amiri",serif;font-size:clamp(1.7rem,4vw,2.3rem);line-height:2;text-align:right;margin:10px 0 18px;color:#fff}}.translation{{font-size:1.02rem;line-height:1.8}}.verses{{padding-left:2.2rem}}.verses li{{padding:18px 12px 22px;border-bottom:1px solid #ffffff20;scroll-margin-top:20px}}.verse-number{{font-size:.82rem;color:var(--gold);font-weight:700}}.footnotes{{font-size:.9rem;color:var(--muted);margin-top:10px}}.footnotes summary{{cursor:pointer;color:var(--gold)}}.source-note{{font-size:.9rem;color:var(--muted)}}.source-note p{{overflow-wrap:anywhere}}nav{{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}}.cta{{display:inline-block;background:var(--green);color:white;padding:12px 18px;border-radius:10px;text-decoration:none;font-weight:650}}
</style>
</head>
<body>
<main>
<header><a class="brand" href="/">QuranHub</a><p class="muted">The Holy Quran · Surah reading page</p>
<h1>Surah {name} – {meaning}</h1>
<p class="quran-arabic" lang="ar" dir="rtl">{arabic_name}</p>
<div class="facts"><span>Chapter {number} of 114</span><span>{count} verses</span><span>{revelation}</span></div>
<p>Read Surah {name} ({arabic_name}), chapter {number} of the Holy Quran, with the original Arabic text and an English translation of its meanings. The chapter is classified as {revelation} and contains {count} verses.</p>
</header>
<article>
<h2>Surah {name} in Arabic and English</h2>
<p class="muted">Each verse is shown with its verse number, Arabic Quran text, English translation of the meaning, and any supplied translation footnotes.</p>
<ol class="verses" aria-label="Surah {name} verses">
{"".join(ayah_rows)}
</ol>
</article>
<article class="source-note">
<h2>Text sources and attribution</h2>
<p><strong>Arabic Quran text:</strong> Tanzil Project, Uthmani text, distributed through the Quran Core Dataset. The Arabic text is reproduced verbatim. Source: <a href="https://tanzil.net/">Tanzil Project</a>. Text licence: <a href="https://tanzil.net/docs/Text_License">Tanzil text licence (CC BY 3.0)</a>. Dataset structure: <a href="https://github.com/mjmirza/quran-dataset">Quran Core Dataset</a> (CC BY 4.0).</p>
<p><strong>English translation of the meanings:</strong> {html.escape(TRANSLATION_NAME)}. Publisher and source: <a href="https://quranenc.com/en/browse/english_saheeh">QuranEnc.com</a>. Edition {TRANSLATION_VERSION}. This is a human translation of the meanings and is not the Arabic Quran text.</p>
<details><summary>Original translation source notice</summary><pre>{html.escape(TRANSLATION_TRANSCRIPT)}</pre></details>
<p><a href="https://quranenc.com/en/home/api/">QuranEnc reuse and attribution conditions</a>. Translation text, references and footnotes are reproduced without editorial changes.</p>
</article>
<article><h2>Continue reading</h2><p><a class="cta" href="/#surah-card-{number}">Open Surah {name} in QuranHub reader</a></p></article>
<footer><nav>{"".join(nav)}</nav><p class="muted">QuranHub · Quran reading, translations, tafsir and recitation resources.</p></footer>
</main>
</body>
</html>
'''


def main():
    surahs, translation = load_sources()
    metadata = load_surah_metadata()
    output_root = ROOT / "surah"
    expected = set()
    urls = [BASE + "/", BASE + "/surah/"]
    for index, meta in enumerate(metadata):
        number = meta["number"]
        slug = f'{number:03d}-{slugify(meta["name"])}'
        expected.add(slug)
        arabic_surah = surahs[index]
        if len(arabic_surah["ayahs"]) != meta["verses"]:
            raise SystemExit(f"Surah metadata verse count mismatch for {number}.")
        directory = output_root / slug
        directory.mkdir(parents=True, exist_ok=True)
        (directory / "index.html").write_text(
            page_for(meta, arabic_surah, translation[str(number)],
                    metadata[index - 1] if index else None,
                    metadata[index + 1] if index < 113 else None),
            encoding="utf-8"
        )
        urls.append(f"{BASE}/surah/{slug}/")

    for directory in output_root.iterdir():
        if directory.is_dir() and directory.name not in expected:
            import shutil
            shutil.rmtree(directory)

    links = ['<details class="surah-seo-index"><summary>Browse all 114 Surah guides</summary><ul>']
    for meta in metadata:
        slug = f'{meta["number"]:03d}-{slugify(meta["name"])}'
        links.append(f'<li><a href="/surah/{slug}/">Surah {meta["number"]}: {html.escape(meta["name"])}</a></li>')
    links.append('</ul></details>')
    (ROOT / "components" / "surah-seo-index.html").write_text("\n".join(links) + "\n", encoding="utf-8")


    # Generate the directory landing page at /surah/ so the inspected URL is valid.
    directory_links = []
    directory_items = []
    for meta in metadata:
        slug = f'{meta["number"]:03d}-{slugify(meta["name"])}'
        label = f'Surah {meta["number"]}: {meta["name"]}'
        directory_links.append(f'<li><a href="/surah/{slug}/">{html.escape(label)}</a></li>')
        directory_items.append({
            "@type": "ListItem", "position": meta["number"],
            "name": label, "url": f"{BASE}/surah/{slug}/"
        })
    directory_schema = {
        "@context": "https://schema.org", "@type": "CollectionPage",
        "name": "All 114 Quran Surahs", "url": f"{BASE}/surah/",
        "description": "Browse all 114 chapters of the Holy Quran with individual Arabic and English reading pages.",
        "isPartOf": {"@type": "WebSite", "name": "QuranHub", "url": f"{BASE}/"},
        "mainEntity": {"@type": "ItemList", "numberOfItems": 114, "itemListElement": directory_items}
    }
    directory_html = f'''<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>All 114 Quran Surahs – Arabic and English | QuranHub</title>
<meta name="description" content="Browse all 114 chapters of the Holy Quran. Read individual Surah pages with Arabic Quran text and English translations of the meanings.">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="{BASE}/surah/">
<meta property="og:type" content="website"><meta property="og:title" content="All 114 Quran Surahs | QuranHub">
<meta property="og:description" content="Browse all 114 Quran chapters with individual Arabic and English reading pages.">
<meta property="og:url" content="{BASE}/surah/">
<script type="application/ld+json">{json.dumps(directory_schema, ensure_ascii=False, separators=(",", ":"))}</script>
<style>
body{{margin:0;background:#101b16;color:#f4f5ef;font:16px/1.7 system-ui,sans-serif}}
main{{max-width:1050px;margin:32px auto;padding:20px}}
header,section,footer{{background:#192820;border:1px solid #ffffff22;border-radius:16px;padding:24px;margin-bottom:18px}}
a{{color:#d4a853}}.surah-list{{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px 22px}}
</style></head><body><main>
<header><a href="/">QuranHub</a><h1>All 114 Surahs of the Holy Quran</h1>
<p>Browse every chapter of the Quran. Each link opens an individual reading page containing the Arabic text, English translation of the meanings, verse references and source attribution.</p></header>
<section><h2>Surah directory</h2><ol class="surah-list">{"".join(directory_links)}</ol></section>
<footer><a href="/">Return to QuranHub</a> · <a href="/sitemap.xml">XML sitemap</a></footer>
</main></body></html>'''
    (output_root / "index.html").write_text(directory_html, encoding="utf-8")

    urls = [BASE + "/", BASE + "/surah/"] + [f"{BASE}/surah/{slug}/" for slug in sorted(expected)]

    sitemap = ['<?xml version="1.0" encoding="UTF-8"?>',
               '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    sitemap.extend(f"  <url><loc>{url}</loc></url>" for url in urls)
    sitemap.append("</urlset>")
    (ROOT / "sitemap.xml").write_text("\n".join(sitemap) + "\n", encoding="utf-8")
    print(f"Generated 114 attributed Surah reading pages and sitemap ({len(urls)} URLs).")


if __name__ == "__main__":
    main()
