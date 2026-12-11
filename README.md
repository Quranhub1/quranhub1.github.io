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

### Offline-content status

The local Android shell and previously downloaded reciter audio work offline. The current Quran translation, tafsir, and hadith screens still use their existing content APIs; the service worker caches successful responses after they have been requested, but a clean installation does **not yet contain the complete Quran text, translations, tafsir, or hadith library**. Those datasets must be bundled into `offline-content/` after their redistribution terms and source attribution are verified. The Android Gradle build copies that directory into the APK when it exists.

## Android compatibility

- **Minimum Android version:** Android 7.0 (Nougat), API 24.
- **Application ID:** `com.quranhub.app`
- **Current version:** `1.1.1` (offline-first packaging work in PR; not yet merged)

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
├── .github/
│   └── workflows/
│       └── android-apk.yml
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

## Notes for contributors

- Keep the website's PWA manifest and service worker in sync with any changes to the site.
- Increment the service worker cache version when cached assets change.
- Test website changes in a browser and test Android changes on real devices.
- Do not commit signing keys, passwords, or other secrets to the repository.

## License

No license is specified in this repository yet. Unless a license is added, the source remains subject to the default copyright rules; permission to reuse or redistribute it should not be assumed.
