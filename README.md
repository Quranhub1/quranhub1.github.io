# QuranHub

QuranHub is a Quran resources website, installable web app, and Android application.

**Website:** https://quranhub1.github.io/

## Current application behavior

- The Android APK packages the same website shell and branding as local app assets. The main interface can therefore open without first downloading the website.
- Android uses AndroidX WebKit's asset loader and service-worker request handling.
- Website/PWA installation pre-caches the application shell, manifest, and app icons.
- Quran/translation/Tafsir/Hadith endpoints are cached as they are successfully opened while online. Content that has never been loaded is not yet guaranteed to be available offline.
- Reciter audio is selected on demand. The player first checks its IndexedDB store, downloads the selected reciter's complete Surah when online, verifies the saved blob, and reuses it for later playback.
- External page navigation is blocked in the Android WebView. QuranHub pages remain in-app.
- Android back navigation returns to the previous in-app page.

## Offline-content status

**The packaged Android shell is offline-capable; the complete Islamic reference library is not yet bundled.**

The current repository does not yet contain a verified, licensed offline corpus for the full Quran text, translations, verse-by-verse Tafsir, Hadith collections, and detailed Seerah. API responses are cached opportunistically after use, which is different from shipping all reference content inside the APK. Do not treat the app as fully offline for those reference sections until those datasets have been packaged and tested.

Reciter audio is intentionally excluded from the initial APK because it is large and user-selectable. A downloaded recitation is retained locally in IndexedDB when the browser grants storage.

## Android compatibility

- **Minimum Android version:** Android 7.0 (Nougat), API 24.
- **Application ID:** `com.quranhub.app`
- **Version:** `1.1.0`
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
