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
CATALOG_URL = "https://raw.githubusercontent.com/m-alhamry/Quran-text-assets/main/api/v1/catalog.json"
QURAN_URL = "https://raw.githubusercontent.com/mjmirza/quran-dataset/main/data/quran.json"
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
                compressed = get(url)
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
        "limitations": [
            "Hadith collections are not bundled until a source grants redistribution rights for the underlying texts.",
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

Hadith content is deliberately not included in this bundle because the candidate aggregated datasets did not provide sufficient explicit rights for the underlying source texts. A repository's software licence does not automatically license scraped source material.
"""
    write_atomic(OUT / "ATTRIBUTION.txt", attribution.encode("utf-8"))
    print(f"Offline Quran library built: 114 surahs, 6,236 ayahs, {len(bundled)} QuranEnc editions")

if __name__ == "__main__":
    main()
