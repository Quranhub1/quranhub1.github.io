# QuranHub

QuranHub is a Quran resources website and installable web app, with an Android application wrapper for devices running Android 7.0 (API 24) and newer.

**Website:** https://quranhub1.github.io/

## Features

- Access QuranHub through the website or the Android app.
- Progressive Web App (PWA) support for compatible browsers.
- Android app built with a native Android WebView that serves the first-party website files bundled inside the APK using AndroidX WebViewAssetLoader.
- The app shell and launcher branding are available without contacting GitHub Pages.
- Reciter recordings are stored persistently in IndexedDB, keyed by reciter and Surah, and reused on later playback.
- The in-app Audio Downloads library lists saved recordings, reports their stored size, supports deletion, and can download all 114 Surahs for the selected reciter.
- External page navigation is blocked so QuranHub stays inside the app.
- Android back navigation returns to the previous page in the app.

## Search visibility

The public homepage uses the canonical GitHub Pages URL, descriptive title and summary metadata, Open Graph and Twitter sharing metadata, and structured data for the publisher, website, and web application. `robots.txt` permits crawling and points to the XML sitemap. The sitemap currently lists the homepage because Quran reading views are application states rather than separate crawlable URLs.

The deployable `index.html` is generated from `index.template.html` and the independently editable `components/` files. The page builder minifies generated HTML and JSON-LD while preserving executable scripts and styles. Edit the source components and template, then run:

```bash
python scripts/build_pages.py
python scripts/build_pages.py --check
```

### Offline-content status

The Android build now downloads and verifies the Tanzil Uthmani 1.1 text, the pinned QuranEnc.com content catalogue, and the pinned HadeethEnc corpus during APK assembly. It packages the full 6,236-verse Arabic text, all 32 enabled QuranEnc editions (25 translation editions and 7 tafsir editions across 19 languages), and their source metadata into the APK. Every QuranEnc package is checked against its published compressed SHA-256, uncompressed byte count, edition metadata, and complete 114-surah / 6,236-verse structure before it is included. The catalogue itself is pinned by its Git blob hash. The Arabic Tanzil file is kept verbatim and checked against its published SHA-256.

The reader loads Arabic Quran text, translations, and tafsir from those bundled files without an API request. Users can switch between all bundled translation and tafsir editions from the in-app selectors. QuranEnc text and footnotes are preserved, source attribution and edition versions are displayed, and the Tanzil reader links to its source and licence. The Hadith section now includes 2,328 Arabic/English HadeethEnc narrations, with explanations, benefits, grades, references and 452 topic categories. Offline topic shortcuts include Seerah & History, jurisprudence, prayer, fasting, Hajj and Umrah, supplications and remembrance, and morning/evening dhikr. HadeethEnc source credit is shown alongside the displayed narrations. The build fails closed if any pinned source hash, package checksum, edition identity, category reference, or verse coverage check changes.

**Remaining offline-content work:** the Hadith section still uses its existing network search API, and the Seerah screen is still a short built-in overview rather than a complete offline biography library. Fiqh, dua, adhkar, prayer guides, and other Islamic reference collections also need separately sourced, licensed, versioned content packages. Do not describe those sections as fully offline until their complete datasets are bundled and verified.

## In-app updates

The Android wrapper has a verified web-asset updater. It checks `app-update.json` when the app starts with an internet connection, displays an in-app update notice when a newer web bundle is published, downloads the listed first-party assets into a staging directory, verifies each SHA-256 checksum, and activates the new bundle without replacing the APK. Saved reciter audio is stored separately and is not deleted by web updates.

The `Publish QuranHub in-app web updates` workflow rebuilds the generated homepage, increments the web bundle patch version, recalculates the checksums, and publishes the update manifest after website, component, CSS, JavaScript, service-worker, manifest, or icon changes.

**A one-time APK installation is required** to install the native updater on devices running older builds. Future changes to HTML, CSS, JavaScript and other assets included in the update manifest can be delivered through the in-app prompt. Changes to Java/Kotlin code, Android permissions, native libraries, or other APK-level components still require an Android package update. The updater does not silently install APKs.

## Android compatibility

- **Minimum Android version:** Android 7.0 (Nougat), API 24.
- **Application ID:** `com.quranhub.app`
- **Current version:** `1.2.0` (offline-first packaging work in PR; not yet merged)

The Android app now loads the first-party web interface from assets bundled in the APK. Some study-content features still require a first online fetch and are not yet included as a complete offline content pack. Compatibility should be tested on physical devices, including the Android versions targeted for release.

## Get the Android APK

GitHub Actions builds a debug APK when changes are pushed to the Android project or when the workflow is run manually.

1. Open [Android APK workflow](https://github.com/Quranhub1/quranhub1.github.io/actions/workflows/android-apk.yml).
2. Select the latest successful workflow run.
3. Find the **Artifacts** section near the bottom of the run page.
4. Download **QuranHub-Android-7-plus** and extract the APK.
5. Transfer the APK to the Android device and install it. You may need to allow installation from the source used to open the APK.

The workflow currently produces a **debug-signed APK for testing and sideloading**. It is not a Play Store release build.

## Build locally

Open the `android/` directory in Android Studio and allow Gradle to sync. Alternatively, with JDK 17 and Gradle 8.9 available, run from the repository root:

```bash
gradle -p android assembleDebug
```

The debug APK is generated at:

```
android/app/build/outputs/apk/debug/app-debug.apk
```

## Project structure

```
.
├── index.html                 # Generated deployable page
├── index.template.html        # Page shell and component includes
├── components/                # Header, hero, reader, player, library, footer
├── css/styles.css
├── js/
│   ├── core.js
│   ├── quran.js
│   ├── libraries.js
│   ├── audio.js
│   └── app.js
├── android/
├── scripts/
│   ├── build_pages.py
│   └── validate_inline_js.py
└── sw.js
```

Edit a page fragment in `components/`, then run `python scripts/build_pages.py` to regenerate `index.html`. The Android packaging task copies the generated page, stylesheet, JavaScript modules, icon, and verified offline content into the APK.

## Notes for contributors

- Keep the website's PWA manifest and service worker in sync with any changes to the site.
- Increment the service worker cache version when cached assets change.
- Test website changes in a browser and test Android changes on real devices.
- Do not commit signing keys, passwords, or other secrets to the repository.

## License

No license is specified in this repository yet. Unless a license is added, the source remains subject to the default copyright rules; permission to reuse or redistribute it should not be assumed.
