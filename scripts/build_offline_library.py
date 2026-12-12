#!/usr/bin/env python3
"""Build-time fetch and validation of QuranHub's offline Islamic text library.

Only sources with explicit redistribution terms are bundled. Audio is intentionally
user-selected and is never downloaded during APK build.
"""
import gzip
import hashlib
import json
import os
import pathlib
import tempfile
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "android" / "app" / "src" / "main" / "assets" / "offline"
EDITIONS_OUT = OUT / "editions"
CATALOG_URL = "https://raw.githubusercontent.com/m-alhamry/Quran-text-assets/d551c28c101b535b6274c8bf0093fefdc820684f/api/v1/catalog.json"
QURAN_URL = "https://raw.githubusercontent.com/mjmirza/quran-dataset/37b4aa3351c71bd7bfb14dc2dd577656bcafb41b/data/quran.json"
HADEETHENC_NARRATIONS_URL = "https://raw.githubusercontent.com/TheAbubakrAbu/Hadith-JSON-Engine/c27ddea9357022591c1a77bc4b2bd6b0587cd20b/db/hadeethenc/narrations.json"
HADEETHENC_CATEGORIES_URL = "https://raw.githubusercontent.com/TheAbubakrAbu/Hadith-JSON-Engine/c27ddea9357022591c1a77bc4b2bd6b0587cd20b/db/hadeethenc/categories.json"
FONTAWESOME_BASE = "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1"
SELECTED = {
    "ar_qe_arabic_moyassar",
    "ar_qe_arabic_mokhtasar",
    "ar_qe_arabic_yaseer",
    "ar_qe_arabic_nafahat",
    "en_qe_english_saheeh",
    "en_qe_english_rwwad",
}

def get(url, timeout=90):
    request = urllib.request.Request(url, headers={"User-Agent": "QuranHub-Offline-Builder/1.0"})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        if response.status != 200:
            raise RuntimeError(f"Download failed ({response.status}): {url}")
        return response.read()

