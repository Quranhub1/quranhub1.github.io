# Offline content sources and licences

This document records the third-party text resources included by the Android APK build. QuranHub does not claim ownership of these texts.

## Arabic Quran text

- Source: Tanzil Project, Uthmani Quran Text 1.1.
- Publisher download page: https://tanzil.net/download/
- Text licence: https://tanzil.net/docs/Text_License
- Updates: https://tanzil.net/updates/
- Terms: verbatim copying and distribution are permitted for use in applications; changing the text is not permitted. Credit Tanzil Project, link to tanzil.net, and retain the complete copyright and licence notice.
- Build integrity: the original text file is copied without rewriting and checked against SHA-256 `ac0724796cbbda0f4801470fbbd11d0f3c5802067bae0493466d0128b0c667af`.
- The APK includes `TANZIL-LICENSE.txt` alongside the unchanged source text.

## Quran meanings and tafsir editions

- Publisher: QuranEnc.com.
- Official reuse policy: https://quranenc.com/en/home/api/
- Policy details: https://github.com/IslamHouse-API/multilingual-quran-hadith-islamic-content-database-api-hub
- Build catalogue: https://github.com/m-alhamry/Quran-text-assets
- The Android build pins the reviewed catalogue by Git blob hash, then downloads each enabled package from its immutable version/hash URL.
- The build verifies each compressed package SHA-256, uncompressed byte length, source/edition identity, and all 6,236 verse entries across 114 surahs before packaging.
- Current package set: 32 editions — 25 translation editions and 7 tafsir editions in 19 languages. Exact author, publisher, edition title, version, source URL, and transcript metadata are retained in `offline-content/quranenc/manifest.json` inside the APK.
- Conditions: preserve the original content without additions, deletions, or changes; credit QuranEnc.com and the translator/publisher; keep version and transcript information; update the content when the source issues a newer version; and do not place inappropriate advertising next to Quran meanings.
- The repository's code licence does not relicense any third-party content.

## Hadith Encyclopedia and Seerah topic

- Source: HadeethEnc.com (Hadith Encyclopedia), prepared under the supervision of the Dawah and Guidance Association and the Association for Serving Islamic Content in Languages.
- Publisher site: https://hadeethenc.com/
- Reuse policy: the source permits reuse provided that the original content is not modified, added to, or deleted from, and HadeethEnc.com is clearly credited wherever its content is displayed.
- Upstream corpus provenance and source conditions: https://github.com/TheAbubakrAbu/Hadith-JSON-Engine/blob/main/CREDITS.md and https://github.com/TheAbubakrAbu/Hadith-JSON-Engine/blob/main/docs/05-hadeethenc.md
- The Android build pins the original narration and category files by their Git blob hashes, validates 2,328 unique narrations and 452 categories, checks every category reference, and copies both JSON files byte-for-byte.
- The corpus contains Arabic and English narration text, explanations, benefits, grades, attributions, and references. The app displays the HadeethEnc source credit alongside every result/detail view.
- The Seerah & History root topic is included as a curated set of narrations; it is not a complete chronological Seerah book.
- This is an encyclopedia corpus, not a full offline copy of all canonical hadith collections. QuranHub does not claim ownership of the underlying content.

## Reciter audio

- Reciter audio is not prepackaged. The user chooses and downloads recordings in the app.
- Downloaded audio remains in app-managed local storage and is separated by reciter and surah. See the source provider terms before adding new audio providers.

## Not yet bundled

Complete canonical hadith collections, a full scholarly Seerah book, fiqh manuals, dua/adhkar, prayer guides, and other Islamic reference libraries are not yet included as complete offline datasets. The bundled HadeethEnc encyclopedia is a curated 2,328-narration reference corpus, not a replacement for the complete canonical collections. Each additional dataset requires its own verified source, exact edition/version metadata, redistribution permission, attribution, and integrity checks.

Do not remove or weaken source notices, integrity checks, or update obligations when changing the offline-content pipeline.
