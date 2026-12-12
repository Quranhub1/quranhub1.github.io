# QuranHub

QuranHub is a Quran resources website, installable web app, and Android application.

**Website:** https://quranhub1.github.io/

## Current application behavior

- The Android APK packages the website shell, branding, and verified offline text library as local app assets.
- Android uses AndroidX WebKit's asset loader and service-worker request handling.
- Website/PWA installation pre-caches the application shell, manifest, and app icons.
- Quran text, translations, four Tafsir editions and the HadeethEnc encyclopedia are bundled in the Android APK.
- Reciter audio is selected on demand, downloaded to persistent Android app-private storage (or browser IndexedDB on the PWA), and reused for later offline playback.
- External page navigation is blocked in the Android WebView. QuranHub pages remain in-app.
- Android back navigation returns to the previous in-app page.

## Offline-content status

The Android build now creates a verified offline text library before packaging the APK. The build script pins its input repositories, checks the Quran corpus structure, verifies the SHA-256 and byte lengths of QuranEnc edition packages, and checks the HadeethEnc record counts before copying data into Android assets.

Bundled in the Android APK:
- Complete Arabic Quran text: 114 surahs and 6,236 ayahs, based on Tanzil text and Quran Core metadata.
- Four complete Arabic Tafsir editions: Al-Muyassar, Al-Mukhtasar, Al-Yaseer, and An-Nafahat.
- Two complete English meanings editions from QuranEnc: Noor/Saheeh International and Rowwad.
- HadeethEnc's curated offline encyclopedia: 2,328 Arabic/English narrations across 452 categories, including explanations, benefits, grades, and references.
- The app's introductory Seerah content. The HadeethEnc Seerah and History topic contains 229 associated narrations.

HadeethEnc text is shown with source credit on every narration. Its reuse conditions prohibit modifying the original content. QuranEnc source author, version, transcript and attribution data are retained in the generated offline manifest. Tanzil attribution and its no-modification condition are included in offline/ATTRIBUTION.txt.

This is a substantial offline reference library, but it is not a claim that every classical Hadith collection or every Islamic book ever published is bundled. The HadeethEnc dataset is a curated encyclopedia, not the complete text of all nine canonical Hadith collections. The Seerah overview is introductory rather than a complete scholarly biography.

Reciter audio is deliberately user-selected and is not placed in the APK. In the Android app, audio is downloaded through the native Android bridge into persistent app-private storage, then made available to the player offline. The website/PWA uses browser downloads and IndexedDB; cross-origin audio hosts may restrict browser-side saving, in which case the UI identifies streaming as not saved offline.

## Android compatibility

- **Minimum Android version:** Android 7.0 (Nougat), API 24.
- **Application ID:** `com.quranhub.app`
- **Version:** `1.2.0`
- **Build output:** debug-signed APK for testing and sideloading.

## Build and obtain the APK

GitHub Actions builds a debug APK when changes are pushed to the Android project or when the workflow is run manually.

1. Open [Android APK workflow](https://github.com/Quranhub1/quranhub1.github.io/actions/workflows/android-apk.yml).
2. Select the latest successful workflow run.
3. Download the **QuranHub-Android-7-plus** artifact.
4. Extract and install the APK on the Android device. Allow installation from the source used to open the APK if Android requests it.

The Gradle build copies the root website files into Android assets before packaging, so the APK uses the current website source rather than a separately maintained HTML copy.

## Build locally

With JDK 17 and Gradle 8.9 available:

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
├── .github/workflows/android-apk.yml
├── android/
│   ├── app/
│   │   ├── build.gradle
│   │   └── src/main/
│   │       ├── AndroidManifest.xml
│   │       └── java/com/quranhub/app/MainActivity.java
│   ├── build.gradle
│   ├── gradle.properties
│   └── settings.gradle
├── index.html
├── manifest.json
└── sw.js
```

## Contributor notes

- Keep the website's PWA manifest and service worker in sync with changes to the site.
- Increment service-worker cache versions when cached assets change.
- The Android build copies `index.html`, `sw.js`, `manifest.json`, and both PNG icons into app assets.
- Verify online and offline behavior in a browser and on physical Android devices.
- Do not commit signing keys, passwords, or other secrets.

## License

No license is specified in this repository. Unless a license is added, the source remains subject to default copyright rules; permission to reuse or redistribute it should not be assumed.