def write_atomic(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(dir=str(path.parent), prefix=path.name + ".")
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(data)
        os.replace(temp_name, path)
    finally:
        if os.path.exists(temp_name):
            os.unlink(temp_name)

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    EDITIONS_OUT.mkdir(parents=True, exist_ok=True)

    # Bundle the icon font used throughout the UI so the Android app does not
    # depend on Google Fonts, cdnjs, or any runtime CSS/font requests.
    fontawesome_css = get(FONTAWESOME_BASE + "/css/all.min.css")
    css_text = fontawesome_css.decode("utf-8")
    css_dir = ROOT / "android" / "app" / "src" / "main" / "assets" / "vendor" / "fontawesome" / "css"
    fonts_dir = ROOT / "android" / "app" / "src" / "main" / "assets" / "vendor" / "fontawesome" / "webfonts"
    write_atomic(css_dir / "all.min.css", fontawesome_css)
    font_files = set()
    for reference in __import__("re").findall(r"url\(([^)]+)\)", css_text):
        path = reference.strip().strip(chr(34) + chr(39)).split("?", 1)[0]
        if path.startswith("../webfonts/"):
            font_files.add(path.rsplit("/", 1)[-1])
    if not font_files:
        raise RuntimeError("Font Awesome CSS did not contain expected webfont references")
    for font_file in sorted(font_files):
        write_atomic(fonts_dir / font_file, get(FONTAWESOME_BASE + "/webfonts/" + font_file))
    print(f"Bundled Font Awesome CSS and {len(font_files)} webfonts")

    quran_bytes = get(QURAN_URL)
    quran = json.loads(quran_bytes)
    surahs = quran.get("surahs", [])
    ayah_count = sum(len(s.get("ayahs", [])) for s in surahs)
    if len(surahs) != 114 or ayah_count != 6236:
        raise RuntimeError(f"Quran corpus validation failed: {len(surahs)} surahs, {ayah_count} ayahs")
    write_atomic(OUT / "quran-core.json", quran_bytes)

    catalog = json.loads(get(CATALOG_URL))
    editions = {edition["id"]: edition for edition in catalog.get("editions", [])}
    missing = SELECTED - editions.keys()
    if missing:
        raise RuntimeError("Required QuranEnc editions missing from catalogue: " + ", ".join(sorted(missing)))

    bundled = []
    for edition_id in sorted(SELECTED):
        edition = editions[edition_id]
        if not edition.get("enabled") or not edition.get("urls"):
            raise RuntimeError(f"Edition is not enabled or has no package URL: {edition_id}")
        compressed = None
        last_error = None
        for url in edition["urls"]:
            try:
                pinned_url = url.replace("/main/", "/d551c28c101b535b6274c8bf0093fefdc820684f/")
                compressed = get(pinned_url)
                break
            except Exception as error:
                last_error = error
        if compressed is None:
            raise RuntimeError(f"Could not fetch {edition_id}: {last_error}")
        if len(compressed) != edition["sizeBytes"]:
            raise RuntimeError(f"Compressed size mismatch for {edition_id}")
        digest = hashlib.sha256(compressed).hexdigest()
        if digest != edition["sha256"]:
            raise RuntimeError(f"SHA-256 mismatch for {edition_id}")
        raw = gzip.decompress(compressed)
        if len(raw) != edition["uncompressedBytes"]:
            raise RuntimeError(f"Uncompressed size mismatch for {edition_id}")
        package = json.loads(raw)
        verses = package.get("verses", {})
        if len(verses) != 114:
            raise RuntimeError(f"Edition {edition_id} does not contain all 114 surahs")
        count = sum(len(chapter) for chapter in verses.values())
        if count != 6236:
            raise RuntimeError(f"Edition {edition_id} contains {count} verse records, expected 6236")
        output_name = edition_id + ".json"
        write_atomic(EDITIONS_OUT / output_name, raw)
        bundled.append({
            "id": edition_id,
            "name": edition["name"],
            "author": edition.get("author", ""),
            "language": edition.get("language", ""),
            "isTafsir": bool(edition.get("isTafsir")),
            "source": edition.get("source", "QuranEnc.com"),
            "sourceUrl": edition.get("sourceUrl", ""),
            "version": edition.get("version", ""),
            "transcript": edition.get("transcript", ""),
            "policyUrl": edition.get("policyUrl", ""),
            "file": "editions/" + output_name,
            "sha256": hashlib.sha256(raw).hexdigest(),
            "verseCount": count,
        })
        print(f"Validated {edition_id}: {count} verses, {len(raw):,} bytes")

    hadith_data = json.loads(get(HADEETHENC_NARRATIONS_URL))
    categories_data = json.loads(get(HADEETHENC_CATEGORIES_URL))
    narrations = hadith_data.get("narrations", [])
    categories = categories_data.get("tree", [])
    if len(narrations) != 2328 or len(categories) != 452:
        raise RuntimeError(f"HadeethEnc validation failed: {len(narrations)} narrations, {len(categories)} categories")
    for narration in narrations:
        if not narration.get("arabic", {}).get("body") or not narration.get("english", {}).get("body"):
            raise RuntimeError("HadeethEnc narration is missing Arabic or English text")
    hadith_bytes = json.dumps(hadith_data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    category_bytes = json.dumps(categories_data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    write_atomic(OUT / "hadeethenc-narrations.json", hadith_bytes)
    write_atomic(OUT / "hadeethenc-categories.json", category_bytes)
    print(f"Validated HadeethEnc: {len(narrations):,} narrations, {len(categories)} categories")

    manifest = {
        "schemaVersion": 1,
        "quran": {
            "file": "quran-core.json",
            "source": "Tanzil Quran Text via Quran Core Dataset",
            "license": "CC BY 3.0 (Tanzil text) / CC BY 4.0 (dataset structure)",
            "surahs": 114,
            "verses": 6236,
            "sha256": hashlib.sha256(quran_bytes).hexdigest(),
        },
        "editions": bundled,
        "hadith": {
            "source": "HadeethEnc.com",
            "sourceUrl": "https://hadeethenc.com/",
            "dataSourceRepository": "https://github.com/TheAbubakrAbu/Hadith-JSON-Engine",
            "narrationsFile": "hadeethenc-narrations.json",
            "categoriesFile": "hadeethenc-categories.json",
            "narrations": len(narrations),
            "categories": len(categories),
            "reuseConditions": "Reproduce the text without modification, addition or deletion, and show HadeethEnc.com credit on every screen displaying its content."
        },
        "limitations": [
            "The bundled HadeethEnc encyclopedia is a curated 2,328-narration resource, not the complete text of every canonical Hadith collection.",
            "Audio recitations are downloaded only when the user chooses a reciter and requests playback/download.",
            "The Seerah overview currently in the app is a short introduction, not a complete scholarly biography."
        ]
    }
    write_atomic(OUT / "manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2).encode("utf-8"))
    attribution = """QURANHUB OFFLINE CONTENT ATTRIBUTION

QURAN ARABIC TEXT
Tanzil Quran Text (Uthmani, Version 1.1)
Copyright (C) 2007-2024 Tanzil Project
License: Creative Commons Attribution 3.0
Source: https://tanzil.net/
Permission is granted to copy and distribute verbatim copies. The text must not be changed.
This copyright notice must be included in copies and substantial derivatives.
Updates: https://tanzil.net/updates/

QURAN DATASET STRUCTURE
Quran Core Dataset by Mirza Iqbal
License: CC BY 4.0
Source: https://github.com/mjmirza/quran-dataset
The Arabic text remains subject to the Tanzil attribution and no-modification conditions above.

TAFSIR AND TRANSLATIONS
Source: QuranEnc.com
Official source: https://quranenc.com/
Reuse/policy information: https://quranenc.com/en/home/api/
Each edition's author, version, source URL, and source transcript are preserved in offline/manifest.json.
The QuranEnc content is not relicensed as MIT, public domain, or CC0. Preserve source wording, footnotes, attribution, and version; do not imply official endorsement.

HADEETHENC HADITH ENCYCLOPEDIA
Source: HadeethEnc.com (https://hadeethenc.com/)
Reuse conditions: preserve the original text without modification, addition or deletion, and visibly credit HadeethEnc.com on every screen displaying the content.
Data packaging source: https://github.com/TheAbubakrAbu/Hadith-JSON-Engine
The MIT licence of the tooling does not license unrelated scraped Sunnah.com translations. Only the separate HadeethEnc corpus is bundled here under its own reuse conditions.

ICON FONT
Font Awesome Free 6.5.1
CSS: MIT License · Fonts: SIL OFL 1.1 / CC BY 4.0 as applicable
Source: https://fontawesome.com/license/free
Bundled locally so the Android APK makes no runtime CDN font requests.
"""
    write_atomic(OUT / "ATTRIBUTION.txt", attribution.encode("utf-8"))
    print(f"Offline Quran library built: 114 surahs, 6,236 ayahs, {len(bundled)} QuranEnc editions")

if __name__ == "__main__":
    main()
