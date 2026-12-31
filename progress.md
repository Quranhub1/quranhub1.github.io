# QuranHub Development Progress

## 2026-12-31 — Android reciter playback repair

- Inspected the Android WebView playback configuration, JavaScript audio loading pipeline, native download bridge, local MP3 lookup, and offline-audio request handler.
- Identified a deterministic playback-policy conflict: the Android WebView required a fresh user gesture, while reciter playback is started only after asynchronous API lookup/download and local-file resolution. WebView can reject that delayed `HTMLMediaElement.play()` call as autoplay even though the user initiated the original Play action.
- Updated `MainActivity.java` so WebView permits programmatic media start after the user's explicit in-app playback action. This does not add page-load autoplay; playback still requires the app's Play action.
- Existing native file validation, persistent audio index, offline URL routing, and range-aware file serving remain in place.
- Pending verification: Android APK build, workflow result, and physical-device playback/offline tests. A successful CI build does not replace testing on the target Vivo Y93 / Android WebView version.

- GitHub Actions Android build #308 completed successfully on commit `759d2ef5bee6a5acf4eaa109e05b3e7f6b623148`; APK artifact `QuranHub-Android-7-plus` uploaded (34,957,703 bytes). Physical-device ADB and playback verification is the next step; do not mark playback fixed on-device until tested.


## 2026-12-31 — Offline audio request routing repair

- Vivo Y93 logcat confirmed that playback repeatedly requests the app-local URL `/offline-audio/audio_7_1.mp3`, but the service worker's `event.respondWith(fetch(request))` rejects because the appassets origin is a virtual WebView origin, not a network server.
- Changed the service worker to leave protected offline-audio requests unhandled so Android's native ServiceWorkerClientCompat can route them to the app-private MP3 file handler; audio remains excluded from Cache Storage so byte-range seeking is preserved.
- Added focused `QuranHubAudio` logcat events for native service-worker audio requests and MP3 serving/failure, enabling device-level verification.
- Pending: CI Android build and repeat playback test on the Vivo Y93. Do not mark the issue resolved until the device confirms MP3 serving and audible playback.
