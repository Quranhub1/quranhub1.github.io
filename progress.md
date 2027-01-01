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

## 2026-12-31 — Vivo Y93 playback test: native file serving confirmed, decoding unresolved

- Installed build #310 and tested saved Surah recordings on the Vivo Y93. The native handler successfully opened local MP3s and returned byte-range responses for files including `audio_3_1.mp3`, `audio_3_114.mp3`, and `audio_10_114.mp3`.
- Playback remains silent and Chromium reports an HTML media element error. The logs show repeated requests for the same near-end byte offsets, so successful file opening alone does not establish that the MP3 response is being consumed or decoded correctly.
- The previous logcat filter selected only informational Chromium messages and omitted warning/error output. Next diagnostic must capture Chromium verbose output to expose `MediaError.code`, the detailed `loadAndPlay` failure record, and any response/decode errors before changing the range-serving implementation.
- Status: unresolved; do not mark reciter playback fixed until the device produces audible audio.


## 2026-12-31 — Detailed WebView media error instrumentation

- Reviewed the full native offline-audio response implementation and confirmed that it already parses Range requests, returns HTTP 206 with Content-Range and Content-Length, and streams only the requested byte interval. The earlier hypothesis that it always returned 200 was incorrect.
- Updated the JavaScript media-element error logger to print the numeric MediaError code, message, networkState, readyState, and current source URL as plain text so Android logcat can expose the actual failure rather than `[object MediaError]`.
- Pending: build the diagnostic APK and capture the expanded media error from the Vivo Y93 before changing MP3 decoding or storage behavior.

## 2026-12-31 — Diagnostic APK build requested

- Confirmed the repository's current `js/audio.js` contains detailed WebView media diagnostics (`MediaError.code`, message, `networkState`, `readyState`, and `currentSrc`). The prior installed build still emitted the old generic `[object MediaError]` message, so it did not include this instrumentation.
- Triggered a fresh repository push by recording this verification step; use the resulting Android CI artifact for the next Vivo Y93 test.
- Playback remains unresolved until the detailed error is captured and audible output is verified.

## 2026-12-31 — CI trigger verification

- Committed the diagnostic-build tracking update as `cefb2a28ff5c2d2bbb9d4ac945319b40939f2511`.
- Queried GitHub Actions for a `push` run associated with that exact commit; no workflow run was returned. Therefore no new diagnostic APK is confirmed available from this commit yet, and the previous build #310 must not be treated as containing the latest JavaScript diagnostics.
- Playback remains unresolved. Next required step is to identify/enable the Android workflow trigger or build the current source, then capture the numeric WebView MediaError on the Vivo Y93.

## 2026-12-31 — Android diagnostic build #311 located

- Corrected the earlier CI lookup: the Android source commit `cd4d1e4f198c4a1e7208b7488e7913814b92f86a` has a successful Android workflow run #311 (`52982479577`). The previous empty result was for a documentation-only commit and did not establish that CI had failed.
- Confirmed the `QuranHub-Android-7-plus` artifact exists, is not expired, and is approximately 34.96 MB (artifact ID `18337620580`). It contains the diagnostic source committed with the Android build.
- Next: install build #311 over the existing app on the Vivo Y93, reproduce playback, and capture the numeric Chromium MediaError plus native `QuranHubAudio` response logs. Keep existing app data intact. Playback is still not verified as fixed.


## 2026-12-31 — Vivo Y93 build #311 retest: playback still failing

- User installed the diagnostic APK successfully and reproduced playback on saved files including `audio_3_1.mp3` and `audio_3_114.mp3`. Native logs show repeated range requests concentrated near the end of each file, with no audible playback reported.
- The supplied post-install log does not include the expected expanded `MediaError.code` / `loadAndPlay` diagnostic, so the exact WebView failure is still unknown. The next highest-value test is the in-app **Audio health** panel: run **Scan files** and **Test current Surah**, then capture its JSON output.
- The same log shows service-worker installation failing at `cache.addAll(PRECACHE_URLS)`. This is a separate shell precache failure; identify the failing URL and make precaching resilient so one missing asset cannot abort service-worker installation.
- Playback remains unresolved. Do not mark the audio fix complete until a saved MP3 plays audibly and seeking works on the Vivo Y93.


## 2026-12-31 — WebView MP3 demuxer failure isolated; transport fallback implemented

- The latest Vivo Y93 log from build #311 exposes the exact media error: `MediaError.code=2`, `PIPELINE_ERROR_READ: FFmpegDemuxer: data source error`, with `networkState=1` and `readyState=2`. This is a read/transport failure, not proof of an unsupported MP3 codec.
- The device repeatedly requests byte ranges near the end of each saved MP3, then the demuxer fails. Replaced the custom HTTP 206/range stream with a standards-compatible full-file HTTP 200 response that ignores Range and advertises `Accept-Ranges: none`. This prioritizes reliable decoding; byte-range seeking is temporarily disabled pending a verified transport implementation.
- Changed service-worker shell precaching from one all-or-nothing `cache.addAll()` to individually guarded cache additions. A missing asset is logged with its URL but no longer aborts installation of the entire worker.
- Pending: Android CI build and Vivo Y93 verification. Confirm audible playback first; then separately test seeking and offline shell caching. Do not mark the issue resolved until those tests pass.


## 2026-12-31 — Restore complete MP3 playback and seeking semantics

- Rejected the temporary workaround that ignored Range requests and advertised `Accept-Ranges: none`; it would compromise seeking and is not an acceptable final fix.
- Replaced it with explicit single-range parsing for normal, open-ended, and suffix byte ranges. Responses now return HTTP 206 with exact `Content-Range`, `Content-Length`, and a stream bounded to the requested byte interval; requests without Range receive HTTP 200 with the full file.
- Added per-response diagnostics recording status, requested range, start/end offsets, file size, and exact response-body length. This will reveal whether the Vivo WebView receives the complete tail range it requests for MP3 metadata probing.
- Kept the service-worker precache resilience repair.
- Verification required: build the Android APK, test downloaded MP3 playback and seeking on Vivo Y93, and confirm the demuxer no longer raises `PIPELINE_ERROR_READ`. This remains unverified until audible device playback succeeds.


## 2026-12-31 — Deliver Android audio repair as a small in-app patch

- Changed the Android saved-audio playback path in `js/audio.js` to fetch the already-downloaded local MP3 through the existing WebView URL handler, convert it to an in-memory `audio/mpeg` Blob, and play a local object URL.
- This bypasses Chromium's failing HTTP byte-range probing against the custom `appassets.androidplatform.net/offline-audio/` media URL. Seeking is handled against the local Blob, and no reciter MP3 is downloaded again.
- Applied the same route both when opening an already-saved MP3 and immediately after a new native download completes.
- Reduced the OTA update manifest to the single changed file, `js/audio.js`, with its SHA-256 integrity hash. Target patch version: `1.3.36`; this is intended for the existing installed APK's native web updater.
- Verification required: confirm the installed APK checks for update 1.3.36, downloads only the small JavaScript patch, then test audible playback, seeking, app restart, and offline playback on Vivo Y93. Do not mark the repair resolved until those device tests pass.


- Follow-up validation: corrected MIME-type regular-expression escaping in the OTA JavaScript patch and refreshed the manifest SHA-256 checksum. The update payload remains limited to `js/audio.js`.


- Final OTA packaging: manifest version `1.3.39` contains only `js/audio.js` (SHA-256 `67ec6c2b7ed38b37784beb94eba4c90ca667152a4b182578f64bc465c19ea5e7`). The installed app's updater will replace its web-update overlay with this single patch file; the APK and downloaded reciter MP3s are untouched.


## 2026-12-31 — Make audio volume controls visible and usable on mobile

- Root cause confirmed: the mobile media query in `css/styles.css` explicitly hid the entire volume control with `.audio-volume { display: none; }`.
- Removed the mobile hide behavior and added a full-width, touch-friendly volume row with a large mute/unmute button, clearly labelled slider, and live percentage readout.
- The slider now responds while dragging; icon, slider, percentage and accessible button label stay synchronized. Saved volume persists across restarts; a missing preference defaults to 100%, while an intentional saved mute setting remains respected.
- Packaged HTML, CSS and JavaScript changes as a small OTA update; no APK or reciter MP3 files are included.
- Pending Vivo Y93 verification: visible control, live volume adjustment, mute/unmute, and audible playback.


## 2026-12-31 — Harden Android offline MP3 download and validation

- Updated the native downloader to explicitly request identity-encoded audio, disable URLConnection caching, and reject non-audio content types or unexpected content encodings before saving a response.
- Replaced the weak “find one MPEG sync word in the first 256 KB” check with a frame-by-frame MP3 stream validator. It checks MPEG version/layer consistency, bitrate/sample-rate fields, frame boundaries, truncation, and the optional ID3v1 footer. Previously saved files that only passed the weak header check will now be rejected and downloaded again.
- Downloads still use a temporary part file, verify the received byte count when Content-Length is supplied, sync to disk, and only then rename into the offline library.
- Android source commits: aa4c8464acf0d49852ce183e0ac40d992924e6ee and c9b73a7dae5d426c7e2003799030147ef3d118ed.
- Pending: confirm Android CI build success, install the resulting APK, download a fresh Surah, and verify audible playback and seeking on the Vivo Y93. Do not mark the corruption issue fixed until device playback is confirmed.


## 2026-12-31 — In-app MP3 integrity repair
- Added full MP3 frame-stream validation to the web audio player, including ID3v2/ID3v1 handling, frame-boundary checks, and consistent MPEG format checks.
- When an existing Android-saved MP3 fails validation, the app now removes that damaged local copy and its stale IndexedDB copy, then downloads the selected Surah again once.
- This repair is delivered through the existing checksummed in-app web updater; it does not require uninstalling or manually reinstalling the Android application.
- Android-native downloader hardening remains in the source/build pipeline, but the current in-app updater only replaces web assets. Do not claim native Java changes have reached installed devices until a compatible signed APK update channel exists.
- Automated Android build #323 succeeded for commit c9b73a7dae5d426c7e2003799030147ef3d118ed. Web update manifest publication and on-device playback verification are pending.

- Published the checksummed in-app web update manifest as version 1.3.43; it includes the updated `js/audio.js` SHA-256 and an update notice describing automatic damaged-MP3 replacement. The manifest publisher workflow succeeded.
- GitHub Actions' inline JavaScript validation passed for the repair commit. Android APK build #323 also passed for the native hardening source; the later build for the web repair is still running. No on-device playback test has been performed in this session.


## 2026-12-31 — Compact mobile Quran audio player
- Reworked the mobile playback bar into a slim, 66px mini-player with only previous, play/pause, next, progress and an expand control visible by default.
- Moved reciter selection, volume, playback modes, speed, diagnostics and close controls into the expanded panel, preserving touch-friendly volume controls.
- The mini-player remains fixed at the bottom while scrolling; mobile reading-area bottom padding is reduced in compact mode and increases when the full controls are expanded so text can still be scrolled clear of the player.
- Expanding/collapsing is accessible through an explicit button with updated labels and aria-expanded state. Desktop layout remains unchanged.
- Delivered as web assets for the existing in-app updater; no APK replacement, uninstall, or manual reinstall required. Pending CI validation and Vivo Y93 visual/readability verification.


## 2026-12-31 — Android background playback reliability

- Confirmed the existing Android integration had a MediaSession and playback notification, but no foreground media-playback service and no CPU partial wake lock. A notification alone does not protect WebView audio from Android/Vivo background process and CPU suspension.
- Added a dedicated, non-exported PlaybackKeepAliveService declared as a mediaPlayback foreground service. It posts the ongoing media notification, holds a partial CPU wake lock while recitation is playing/buffering, releases the lock on pause, and stops cleanly when playback is stopped.
- Connected the existing JavaScript playback-state bridge to start the service on active playback and pause/stop it when the HTML audio element changes state. The service is intentionally not stopped when the activity is dismissed from Recents.
- Added the required foreground-service and wake-lock manifest permissions. Existing package ID, version signing configuration, saved MP3 storage, audio index, and web updater are unchanged.
- DELIVERY LIMITATION: this is native Android code. The installed app's current in-app updater only replaces web assets and cannot add a Java service or manifest permissions. This requires a signed Android app update installed over the existing app (no uninstall; existing app data/audio are preserved when the signing key matches). Do not claim the current installed app has this protection until that native update is installed and tested.
- Pending: Android CI build, install-over-existing verification, screen-off/background playback test beyond 20 minutes, notification control test, pause/resume wake-lock release test, and Vivo battery-management configuration test. No claim of device verification yet.

- Prepared the native release as Android version 1.3.5 / versionCode 8 so it can be distinguished from the currently installed 1.3.4 / versionCode 7 package. The repository workflow currently produces a debug APK; an in-place Android update additionally requires the same signing certificate as the installed app, which is not yet established.

- Follow-up: passed the existing Android MediaSession token into the foreground service notification so the service-owned foreground notification retains the system media-session controls while the service is active.

- Android CI build #53021444901 completed successfully for the foreground-service implementation (source commit 18e23741109d3df9ec57c15d46d1351ced00c4fa). Artifact QuranHub-Android-7-plus (artifact ID 18353161568; 34,966,296 bytes) was uploaded. This confirms compilation and APK packaging only; no physical-device background-duration test or signing-certificate compatibility test has been performed.


## 2026-12-31 — Direct notification transport controls and Quran media classification

- Replaced notification action PendingIntents that launched MainActivity with explicit, non-exported broadcast actions. Play/Pause, Previous and Next now route through an in-process receiver to the existing WebView media-command bridge without bringing the QuranHub screen to the foreground. Tapping the notification body still opens the app as expected.
- Applied the same non-launching command routing to the foreground service notification, so both notification surfaces behave consistently.
- Added Android's standard audio app category and Quran recitation genre/queue metadata to the media session. Android has no universal Quran-specific application category; this identifies QuranHub as an audio app and exposes Quran recitation as its media genre/title metadata to compatible system surfaces.
- Bumped native Android package version to 1.3.6 / versionCode 9 for this native change. Package ID and app data location remain unchanged; existing installation/signature compatibility must still be verified before install-over-existing.
- Pending: Android CI build, physical-device tests for all notification actions with screen locked and app backgrounded, media-session metadata visibility in system UI/other compatible apps, and signing-certificate compatibility check. Build success alone will not prove the behavior on the Vivo device.


## 2026-12-31 — Switch Surah study sections without closing the reader

- Added a persistent section switcher to the study dialog while a Surah reader is open: Surah, Seerah, Hadith, Translation, Meaning and Tafsir.
- Selecting a section replaces the current study content directly; it no longer requires closing the current section or exiting the Surah first.
- The Surah tab returns to the same open Surah, and the selected section is visibly highlighted. The switcher is hidden outside the Surah-reading context so unrelated dialogs remain unchanged.
- Updated the shared overlay component and responsive horizontal navigation styling. These are web assets and are distributed through the existing checksummed in-app updater; saved audio and app data are not touched.
- Pending: generated page/manifest workflow validation and on-device navigation test across Seerah, Hadith, Translation, Meaning and Tafsir.


## 2026-12-31 — QuranHub Background Intelligence foundation (QBI)

- Added an invisible, local-first diagnostics module at `js/background-intelligence.js`; it records only coarse runtime, network, page-readiness, main-thread long-task and playback-failure events.
- Connected the audio player's definitive playback-failure path to QBI, retaining only numeric media state and Surah/reciter identifiers needed to group failures.
- QBI stores a bounded rolling event history (maximum 40 events, seven-day retention) on-device. It does not transmit telemetry, collect Quran text, store user-entered text, retain full URLs, or display a chatbot/UI to users.
- Loaded QBI before the audio module in the source HTML template. The generated homepage and checksummed in-app update manifest must be rebuilt/published by the existing web-update workflow; no native APK change is required for this stage.
- This is the diagnostic foundation, not yet an AI service. Remote analysis, authenticated developer-only access, retention controls, and any automated remediation remain unimplemented and must be designed before enabling external data transfer. No user-facing AI is planned.
- Pending validation: generated-page build, JavaScript syntax checks, updater workflow, and verification that QBI records events locally without disrupting audio playback or offline use.


## 2026-12-31 — Groq-backed QBI repository review workflow

- Added `scripts/qbi_review.py`, which calls Groq's OpenAI-compatible Chat Completions endpoint using the server-side `GROQ_API_KEY` GitHub Actions secret and the currently documented `openai/gpt-oss-120b` model.
- Added `.github/workflows/qbi-review.yml` with a manual trigger and weekly schedule. It reviews a bounded recent source diff and commits a dated Markdown report under `qbi-reports/`.
- Privacy filters restrict the reviewed paths, exclude Quran/religious-content and data directories, remove lines containing Arabic script, and redact common credential patterns. No device telemetry, user-entered content, Quran text, or runtime logs are sent to Groq.
- The first stage is read-only code review: it records findings in the repository but does not let the model modify application code, merge changes, or publish releases. Any automated code remediation remains gated behind separate validation and approval design.
- Secret value cannot be inspected through this connection. The workflow expects the repository Actions secret to be named exactly `GROQ_API_KEY`; a manual workflow run will confirm whether it exists and is valid.
- Pending: run the workflow, verify Groq authentication/model access, inspect the generated report, and check the commit/report path. No successful AI run is claimed yet.

- Added automatic QBI review triggers for pushes that change application source under `js/`, `android/`, `scripts/`, `components/`, or `css/`; the report-only commit under `qbi-reports/` does not match these paths, preventing a review loop.
- The workflow definition and repository progress entry are committed. The current Actions listing shows Pages deployment runs for the latest commits, but no QBI review run is yet confirmed; this GitHub connection cannot dispatch a workflow manually. The first matching source push or the manual **Run workflow** action will execute the Groq call.

## 2026-12-31 — Correct QBI delivery through the in-app updater

- Audited the generated production homepage and current in-app update manifest after the user reported that the background-intelligence changes were not visible.
- Confirmed the generated homepage referenced `/js/background-intelligence.js`, but `scripts/build_update_manifest.py` omitted that file from the checksummed OTA asset list. Existing installed Android apps could therefore receive the updated HTML without receiving the required QBI JavaScript module.
- Added `js/background-intelligence.js` to the OTA manifest asset generator so the next published update delivers the script and its SHA-256 integrity hash together with the homepage.
- The current QBI implementation remains local-only diagnostics plus a separate Groq repository code-review workflow. It is not yet a live telemetry-to-AI remediation service; no device telemetry is currently sent to Groq and no AI-generated fixes are automatically deployed.
- Pending: verify the web-update workflow publishes the corrected manifest, verify the manifest contains the QBI script and correct hash, and verify the QBI review workflow executes successfully on this source change. Device-side update installation and diagnostics behaviour still require on-device verification.

## 2026-12-31 — QBI report destination requirement

- Confirmed the required destination for QBI diagnostic and AI review reports is the GitHub repository itself, under the visible `qbi-reports/` directory; do not build a separate private dashboard or private developer-reporting portal.
- Reports should be readable by repository collaborators with normal repository access and retained as versioned repository files. Keep end-user-facing QBI controls and screens out of the app.
- The existing Groq review workflow is designed to commit its review output to `qbi-reports/`. This is not yet equivalent to live device diagnostics: the app currently stores runtime events locally and has no secure ingestion path into the repository.
- For live device reports, implement a server-side ingestion relay that validates, rate-limits, minimises and redacts diagnostic payloads before writing reports into `qbi-reports/`; never embed a GitHub write token or Groq API key in the Android APK or browser JavaScript.
- Preserve the agreed safety boundary: no Quran text, translations, tafsir, hadith content, user-entered text, personal identifiers, credentials or full URLs in diagnostic reports. AI-generated code changes must be tested and reviewed before publication.


## 2026-12-31 — Automatic damaged Surah audio detection and recovery

- Extended the in-app audio recovery path to validate cached IndexedDB MP3 files before reuse and validate freshly downloaded browser MP3s before saving or playback.
- Damaged browser-cache entries are removed automatically and fetched again. Native Android saved files continue to be checked by the native MP3 frame validator; invalid files are removed by the native downloader before it writes a clean replacement.
- Added bounded native download retries (two retries with backoff) for incomplete, invalid, or transiently failed downloads. After retries are exhausted, the player falls back to online streaming when a valid stream URL is available instead of presenting a raw storage exception.
- Added privacy-minimised QBI event codes for corrupted cache detection, download failures/retries, cache-write failures, streaming fallback and successful file verification. Only coarse Surah/reciter numeric IDs and byte counts are retained; no Quran text, URLs, or user content is recorded.
- Delivery is web-only for this stage through the checksummed in-app updater; existing saved audio and Android installation data are preserved. Native downloader retry behaviour is still bounded by the existing Android bridge and does not require a new APK.
- Pending: generated-page/manifest publication, JavaScript validation, and physical-device tests with a deliberately truncated/corrupted saved MP3 and an interrupted network download. Do not mark recovery as device-verified until those tests pass.


## 2026-12-31 — QBI audio recovery and repository reporting delivery

- Completed automatic MP3 integrity checks for existing IndexedDB audio and newly downloaded browser audio. Invalid cached copies are deleted before reuse; replacement downloads are revalidated before playback/storage.
- Added bounded retries for failed downloads: up to two retries on Android and one retry in browser-only mode, with backoff. Android's existing native downloader independently validates the complete MP3 frame stream and discards an invalid destination before writing the replacement. If recovery is exhausted, online streaming is attempted when a valid source URL is available.
- Added privacy-minimised QBI events for damaged cache detection, download failures/retries, cache write failures, streaming fallback and successful browser-file validation. No Quran text, user-entered content, credentials, or full URLs are recorded.
- Published the web repair through the existing updater as version 1.3.53. The manifest includes `js/audio.js` with SHA-256 `eac9852922528bb36d17c09fd629e379e40428c6e490f515e256ca21963f1d4e`. Web update workflow run #57 succeeded. Existing installed apps can receive this web-only change without uninstalling or replacing the APK; saved audio remains untouched unless an individual file fails integrity validation.
- Android build #352 succeeded for source commit `54cb0d98630ea4f3bd358a1cdd890f410fcfd2bd`; inline JavaScript validation and APK upload both passed. Artifact `QuranHub-Android-7-plus` (ID `18357354642`, 34,970,699 bytes) was uploaded. This is CI packaging evidence only, not a physical-device recovery test.
- Established the repository report categories under `qbi-reports/`: device diagnostics, AI code reviews, recurring errors and recommended fixes. The QBI workflow now writes fallback reports even when Groq is unavailable and rebases/retries Git pushes to avoid collisions with the web publisher.
- Verified QBI workflow run #6 (`53033201666`) completed successfully and committed `qbi-reports/2026-12-31-53033201666.md`. Groq returned HTTP 403 / provider edge code 1010 from the GitHub-hosted runner, so this run recorded an AI-review-unavailable report rather than inventing findings. The report is visible in the repository.
- LIVE DEVICE REPORTING LIMITATION: installed apps still retain runtime diagnostics locally. Automatic device-to-repository reporting is not enabled yet; it requires a deployed server-side ingestion relay and a repository-scoped GitHub write credential stored only as a server secret. No GitHub token or Groq key is embedded in the app. Do not describe live device telemetry as active until that relay is deployed and verified.
- Pending physical-device verification: corrupt/truncate one saved MP3, start its Surah, confirm automatic replacement download and audible playback; separately interrupt a download and verify retry/fallback behaviour. Do not mark recovery as device-verified until these tests pass.


## 2026-12-31 — QBI offline queue and automatic delivery client

- Reworked `js/background-intelligence.js` into a store-and-forward client: diagnostics remain in a bounded local queue while offline and are retained until the relay explicitly acknowledges receipt.
- Added automatic upload triggers when connectivity returns, when the app/page becomes visible, on page restoration, after new events, and on a 60-second retry interval. Uploads are batched (maximum 10 events), use HTTPS-configured endpoint support, omit credentials/cookies, and never block Quran playback.
- Added stable event IDs so acknowledged batches can be removed without deleting reports that were not accepted. Failed requests leave the queue intact for a later retry; events expire after seven days and the queue remains capped at 40.
- The client only forwards the existing strict event-code/numeric allowlist. It does not collect Quran text, user-entered content, full URLs, personal identifiers, GitHub credentials, or Groq credentials.
- IMPORTANT DELIVERY STATUS: the client-side queue/retry mechanism is committed, but automatic repository delivery is NOT active yet. The secure HTTPS ingestion Worker must still be deployed and configured with a server-side GitHub repository-write credential; the endpoint is deliberately unset until that relay exists. Do not claim device reports are reaching GitHub yet.
- Pending: deploy and secure the ingestion Worker, configure GitHub write access and CORS/rate limits, set the app endpoint, publish the updated QBI script through the OTA manifest, and verify offline queueing followed by automatic GitHub report commit after reconnecting.


## 2026-12-31 — CI inspection after QBI offline-queue commits

- Inspected latest GitHub Actions runs for commits `d336618`, `1e04f52`, and `8bf97bc`.
- Android build #354 (run `53034140961`) passed all steps, including generated-page verification, inline JavaScript validation, APK build, and artifact upload.
- QBI Review #8 (run `53034141016`) completed and committed report `qbi-reports/2026-12-31-53034141016.md`; however, the report explicitly says the Groq call was rejected with HTTP 403 / provider edge code 1010. Workflow green means fallback report was saved, NOT that AI review succeeded.
- Web updater #59 (run `53034141003`) failed at `Commit update manifest`. Manifest generation itself succeeded locally and generated version 1.3.54 with 12 files, but `git push` was rejected because another workflow pushed to `main` concurrently (non-fast-forward). Web updater #58 failed for the same race. This means the generated 1.3.54 manifest was not committed by these runs.
- GitHub Pages deployment #430 (run `53034185409`) succeeded after the QBI report commit. Earlier Pages runs #427–429 were cancelled as newer deployments superseded them; not treated as source failures.
- Root cause to address: concurrent workflow commits to `main` are racing. The web-update workflow needs a pull/rebase/retry push strategy like the QBI report workflow, ideally with workflow concurrency serialization. Verify the currently committed `app-update.json` before claiming the offline-queue script is available to installed apps.


## 2026-12-31 — Repair CI manifest publishing race and truthful QBI AI status

- Fixed the web-update publisher to serialize its repository writes with QBI reporting using the shared `quranhub-main-writers` concurrency group.
- Replaced the fragile one-shot manifest push with a bounded five-attempt fetch/rebase/push loop. If generated output conflicts with a concurrent repository commit, the workflow resets to the latest `main`, regenerates Surah pages, homepage and manifest, then retries.
- Added the web-update workflow file itself to its path triggers so changes to the publisher are automatically exercised by CI.
- Changed the QBI review workflow to use the same main-writer concurrency group. QBI report commits successfully rebased over a concurrent web-manifest commit in run #11.
- Corrected QBI CI semantics: the review script exports an explicit completed/unavailable status, and the workflow now fails its check after saving the report if the AI provider did not complete the review. This prevents a green workflow from being mistaken for a successful AI review.
- Verification: web updater run #60 (`53034825656`) passed. Its log shows the publisher detected unstaged generated files, reset to the latest main, regenerated version 1.3.54, and pushed successfully. The committed `app-update.json` is version `1.3.54` and includes `js/background-intelligence.js` with SHA-256 `25fdc1594190b2b3ba462dc45bbaeaa2da8e12ca6b69d3f84d365ba8f422b8f9`.
- QBI Review run #11 (`53034821142`) saved its report and successfully rebased/pushed it, then correctly ended as failed because Groq still returned an unavailable result. The previous provider error was HTTP 403 / edge code 1010 from GitHub-hosted runners. The CI truthfulness issue is fixed; the external Groq access rejection is NOT fixed by workflow changes.
- Android build #356 (`53034821076`) was still running at the time of this entry; check its final result before treating it as passed. Pages deployment for the latest manifest commit was still running.
- Remaining external dependency for a successful AI review: a permitted Groq network path (for example, a deployed server-side relay) or an alternative provider endpoint. Keep provider credentials server-side; do not embed them in app assets.


## 2026-12-31 — Suppress repeated update ribbon on app launch
- Fixed `js/pwa.js` so the native OTA update notice is shown only once for a given available update version, rather than recreating the same ribbon on every fresh app opening.
- The announced version is stored locally; a different, newer version can still trigger a notice. The marker is cleared after a successful install or an installation error so recovery remains possible.
- No new UI or user data collection was added. The change is a web asset and must be delivered through the checksummed OTA manifest.
- Pending: updater CI publication, manifest verification for `js/pwa.js`, and device-side confirmation that repeated launches remain quiet while a genuinely new version still prompts.


## 2026-12-31 — Update ribbon fix published and CI verified
- Web updater run #61 completed successfully: https://github.com/Quranhub1/quranhub1.github.io/actions/runs/53037035068
- Android build #357 completed successfully: https://github.com/Quranhub1/quranhub1.github.io/actions/runs/53037035025
- GitHub Pages deployment #445 completed successfully: https://github.com/Quranhub1/quranhub1.github.io/actions/runs/53037071943
- Verified production `app-update.json` is version `1.3.55` and includes `js/pwa.js` with SHA-256 `4cf50521df7f1a7d0668a312fbb22952c1d7cdb966c4383030d4f36bd9dea566`. Production `index.html` loads `js/pwa.js`; published source contains the per-version announcement guard.
- QBI Review #12 failed; this does not block the web updater. Provider access issue remains tracked separately.
- Device-level repeated-launch and newer-version prompt tests remain pending.


## 2027-01-01 — Hifz practice upgrade

- Inspected the existing Quran reader before editing. A basic Hifz conceal/reveal toggle and whole-Surah completion marker already existed; no verse-level recall assessment or revision tracking was present.
- Extended the existing reader instead of adding a duplicate feature. Hifz Practice now conceals ayah text, reveals one ayah at a time, and lets the learner record **Remembered** or **Needs review** after checking recall.
- Added per-Surah memorisation summary (remembered, needs review, not assessed, percentage) and a reset action. Assessments are stored locally on the device under a versioned key and restored when the same Surah is reopened.
- Preserved the Quran text source/rendering, verse bookmarks, normal tap-to-play behaviour outside Hifz mode, audio controls, reading progress, study navigation and existing whole-Surah completion marker. No Quran text or religious content was modified; no new network calls or external telemetry were added.
- Pending CI: generated homepage build, JavaScript syntax validation, web update manifest generation and Android build. Pending device verification: enter/exit Hifz mode, reveal and assess verses, reopen the Surah to confirm saved counts, reset progress, and verify normal verse playback/bookmarks remain functional.

- Follow-up hardening: if Hifz mode is enabled while verses are still loading, newly rendered ayahs are concealed as soon as the fetch completes. Saved per-ayah assessments are also restored as subtle status colours on the ayah markers when the Surah is reopened.

- Verified that Hifz assessment markers are restored when practice is re-entered and cleared visually when the Surah's assessment history is reset.


## 2027-01-01 — Hifz practice CI and publication verification

- Web updater run #65 succeeded: https://github.com/Quranhub1/quranhub1.github.io/actions/runs/53040748939. The publisher rebased onto the latest main commit, regenerated the homepage and manifest, and published update manifest version **1.3.57** with 12 SHA-256 verified assets, including the updated `js/quran.js` and `css/styles.css`.
- Verified the generated manifest is version 1.3.57 and contains both Hifz asset paths. Existing installed apps receive this web-only feature through the in-app updater; no APK replacement is required for the Hifz interface.
- Android build #362 succeeded, including generated-page verification, inline JavaScript syntax validation, APK build and artifact upload: https://github.com/Quranhub1/quranhub1.github.io/actions/runs/53040795466. Artifact `QuranHub-Android-7-plus` (ID `18360778471`) was uploaded. This is CI packaging evidence, not physical-device testing.
- GitHub Pages deployment #459 succeeded: https://github.com/Quranhub1/quranhub1.github.io/actions/runs/53040894340.
- QBI Review #17 saved its report under `qbi-reports/2026-12-31-53040795477.md`, but the AI review remained unavailable and the check correctly failed. This is unrelated to Hifz functionality.
- Remaining verification: test Hifz interactions on an Android device/WebView, confirm local progress survives app restart, confirm reset behaviour, and verify ordinary playback/bookmark interactions. Do not mark device testing complete until physically verified.


## 2027-01-01 — Complete Hifz workspace integration

- Replaced the earlier partial Hifz enhancement with a connected Hifz workspace on the QuranHub home screen and within the existing Surah reader.
- Added a daily memorisation target, overall memorised/revision counts, today's reviewed ayahs, a consecutive-day practice streak, and a live revision queue with direct links to the due ayah.
- Added focused practice planning by Surah and ayah range. Starting a session from the dashboard opens the existing reader, loads the selected Surah, activates Hifz concealment, and applies the requested range.
- Added four recall ratings (Again, Hard, Good, Easy) and an interval-based revision scheduler. Each assessment records the next due time, interval, repetitions and last-review timestamp. Existing version-one local Hifz assessments remain readable and are progressively upgraded when rated.
- Added selected-range recitation controls with 1, 3, 5 or 10 repeats per ayah, using QuranHub's existing verse-audio cache and queue rather than creating a separate audio player.
- Connected whole-Surah memorised marking to per-ayah progress and the revision scheduler. Reset clears only the selected Surah's Hifz state.
- All Hifz records remain local to the device; no Quran text, audio content, personal identifiers or new telemetry are transmitted. Existing reading, bookmarks, audio, study navigation and Quran text sources remain unchanged.
- Pending CI and publication checks: JavaScript syntax, generated homepage build, updater manifest inclusion and Android build. Pending physical-device checks: daily target persistence, range session start, all four recall ratings and due-date queue, audio range/repeats, streak calculation, Surah reset, and normal playback/bookmark regression.

- Accessibility pass: added visible keyboard-focus outlines to Hifz dashboard fields, buttons, range selectors and recall ratings.

- CI caught an unescaped apostrophe in the Hifz dashboard label. Replaced it with an HTML entity; Android inline-JavaScript syntax validation is being rerun before release confirmation.

- Final verification: Android build #367 passed all steps, including generated-page validation, inline JavaScript syntax validation, APK assembly and artifact upload (artifact ID `18361422080`; 34,979,523 bytes): https://github.com/Quranhub1/quranhub1.github.io/actions/runs/53042527690.
- Web updater #71 passed and published manifest version **1.3.59** with SHA-256 entries for `js/quran.js`, `js/audio.js` and `css/styles.css`: https://github.com/Quranhub1/quranhub1.github.io/actions/runs/53042527655.
- GitHub Pages deployment #474 passed: https://github.com/Quranhub1/quranhub1.github.io/actions/runs/53042570436.
- CI first caught an apostrophe syntax error in a dashboard label; it was corrected to an HTML entity. The final Android build's inline JavaScript validation then passed.
- Device-side interaction testing remains outstanding. CI success confirms syntax, packaging and publishing, not physical-device behaviour. Hifz progress remains device-local and is not synchronised across devices.


## 2027-01-01 — Adjustable recitation volume boost

- Inspected the existing HTML audio pipeline, Android WebView playback bridge, current volume control, and responsive audio-player layout before changing playback.
- Added an in-app Web Audio processing chain: media element source → dynamics compressor → adjustable gain → device audio output. The compressor controls loud peaks before amplification to reduce clipping risk.
- Added an adjustable 100%–250% boost slider to the expanded audio player. The existing 0%–100% volume and mute controls remain unchanged; boost level is saved locally and restored on later launches.
- Initial boost remains 100% (neutral), so existing playback loudness is not unexpectedly changed. Users can raise it when recitation recordings are quiet.
- The processing uses the browser/WebView Web Audio API rather than a remote third-party library, so it adds no download, CDN, or runtime network dependency and remains compatible with offline audio when supported by the WebView.
- Playback falls back to the existing standard audio output if Web Audio is unavailable or cannot initialise. The boost cannot exceed the physical device/speaker/headphone output ceiling; excessive amplification can still sound distorted, so increase gradually.
- Pending verification: Android build and web updater CI, manifest inclusion of js/audio.js and components/audio-player.html-generated markup, then physical-device listening tests at neutral and boosted levels. CI success alone does not establish audible loudness or device compatibility.


## 2027-01-01 — Volume boost CI and delivery verification

- Web updater run #74 succeeded: https://github.com/Quranhub1/quranhub1.github.io/actions/runs/53044088238. It generated and committed update manifest version 1.3.61 with 12 SHA-256 verified assets.
- Verified generated production index.html contains the new Volume boost slider and app-update.json includes js/audio.js and css/styles.css. The audio script hash in the manifest is d0ec2ea73a4b813e565c94cf0fb5ccdc04b3b9932d6c4cbf2232f805de2c512c.
- Android build #370 succeeded, including generated-page verification, inline JavaScript validation, APK assembly and artifact upload: https://github.com/Quranhub1/quranhub1.github.io/actions/runs/53044088323. Artifact QuranHub-Android-7-plus (ID 18362087628; 34,980,832 bytes).
- The web-only change is delivered through the existing in-app updater; no APK replacement is required for the boost control. The Android build confirms packaging and syntax, not physical-device audio output.
- Remaining verification: install web update 1.3.61 in the existing app, expand the player, raise Volume boost gradually, and test online/offline Surah and Hifz recitation. Confirm normal volume/mute controls, pause/resume, seeking and notification playback remain intact. Physical-device loudness, distortion and WebView Web Audio compatibility remain unverified.


## 2027-01-01 — Simplify volume boost to automatic amplification

- Removed the separate Volume Boost slider and all user-adjustable boost settings. Users now see only the existing volume slider and mute control.
- Changed the Web Audio chain to fixed 2.5× background pre-amplification followed by a dynamics compressor to control peaks. The existing audio element volume slider remains upstream of the Web Audio graph, so it controls the final loudness; mute still silences playback.
- Removed obsolete boost-control markup, styling, and saved preference handling. No external library or network dependency was added.
- Preserved lazy Web Audio initialisation from playback gestures and the existing fallback to standard output where Web Audio is unavailable.
- Static source checks passed: fixed gain present, normal volume handler retained, boost slider/setter absent, and boost-specific CSS removed.
- Pending: generated-page build, updater manifest publication, Android CI validation, and physical-device listening tests. The 2.5× gain is software amplification, not a guarantee of output above the device's hardware ceiling; compressor behaviour and audible loudness must be verified on-device.

- CI verification: web updater #77 passed (run 53044635817) and published manifest version **1.3.63** with 12 checksummed assets, including `js/audio.js`. Generated `index.html` was verified to contain no Volume Boost slider. Android build #373 passed JavaScript validation, APK assembly and artifact upload (artifact `QuranHub-Android-7-plus`, ID `18362322464`, 34,980,262 bytes; run 53044635836).
- Device listening test remains outstanding. The update is available through the existing in-app updater; no APK replacement is required for this web-only playback change.


## 2027-01-01 — Home-screen Surah search

- Moved the Surah search field from the lower Surah browser area into the home hero, so it is immediately visible when the app opens.
- Added live suggestions for Surah English/Arabic names, meanings and exact Surah numbers. Selecting a suggestion opens that Surah directly without scrolling to its card.
- Kept the existing Meccan/Medinan filters and card filtering behaviour; the search input remains the single source of truth for filtering.
- Added accessible listbox/option semantics, Enter-to-open-first-match support, empty-result feedback, and responsive suggestion styling.
- Removed the duplicate lower-page search field.
- Static source checks passed: one search input, no duplicate lower field, direct suggestion navigation, existing filtering retained, and responsive styles present.
- Pending: generated-page validation, web updater publication, CI build checks, and physical-device verification.

- CI verification: web updater #82 passed (run 53045529959) and published manifest **1.3.64** with 12 SHA-256 verified assets. The generated `index.html` was checked to contain exactly one top-level search input, the suggestion list and direct-open handler; the duplicate lower search input is absent.
- Android build #378 completed generated-page verification, inline JavaScript validation, APK assembly and artifact upload successfully (artifact `QuranHub-Android-7-plus`, ID `18362308311`, 34,981,693 bytes; run 53045529879). GitHub Pages deployment #499 completed its Jekyll build and artifact upload successfully; deployment job was still processing at the time of this note.
- Physical-device interaction testing remains pending. Existing app users should receive the feature through the in-app web updater; no APK replacement is required for this web-only search enhancement.


## 2027-01-01 — Prayer reminder native foundation (incomplete)

- Added the Adhan Java calculation dependency and Android manifest declarations for coarse/fine location, boot rescheduling, and exact alarms.
- Added native scheduling classes for Muslim World League calculations with Shafi Asr, five daily prayer alarms, and a separate reminder 15 minutes after each prayer. Added a boot/time/time-zone rescheduler receiver.
- IMPORTANT: this is only a partial foundation. The MainActivity location-permission bridge could not be committed because the file changed concurrently during repeated GitHub contents API writes. The user-facing enable control, bundled Arabic Adhan sound, notification-channel verification, and CI/device tests are not complete. Do not claim prayer reminders are enabled or published.

## 2027-01-01 — Prayer reminders integration continued (native bridge and controls)

- Connected the Android JavaScript bridge to the native prayer scheduler. Enabling reminders requests foreground location permission, obtains the most recent phone location (or requests a fresh location fix), stores only coordinates locally, and schedules prayer alarms.
- Added Android callbacks so the home screen can show whether reminders are active, location is being acquired, permission was denied, or notifications are blocked.
- Added a compact home-screen control to enable or turn off Adhan and prayer reminders; the browser-only version clearly reports that native Android alarms require the Android app.
- Added a dedicated JavaScript module and included it in the checksummed OTA manifest asset list.
- Added cancellation of existing alarms before recalculation and when reminders are disabled, to prevent duplicate alerts after location changes.
- Added cleanup of pending location listeners when the activity is destroyed.
- Added a versioned Android Adhan notification channel so Android devices that created an earlier channel without a sound resource can receive the updated sound configuration.
- The Adhan recording is sourced from Wikimedia Commons, author Adam-synagda, CC0 1.0. Android Gradle downloads it at build time and verifies the pinned 1,229,032-byte size and SHA-1 before bundling it into `res/raw/adhan.ogg`. Source/licence details are documented in `android/ADHAN_ASSET.md`.
- IMPORTANT: this remains pending build validation. No APK has yet passed CI with the new location bridge and downloaded audio resource; no physical-device tests have been performed. The feature must not be called published or fully working until the Android build, notification sound, background alarm, reboot/time-change rescheduling, and 15-minute follow-up are tested.

- Initial Android CI run #397 (`53048551056`) successfully downloaded and checksum-verified the 1.17 MB CC0 Adhan recording, generated the web page, and passed inline JavaScript validation. Java compilation then caught an incorrect package import for the library's `DateComponents` type (`com.batoulapps.adhan.data.DateComponents` is the correct package). Corrected the import in commit `9f8834a`; rerunning Android CI is required before proceeding.
- The web-only controls are published in manifest version **1.3.65** (web updater #86, run `53048478517`); production `index.html` contains one reminder card and loads `js/prayer-reminders.js`. This alone does not activate alarms in an installed APK without the native bridge.
- Android build #399 (run `53048687606`) was queued and started after the import correction. Generated-page verification and inline JavaScript validation passed; the Android APK build step is currently in progress. No passing APK result is available yet. Continue checking this run before marking the native implementation build-verified.

## 2027-01-01 — Prayer reminders automatic for every installation (no in-app settings)

- Changed the design per request: prayer reminders are no longer user-configurable in the app. Removed the home-screen reminder card, enable/disable buttons, reminder status text, related CSS, and the unused JavaScript control module.
- Native Android now initializes prayer scheduling automatically after the first WebView page load. It first restores any saved schedule, then requests Android location permission if needed and calculates the five daily prayer times from the device's location. The existing OS permission prompt is unavoidable on Android; the app does not expose a settings panel.
- Once location is granted, the app requests notification permission on Android 13+ if needed, stores the coordinates locally, and schedules Adhan plus the 15-minute follow-up reminders. Saved schedules continue to be restored after reboot and system date/time/timezone changes.
- Verified generated production `index.html` and `app-update.json` version **1.3.66**: the prayer settings card, buttons, and script are absent. Web updater output includes the removed UI.
- Android CI run #399 (`53048687606`) passed all steps, including generated-page verification, inline JavaScript validation, Android APK build and artifact upload. Artifact `QuranHub-Android-7-plus`, ID `18364681827`, 36,149,011 bytes. This run compiled the native location bridge and scheduler after the DateComponents import correction; the later automatic-startup callback change was committed afterward and still needs a fresh CI build.
- The latest automatic-startup Java change is committed in MainActivity.java; attempts to observe a new Android workflow run for the final small native change did not return a run. Do not treat the latest startup change as build-verified until a fresh Android CI run completes.
- Physical-device tests remain outstanding: first-launch permission sequence, location acquisition, prayer-time accuracy at the device's location, Adhan notification sound, background delivery, reboot/timezone rescheduling, and the 15-minute follow-up.
- Reminder times are calculated individually from each device's coordinates and local date/time; no fixed city timetable or user-selected time settings are used. If a user denies location or notification permission, Android prevents reliable delivery until the relevant permission is granted.


## 2027-01-01 — Prayer alarm rescheduling hardening

- Reworked native prayer alarm PendingIntent identifiers to use stable slots for each day, prayer, and 15-minute follow-up. Rescheduling now cancels the full scheduled set independently of the current GPS coordinates or recalculated prayer times, preventing duplicate/stale alarms after a location change.
- Added cleanup for alarms created by the earlier time-derived identifier scheme during upgrade.
- Preserved the automatic, no-in-app-controls design, seven-day rolling schedule, reboot/time/timezone rescheduling, Muslim World League calculation, and Shafi Asr method.
- Android build workflow #411 was triggered for commit `9432286f2affda2f2692405002c1951bc3947b34`; result pending at the time of this note.
- Device verification remains required for actual Adhan sound, notification permission, exact-alarm access, background/Doze delivery, reboot recovery, and 15-minute follow-up timing. Android may use inexact idle-tolerant alarms if exact-alarm access is unavailable; force-stop and manufacturer battery restrictions remain OS-controlled.

- Follow-up hardening: the Adhan and 15-minute reminder notification channels are now created while QuranHub is foregrounded, allowing Android to surface its system notification-permission flow before the first prayer alarm. The receiver tolerates up to 60 minutes of idle-mode delay rather than silently discarding an alarm after only 10 minutes.
- Final native source for this pass includes stable alarm slots, startup channel initialization, and late-alarm handling. Android build #414 was triggered for commit `a874d3c21dae8c7f88044b1d547fd0621b25b1dd`; result pending.

- Android build #414 completed successfully for final prayer-reminder source commit `a874d3c21dae8c7f88044b1d547fd0621b25b1dd`: generated page checks, inline JavaScript validation, Android APK assembly, and artifact upload all passed. Artifact `QuranHub-Android-7-plus` (ID `18365730246`, 36,147,755 bytes; SHA-256 `c07720ff4244915805c3978ffc7b23a34b020238e85c55ee419fab7781314251`) is available from the workflow run for 30 days.
- Build run: https://github.com/Quranhub1/quranhub1.github.io/actions/runs/53050692115
- Release gate: this workflow produces a debug APK (`assembleDebug`); whether it can update the already-installed app without uninstalling depends on matching signing certificates and has not been verified. No physical-device test has yet confirmed Adhan playback, notification delivery, or the 15-minute follow-up.


## 2027-01-01 — CI failure triage and non-blocking QBI provider outage

- Inspected repository Actions runs. Android build #414 (run `53050692115`) completed successfully for prayer-reminder source commit `a874d3c21dae8c7f88044b1d547fd0621b25b1dd`; Pages deployment #570 (run `53050863786`) also completed successfully.
- The red run was QBI Review #67 (run `53050692177`), not the Android build. Its report was committed successfully, but the optional Groq AI analysis returned unavailable status (same external provider access/HTTP 403 issue previously observed). The final workflow step deliberately converted that provider outage into a failed check.
- Changed `.github/workflows/qbi-review.yml` so provider unavailability is recorded as a visible GitHub Actions warning rather than failing the main application CI. The report still records that AI analysis did not complete; this does not claim that AI review is working. Failures to save/push the report remain hard failures.
- Workflow adjustment commit: `9c2a46dea45aace760f5ccfea607198325cfa57e`. A follow-up QBI workflow run is expected from this workflow change; verify its result separately.
- No Android source changes were made in this CI triage. Device-level prayer alarm, notification, signing compatibility and background-delivery tests remain outstanding.


## 2027-01-01 — Android update release-readiness audit

- Rechecked the Android Gradle configuration and GitHub Actions workflow before preparing the prayer-reminder update for installation.
- Confirmed the current Android workflow runs `gradle assembleDebug` and uploads only `app-debug.apk`. The app module has no release signing configuration and no release APK artifact.
- Confirmed the current Android app version is `versionCode 9` / `versionName 1.3.6`; a production update should increment the version code before release.
- The successful Android build #414 proves the native prayer-reminder sources compile and package, but it does not prove that the APK can update the user's installed app. GitHub-hosted debug signing is not a dependable persistent signing identity across separate builds.
- Do not publish or instruct installation of a newly signed APK until its signing certificate is confirmed to match the currently installed app, or the user's original signing keystore is securely configured for release builds. Never commit a keystore or passwords to the repository.
- Required next step: obtain the original app signing keystore (or verify the installed APK's certificate against the candidate artifact), configure GitHub Actions signing secrets securely, increment Android versionCode, build and verify a signed release APK, and then provide the artifact for installation.
- No APK has been installed on a physical device in this session. Prayer alarm sound, notification delivery, and 15-minute follow-up remain pending device verification.

## 2027-01-01 — Signed Android release pipeline configured

- Updated the Android app version to `versionCode 10` / `versionName 1.3.7` for the native prayer-reminder release.
- Added a release signing configuration that reads the keystore path and credentials exclusively from the GitHub Actions environment. No keystore bytes or passwords are stored in the repository.
- Updated the Android workflow to decode the repository's `ANDROID_KEYSTORE_BASE64` secret into the runner's temporary directory, pass the other signing secrets to Gradle, build `assembleRelease`, verify the APK signature with `apksigner`, and upload `QuranHub-Android-Signed-Release`.
- Pull-request builds remain debug-only and do not receive signing secrets.
- Workflow and Gradle changes are committed. A successful signed-release CI run and certificate comparison with the installed app are still required before installation; do not install the older debug artifact as the release update.

## 2027-01-01 — Signed release CI secret-name mismatch identified

- Android release workflow #416 ran after the signing configuration was committed. Source generation and JavaScript validation passed.
- The release-signing preparation step stopped before decoding or using a keystore because GitHub Actions supplied an empty value for the expected `ANDROID_KEYSTORE_BASE64` input. The workflow did not print or expose any secret value.
- This means the currently configured secret names/scope do not match the names referenced by this workflow, or the values are stored as environment secrets without the corresponding job environment. No signed APK was produced and no release artifact should be installed.
- Next: map the workflow to the exact existing secret names and scope, then rerun the signed release build. Do not ask for or paste secret values into chat.

## 2027-01-01 — New Android release signing identity generated

- Generated a new RSA-2048 Android release keystore with alias `quranhub-release`, valid for 25 years. The private keystore and secret values are packaged separately for the repository owner; they are not committed to Git.
- Certificate SHA-256 fingerprint: `80:DF:D9:C5:AC:EB:CB:95:EB:7F:AA:05:DC:55:0F:A6:50:1A:3F:AC:5F:1E:98:0B:CF:8C:D7:DC:C2:87:E2:B3`.
- The current Android workflow expects four repository Actions secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`. The first signed-release attempt failed because the first expected secret was not configured; no signed APK was produced.
- The generated key is a new signing identity. It must not be used to replace the installed app until its certificate is compared with the installed app's signing certificate. A mismatch prevents an in-place Android update.
- Pending: owner adds the four secret values from the private setup bundle, verifies certificate compatibility with the installed app, then reruns the signed release workflow and checks the resulting APK.


## 2027-01-01 — Signed release CI key-recovery failure diagnosed

- The second attempt of Android release workflow #416 successfully read the configured signing secrets, decoded a non-empty keystore, and passed the keystore signing validation step.
- Release packaging then failed at `:app:packageRelease` with `KeytoolException: Cannot recover key`. This indicates Gradle could open the keystore but could not unlock the selected private key; the most likely cause is that `ANDROID_KEY_PASSWORD` or `ANDROID_KEY_ALIAS` was copied incorrectly. This is distinct from the earlier missing-secret failure.
- Java compilation, Adhan asset download/checksum, offline-content preparation, and resource processing all passed. No APK was produced.
- Next: re-copy the exact `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD` values from the private signing credentials file into the matching GitHub Actions repository secrets (do not paste them into chat), save, and rerun Android workflow #416. Verify the keystore password and base64 secret are not altered; do not add quotation marks or extra spaces.
- Installation remains blocked until a signed APK is produced and its certificate is compared with the certificate of the currently installed app. The generated signing identity is new and is not yet proven compatible with that installation.


## 2027-01-01 — Signed Android release APK successfully built

- After correcting the repository Actions signing secrets, reran Android release workflow #416 (run `53173068122`, latest attempt). Keystore preparation, `:app:packageRelease`, APK signature verification, and artifact upload all completed successfully.
- Gradle reported `BUILD SUCCESSFUL`; `apksigner verify` confirmed the APK signature using Android Signature Scheme v2.
- Uploaded artifact: `QuranHub-Android-Signed-Release`, artifact ID `18417460302`, 27,257,220 bytes. Download URL: https://github.com/Quranhub1/quranhub1.github.io/actions/runs/53173068122/artifacts/18417460302
- This is Android version `1.3.7` / versionCode `10`, containing the native automatic prayer-reminder implementation. The artifact is signed with the newly generated release identity (expected SHA-256 certificate fingerprint `80:DF:D9:C5:AC:EB:CB:95:EB:7F:AA:05:DC:55:0F:A6:50:1A:3F:AC:5F:1E:98:0B:CF:8C:D7:DC:C2:87:E2:B3`).
- IMPORTANT RELEASE GATE: do not install over the current QuranHub app until the installed APK's signing-certificate fingerprint is read from the phone and compared with the expected fingerprint above. A mismatch means Android will reject an in-place update; preserve the current installation and recover its original signing key if needed.
- Physical-device verification of Adhan audio, location permission, notification delivery, background scheduling, reboot/time-change recovery, and the 15-minute follow-up remains outstanding.


## 2027-01-01 — Direct Android release delivery configured

- Bumped the Android release to version 1.3.8 / versionCode 11 so the new delivery build cannot collide with the existing historical v1.3.7 release tag.
- Updated the Android Actions workflow so a manually dispatched, successfully signed release build is published as a permanent GitHub Release asset named `QuranHub-Android-1.3.8.apk`, alongside the normal CI artifact.
- The release asset is a direct HTTPS APK download suitable for opening on the Android phone; Android's package installer still requires the user to approve installation.
- This is a delivery pipeline, not silent installation. Android enforces signature compatibility and user consent. The existing app certificate has not yet been verified, so installation over the current app remains blocked until that check is completed.
- Next: trigger the Android workflow manually, verify the release asset and its signature, then compare the release certificate with the installed phone app before installation.

## 2027-01-01 — Compressed and protected offline recitation storage (Android 1.3.10)

- Added on-device best-effort MP3-to-AAC-LC/M4A compression using Android MediaCodec/MediaMuxer. Mono output targets 64 kbps and stereo 96 kbps; the original MP3 is retained as the playback format whenever conversion fails or does not produce a smaller, validated file.
- Added AES-GCM encryption using a 256-bit Android Keystore key. Downloaded audio is written as encrypted `.qha` files in the app-private `getFilesDir()/offline-audio` directory; the library index is also app-private. Other applications cannot enumerate or open the stored recitations through shared Music/Downloads storage.
- The player receives audio through an app-private decrypted cache, which is cleared when the app process starts. The cache is never placed in shared storage. Playback continues through the existing internal WebView audio route.
- Added background migration of legacy MP3 and QHA downloads. The old copy is deleted only after the encrypted destination has been decrypted and validated and the private index entry is written. Migration runs on the audio executor rather than the UI thread.
- Added protected-file validation to the audio health test and format-aware indexing so AAC/M4A and MP3 fallbacks can both be played.
- Bumped Android version to 1.3.10 / versionCode 13 and updated the release workflow tag/asset name. Added JavaScript M4A container validation and playback MIME handling so compressed audio is accepted by the existing player.
- Validation still required: CI compilation, codec behavior on physical Android hardware, storage reduction measurements, playback/range seeking, legacy migration, and update-signature compatibility. If device codec conversion is unsupported, the app safely retains and encrypts the original MP3 rather than deleting it.

- CI verification completed successfully in Android workflow run #436 (`53182392363`): signed release APK compiled, signature verification passed, and the direct GitHub Release asset was published.
- Published release: `v1.3.10`, asset `QuranHub-Android-1.3.10.apk`, 27,409,791 bytes; SHA-256 `ecbc9cb115988e63f7baa4efda09da8974976e356f07286d67a708f2653d05f1`.
- Still pending: physical-device testing of AAC encoder output, actual storage savings, playback and seeking, migration of existing library files, and confirmation that the installed app accepts the signing identity. No physical-device test is claimed.


## 2027-01-01 — Audio download and playback diagnostics (Android 1.3.11)

- Added native Logcat diagnostics for reciter/Surah downloads: requested host/path (excluding query parameters), final redirect host, HTTP status, content type, content length/encoding, bytes received, MP3 validation result, first-byte signature, chosen compressed format, encrypted storage result, and native exception stack trace.
- Added protected offline cache hit/miss and selected-format diagnostics, plus JavaScript playback request, source host/path, retry scheduling, local HTTP response, local payload format/size/integrity, and native download callback logs.
- Routed tagged QuranHub audio WebView console diagnostics into Android Logcat under `QuranHubAudioJS`, so JavaScript playback errors can be captured with the app PID filter. Other WebView console messages remain suppressed.
- Kept automatic retry behavior unchanged; diagnostics will identify whether retries follow HTTP failure, invalid MP3 body, offline cache miss, or local protected-file playback failure.
- Bumped Android to version 1.3.11 / versionCode 14 and updated the signed release workflow to publish `v1.3.11`.
- Validation pending: CI compilation/signature verification and a fresh device capture. No device playback fix is claimed until new logs identify the failure.


## 2027-01-01 — Offline audio format recovery and authenticated retrieval (Android 1.3.12)

- Fixed format metadata handling: existing `.qha` files were previously trusted based only on the four-byte magic header, while a missing/stale index defaulted their payload format to MP3. This misidentified encrypted AAC/M4A payloads as MP3, generated `.mp3` playback URLs, and caused decrypted M4A to fail MP3 validation.
- Added content-based format detection after full AES-GCM decryption/authentication. Playback URL resolution now authenticates the complete encrypted file, detects M4A versus MP3 from decrypted content, refreshes the private playback cache with the correct extension, and repairs the index before returning the URL.
- Existing encrypted files are no longer treated as healthy solely because their QHA header exists. The download path authenticates/decrypts and detects the actual format first; an invalid existing encrypted file falls through to a fresh download while remaining preserved until the replacement has been verified and atomically finalized.
- Fixed startup migration and index rebuilding to detect the actual decrypted container instead of trusting missing index metadata (which defaulted to MP3). Audio health testing now validates the detected content format rather than potentially stale index metadata.
- Fixed the AAC compression finalization order: the previous implementation tested the M4A file before calling `MediaMuxer.stop()`, even though Android writes the finalized MP4 container index during `stop()`. It could therefore reject an otherwise successful conversion and silently retain the larger MP3. The muxer is now stopped before the output is validated.
- The M4A probe buffer now uses a bounded size based on the track maximum input size (minimum 64 KiB), avoiding false-negative validation from the previous fixed 4 KiB buffer.
- Android version bumped to 1.3.12 / versionCode 15; signed release workflow updated to publish `v1.3.12`.
- CI compilation and physical-device tests remain pending. Existing encrypted audio is preserved until a verified replacement is ready; no physical-device result is claimed.

- Additional retrieval hardening: the offline index resolver now rejects any index entry whose encrypted filename does not exactly match the requested reciter/Surah key, preventing a malformed or stale index from returning another recording under the wrong playback URL.


## 2027-01-01 — End-to-end offline audio retrieval hardening (Android 1.3.13)

- Fixed the local playback recovery gap: protected-file serving failures previously returned an empty `text/plain` response with HTTP 200, and the JavaScript catch path only displayed an error. Native retrieval failures now return HTTP 500, and the player invokes the existing one-repair policy to remove the damaged saved copy and attempt one clean download.
- Strengthened M4A validation to iterate through every indexed audio sample, reject zero-length samples and backwards presentation timestamps, and require at least three readable samples. This catches truncated MP4 media data that passed the previous first-sample-only probe.
- Re-audited the complete data path: HTTPS host/redirect allowlist and HTTP response checks; MP3 frame and byte-count validation; best-effort AAC transcode with MP3 retention fallback; AES-GCM encryption and full-stream authentication on decrypt; atomic encrypted-file replacement and index writes; content-derived MP3/M4A format repair; private cache materialization; MIME and byte-range serving; WebView Blob validation and one-time damaged-cache recovery.
- Confirmed the source preserves the previous encrypted file until the replacement payload has been decrypted and validated. No legacy audio is removed before a verified encrypted copy and index entry exist.
- Android version bumped to 1.3.13 / versionCode 16. CI build/signature verification and physical-device tests are pending.
- Remaining verification boundary: static source review cannot establish codec compatibility across all Android OEMs, measured compression savings, complete playback/seeking, or successful on-device AES-GCM key access. Those require the signed build on the target phone.

- Critical encryption correction from the deeper Keystore review: the AES key is configured with `setRandomizedEncryptionRequired(true)`, which requires Android Keystore to generate the GCM IV. The old encryptor supplied its own IV to `Cipher.init`, a combination Android Keystore can reject. Encryption now initializes GCM without a caller-supplied IV, reads the generated 12-byte IV from `Cipher.getIV()`, and stores that IV in the QHA header for decryption.

- Final authenticated-decryption hardening: replaced `CipherInputStream` for the file retrieval path with explicit `Cipher.update()` and mandatory `Cipher.doFinal()` tag verification. Plaintext is written to a temporary file and is not published until authentication succeeds; an existing cache is preserved until the verified replacement is ready. Removed the unused unauthenticated stream helper to prevent accidental reuse.
- Cache retrieval is now synchronized across WebView metadata/range requests. A cached MP3/M4A is reused only when its timestamp matches the encrypted source and its full media structure validates; otherwise it is rebuilt from the authenticated encrypted file. This prevents a damaged plaintext cache from causing deletion and redownload of a healthy encrypted recording.
- GCM failure cleanup was checked after the first implementation: temporary plaintext is now deleted on every exit path, including `AEADBadTagException` from `doFinal()`. If a previous cache existed, it is restored if the verified replacement cannot be published.
- Synchronized both playback-cache creation paths on the activity instance so a synchronous URL lookup cannot race a WebView metadata/range request while rebuilding the same decrypted file.
- CI run #464 caught a stale `MainActivity.openDecryptedAudio()` wrapper still referencing the removed `OfflineAudioStore.openDecrypted()` stream helper. Removed the unused wrapper; the file-based authenticated `decryptToFile()` path is the sole decryption API.

- Verification update: Android workflow #465 (run `53188291367`) completed successfully on commit `2831937ba4ccd1abd3e394dc8e1f295f22117ea1`. Generated-page checks, inline JavaScript validation, signed release APK assembly, signature verification, artifact upload, and GitHub Release publication all passed. Release `v1.3.13` is available. This verifies compilation/signing, not physical-device audio behavior.


## 2027-01-01 — MP3 validation false-negative repair (Android 1.3.14)

- Replaced the hand-written MP3 frame walker, which required the entire post-ID3 byte range to be contiguous MPEG frames and rejected valid metadata/tag layouts, with Android MediaExtractor-based validation.
- Validation now requires an actual `audio/mpeg` track, at least three readable samples, non-decreasing sample timestamps, and at least 1 KiB of extracted media data. The extractor reads through the stream so truncated or non-audio responses are not accepted merely because they begin with an ID3 header.
- Native download diagnostics now record the exact MP3 validation failure reason, and JavaScript bridge/retry logging converts structured errors into readable messages instead of `[object Object]`.
- Kept the existing compression, AES-GCM encryption, post-encryption authenticated-decryption verification, atomic file replacement, and offline playback pipeline unchanged. Existing saved audio is not deleted by this correction.
- Bumped Android to version 1.3.14 / versionCode 17 and updated the signed release workflow to publish `v1.3.14`.
- Verification: Android workflow #466 (run `53198192373`) completed source generation, JavaScript validation, signed release APK compilation, APK signature verification, artifact upload, and GitHub Release publication successfully. Release `v1.3.14` contains `app-release.apk` (27,412,723 bytes; SHA-256 `e47923c2600e3f1bd3f6cb8561c04f227d89140f1f04fdcf6759433e4d0bf877`). In-app web updater workflow #97 also succeeded.
- Still pending: install over the existing app via ADB and test Surah download, compression/storage, offline playback, and seeking on the phone. No physical-device result is claimed.


## 2027-01-02 — Recover offline Surah files rejected by the media decoder

- Closed the playback-recovery gap for native encrypted recordings: a saved file could pass AES-GCM authentication, MediaExtractor validation, and the WebView Blob integrity check, yet Chromium could still reject it with media decode/unsupported-format errors. Previously that path only displayed an error and left the bad file in the offline library.
- Native local playback now treats decoder errors (MediaError code 3) and unsupported media errors (code 4) as damaged-cache signals. It deletes the saved encrypted entry and browser cache, downloads one clean replacement, verifies it through the existing download/encryption/decryption pipeline, and retries playback automatically.
- The one-repair guard now remains active until the replacement actually reaches the WebView's `playing` or `canplay` state. If the replacement also fails, it is removed and the app stops rather than looping downloads.
- Existing native bridge deletion, MP3/M4A validation, encryption, and verified atomic replacement mechanisms are reused; no native Android source or APK update is required. This is a JavaScript-only in-app web update.
- Source commit: `4b85045062db0193510e23cd9221b868aa2bce30`. Web updater and Android workflow results are pending; physical-device verification of a previously corrupted recording remains pending.

- Verification update: web updater workflow #98 (run `53199948840`) completed successfully and generated update manifest `1.3.69` with the updated `js/audio.js` SHA-256. GitHub Pages deployment run `53199990650` was still pending at the time of this note. Android workflow `53199948779` was also running because the workflow watches JavaScript paths; no APK installation is required for this JavaScript-only repair.

## 2027-01-02 — Recover unreadable saved recitations and handle WebView play policy

- Extended protected offline-audio recovery so local read/demuxer failures (MediaError code 2), decode failures (code 3), and unsupported/corrupt media failures (code 4) all invalidate the saved copy and trigger one clean online redownload. A replacement that fails again is removed instead of causing an endless download loop.
- Separated WebView `NotAllowedError` / user-gesture rejection from file corruption. When the saved audio is ready but WebView rejects delayed automatic playback, QuranHub now keeps the loaded source, marks it ready, and prompts the user to tap Play; it no longer reports the valid file as corrupt.
- Existing native WebView configuration already disables the media user-gesture requirement for explicit in-app playback, but the JS fallback now handles devices/WebView builds that still enforce it.
- AAC compression failures remain non-fatal: the app retains the validated MP3 source. Device verification is still required for automatic replacement of a genuinely unreadable saved file and the subsequent manual Play tap.

## 2027-01-02 — Audio Health dashboard and manual damaged-file repair

- Replaced the floating plain-text diagnostics panel with a dedicated Audio Health dashboard opened from the main navigation menu.
- Added saved-file, repair-needed and storage summaries; All / Needs repair / Stored filters; online/offline repair availability; per-file storage checks; individual redownload controls; and sequential bulk repair for files already marked damaged.
- Playback read/decode failures now persist a small local issue marker before the damaged encrypted copy is removed. Audio Health can therefore still list the missing Surah/reciter entry and offer a direct redownload.
- Manual repair removes the old encrypted file and IndexedDB copy, downloads the selected Surah/reciter again through the existing native MP3 validation, compression fallback, AES-GCM encryption and post-storage verification path, then clears the issue marker only after the native storage check succeeds.
- Web-only assets and the shared header/CSS are delivered through the checksummed in-app updater; no APK reinstall is required. Device-side UI, offline and real corrupted-file repair tests remain pending.
- Extended the per-file **Check file** action to test AES-GCM storage, retrieve the protected local payload, and probe WebView `canplay` without invoking playback; decoder failures are now explicitly flagged for redownload. Fixed repair-state restoration for failed manual downloads.

## 2027-01-02 — Selectable prayer-time Adhan and five bundled vocal recordings

- Added a **Prayer Ringtone** entry to the main app menu and a dedicated selector with the default Arabic Adhan plus five additional vocal/devotional recordings. Each option has a native preview button and a persistent **Use** selection.
- Added native bridge methods to read and persist the selected ringtone and preview/stop the bundled recording. Preview playback is released on completion, when stopped, and when the Activity is destroyed.
- Updated prayer notifications to use a distinct Android notification channel for each selected ringtone. This is required because Android 8+ locks a notification channel's sound after creation; switching the selection therefore routes future prayer alerts through the matching sound channel. The 15-minute follow-up reminder channel and the automatic five-prayer schedule remain unchanged.
- Added a build task to fetch five openly licensed/public-domain vocal/devotional recordings from Wikimedia Commons, verify known source checksums and source-size bounds, then trim/transcode them to compact 24-second mono Ogg/Vorbis resources. Added source attribution and license notes in `android/PRAYER_RINGTONE_ASSETS.md`. The existing CC0 Adhan remains the default.
- Bumped Android to versionCode 18 / versionName 1.3.15. CI installs FFmpeg for the ringtone asset build. Signed APK build, checksum pinning for the two Commons sources whose exact SHA-1 was not shown in the file metadata, and physical-device notification/preview tests are pending.
- Follow-up CI found Wikimedia throttling (HTTP 429) during the third source download. The Gradle downloader now retries transient 429/5xx responses with backoff and a descriptive User-Agent; the Alhamdulilah FLAC SHA-1 observed in CI is now pinned. The first attempt produced two trimmed resources before throttling and did not publish an APK.
- Menu label is **Adhan Settings** (the selector title), with a separate preview and persistent Use action for each bundled option.
- The next CI run successfully fetched, SHA-1 verified and transcoded all five source recordings (Alhamdulilah, Fedai, Ramadan Masnavi, Praise God Before Dawn, Azaan Maahur) into 24-second Ogg/Vorbis resources. All five observed SHA-1 values are now pinned in Gradle.
- That run then exposed a Java API mismatch for pre-Android 8 notification sound configuration. Corrected the legacy builder call to use `AudioManager.STREAM_ALARM`; Android 8+ channels continue to use `AudioAttributes`. The next signed release build is queued/running; no APK has been published yet.
- Added the full source/creator/license/alteration notice to Android app assets and visible attribution in Adhan Settings.
- **Release verification:** Android workflow #53203645637 built and signature-verified the signed release APK successfully. Published `v1.3.15` (versionCode 18) at https://github.com/Quranhub1/quranhub1.github.io/releases/download/v1.3.15/app-release.apk; size 28,143,058 bytes; SHA-256 `47db894bd346848b5d9f0736515a88e7a879130ad9b24d4c9add37e920cb0bb0`.
- In-app web update manifest version 1.3.76 published successfully; Pages deployment for the final progress update also succeeded. Physical-device testing of ringtone preview, selection persistence, all five prayer alerts, and the unchanged +15-minute reminder remains pending.
## 2027-01-02 — Web updater index.html checksum failure

- Investigated the user's Android in-app update failure: native `downloadUpdate()` fetches the manifest and then retrieves each asset from the mutable `raw.githubusercontent.com/.../main/` URL. A stale CDN response for `index.html` can therefore disagree with the SHA-256 manifest even when the manifest itself is valid.
- Hardened native updater HTTP requests with cache bypass (`setUseCaches(false)`, `Cache-Control: no-cache, no-store`, `Pragma: no-cache`); manifest requests now use a timestamp query and each asset request uses the manifest version as a cache-busting query.
- Hash mismatch errors now include manifest version, expected SHA-256, received SHA-256 and byte count, while retaining fail-closed verification (no unverified update is installed).
- Bumped Android to versionCode 19 / versionName 1.3.16 and updated the signed release workflow tag to `v1.3.16`.
- Pending: signed CI build, release publication and physical-device retry. The fix is native, so the existing installed app needs the compatible signed APK update; changing the web manifest alone cannot repair its downloader.
## 2027-01-02 — Reciter MP3 false-corruption / decode repair

- Traced native download validation, AAC compression fallback, AES-GCM encryption/decryption, decrypted playback cache, byte-range serving, and JavaScript Blob validation.
- Found a deterministic false-negative in `js/audio.js:isCompleteMp3Blob()`: MPEG-2/MPEG-2.5 Layer III frames were decoded using the MPEG-1 Layer III bitrate table (32–320 kbps) instead of the correct lower-rate table (8–160 kbps). This calculates incorrect frame lengths for common low-sample-rate reciter encodings and can reject valid files as corrupt, triggering unnecessary redownloads.
- Corrected MPEG bitrate-table selection for all MPEG versions/layers while retaining support for variable-bitrate streams and ID3v1/APEv2 trailing tags. The native MediaExtractor validation and authenticated encryption/storage pipeline remain unchanged.
- Confirmed the corrected MPEG-2.5 Layer III 64 kbps / 11.025 kHz frame calculation yields 417-byte frames (the previous wrong table calculated 835 bytes).
- Web update manifest generation completed successfully for version 1.3.77; Android build and Pages deployment are pending. Physical-device testing with the affected reciter/Surah combinations remains required.


## 2027-01-02 — Temporary one-time Adhan test at 01:00

- Added a temporary native diagnostic alarm that schedules once at the next device-local 01:00 when the updated app first launches. It uses the currently selected Adhan ringtone and posts a clearly labelled “Adhan test” notification; it does not alter or replace the five daily prayer alarms or the +15-minute reminders.
- The test alarm is persisted as scheduled so app restarts do not create duplicates. It is a one-shot test and will not repeat. The test hook is intended to be removed after the user confirms the alert works.
- Bumped Android to version 1.3.17 / versionCode 20 and updated the signed release workflow tag. Installation and device notification/audio verification are pending; the currently installed app cannot receive this new test alarm until the compatible APK update is installed and launched.

- **Release verification:** Android workflow #53205566357 completed successfully, including signed APK build, signature verification, upload and release publication. Android 1.3.17 (versionCode 20) is available at https://github.com/Quranhub1/quranhub1.github.io/releases/download/v1.3.17/app-release.apk (28,144,202 bytes; SHA-256 `adb19ff0680237cca6c673aac4ecd3335d3356bba8ca82a90d69e845c71600a4`). Pages deployment for the progress update also succeeded. Physical-device installation and the 01:00 notification/audio test remain pending.


## 2027-01-02 — Move one-time Adhan test to 01:10 AM

- Changed the temporary one-shot Adhan diagnostic from 01:00 to 01:10 local device time.
- Replaced the previous boolean-only scheduling guard with a stored target-time marker. On upgrade, the new 01:10 target reuses the same PendingIntent identity and replaces the previously scheduled 01:00 test alarm instead of silently retaining it.
- Left calculated five-daily-prayer alarms, 15-minute follow-up reminders, selected ringtone behavior, and normal prayer scheduling unchanged.
- Bumped Android version to 1.3.18 (versionCode 21) for native scheduler delivery. Physical alarm/audio verification remains pending; installation of the compatible signed APK is required before the updated schedule can run on the device.


## 2027-01-02 — Adhan ringtone / nasheed library research

- Searched web-indexed Google-style results for additional instrument-free nasheeds and checked the redistribution terms before considering APK bundling.
- Promising lead: Ihsan Nasheeds' “Free Nasheed No Music” video description claims an original AI-generated vocal-only recording under CC BY 4.0 with attribution to Ihsan Nasheeds. The original downloadable audio and uploader's rights still need verification before inclusion.
- Reviewed a Tawhid Jamil nasheed on Wikimedia Commons listed as CC BY 3.0, but its page is flagged for licence review and the source WebM is approximately 319 MB; excluded pending stronger rights verification and a practical audio source.
- Reviewed Pixabay and Aswati options. Pixabay prohibits standalone redistribution of its audio assets; Aswati's licence expressly prohibits redistribution of the original audio files. Neither is suitable for direct inclusion as selectable ringtone files in the APK under the current terms.
- A historic Arabic vocal recording, “Ala fi Sabil Allah,” is listed as public domain, but it is not a modern nasheed-style ringtone and may not meet the desired sound profile.
- No new audio files or app code were added. Next step is to obtain a verified downloadable CC-licensed vocal nasheed or written permission covering APK bundling, trimming, and offline ringtone playback.


## 2027-01-02 — Prayer notification actions, 60-second ringtone, and test-alarm removal

- Replaced direct short notification-channel sound playback with a native foreground prayer-alert service. It plays the selected bundled Adhan/nasheed in a loop for at least 60 seconds, then stops audio while leaving the alert notification available until the user acts.
- Added explicit **Snooze 10 min** and **Dismiss** notification actions. Snooze schedules the same prayer/reminder alert again after ten minutes; Dismiss stops playback and clears the alert. The action intents preserve the prayer and follow-up context.
- Added a dedicated silent high-importance notification channel so Android does not truncate the ringtone to a short notification sound or play a duplicate channel sound. Ringtone audio is controlled by MediaPlayer in the service.
- Removed the temporary one-time 01:10 Adhan test scheduler. The app startup and package-update/boot receiver now cancel the old PendingIntent (request code 48999), including an already-pending 01:00/01:10 test alarm. Normal calculated prayer alarms and 15-minute reminders remain enabled.
- Added the new service to AndroidManifest.xml and bumped the signed Android release to 1.3.19 / versionCode 22.
- Verification pending: Android CI compilation/signature/release, then physical-device testing of both action buttons, ten-minute snooze, one-minute continuous ringing, and confirmation that no temporary 01:00/01:10 test alarm remains. The 60-second duration is implemented in code but not yet verified on the phone.

- After the 60-second playback window, the service releases foreground status but leaves the actionable notification posted; this avoids keeping a media foreground service alive after audio has stopped. Snooze and Dismiss remain available from the notification.

- First Android 1.3.19 CI attempt exposed two Java compile errors: a removed `ensureNotificationChannels(Context)` API still called by MainActivity, and a local PendingIntent `flags` variable shadowing the onStartCommand parameter. Restored the compatibility method (the new service uses a silent channel and direct 60-second MediaPlayer playback) and renamed the local variable to `pendingFlags`. Rebuild triggered; APK remains unpublished until compile and signing succeed.


## 2027-01-02 — First-launch welcome screen and developer attribution

- Added a branded first-launch QuranHub welcome overlay with the app icon, “Read. Reflect. Recite.” tagline, and explicit credit: **Developed by Joes Technologies**.
- Added a Continue action and persisted a one-time seen flag (`quranhub_welcome_seen_v1`) so the screen appears once for each app storage profile rather than interrupting every launch. Existing QuranHub data keys are untouched.
- Added responsive styling, keyboard-visible focus treatment, and reduced-motion support. The welcome screen is part of the shared HTML/CSS/JavaScript assets, so it can ship through the existing checksum-verified web updater without requiring a native APK rebuild.
- Committed changes to `components/overlays.html`, `js/app.js`, and `css/styles.css`. CI/page deployment and generated web update manifest verification are pending; verify the deployed update before asking the user to install it. Physical-device first-launch appearance remains to be confirmed.


## 2027-01-02 — Joes Technologies logo and expanded prayer ringtone request

- User supplied the Joes Technologies company logo and requested it replace the generic app icon on the QuranHub welcome screen. The current welcome overlay still points to `icon.svg`; the supplied raster logo has not yet been committed as a repository asset, so the branding replacement is not complete.
- Re-inspected `PrayerAlertService.java`: every selected prayer ringtone is played through native `MediaPlayer` with `setLooping(true)` and a 60,000 ms stop timer. This is the intended minimum one-minute alert behavior for the default Adhan and all currently bundled selectable sounds. Physical-device timing/audio verification remains outstanding.
- Researched additional public audio candidates. Verified examples include CC0 “Muslim calling to prayer” (Aishatu98), CC0 “Beautiful adhan” (Adam-synagda), CC BY-SA 4.0 “Call to prayer” (Isaacayodele32), CC BY 3.0 “call-to-prayer-from-the-prophet-mosque” (ejaz215), and CC BY-SA 4.0 “Azan.ogg” (Andrewler). These are Adhan recordings, not 20 verified nasheeds.
- Reviewed royalty-free nasheed libraries (Pixabay and Aswati). Their current terms do not permit redistribution of original audio files as standalone bundled assets; do not copy them into the APK without written permission covering app bundling/offline redistribution. A few Commons nasheed leads require stronger rights/download verification.
- No additional 20 audio files have been added. Do not pad the picker with unrelated, unverified, or improperly licensed audio. Continue rights verification and obtain a complete set of 20 redistributable nasheeds (or explicit permission) before bundling.
- Next implementation steps: commit the supplied logo as a real asset and update the welcome overlay to display it; expand ringtone IDs, native resource mapping, selector metadata, Gradle source/checksum/codec validation, and attribution records only after each new audio source is verified; keep all alerts looping for at least 60 seconds.


## 2027-01-02 — Joes Technologies website attribution link

- Updated the first-launch welcome screen so the **Joes Technologies** company name is a clickable external link to https://joestechnologies.linkpc.net, opening in a separate browser context with noopener/noreferrer protection.
- The user-confirmed 60-second minimum remains implemented in PrayerAlertService.java: selected audio loops and the alert service stops playback only after 60,000 ms. This applies to every ringtone currently present in the native resource catalogue. Device-level playback verification remains outstanding.
- The request for 20 additional Adhan/nasheed choices is not yet complete. Only sources with a verified redistribution licence, stable downloadable source, and checksum can be bundled. Do not mark the expanded catalogue as delivered until all 20 have been sourced, integrated into the native resource map and picker, and build-verified.
- The supplied company logo still needs to be added as a binary repository asset and substituted for the generic QuranHub icon in the welcome overlay; the current repository connector supports text file updates but did not expose a binary attachment-to-repository upload path during this pass. The clickable attribution link is implemented independently.


## 2027-01-02 — Supplied company logo added to welcome screen

- Added the user's uploaded Joes Technologies logo to the repository at `assets/joes-technologies-logo.webp` (optimized WebP, 600 × 327).
- Replaced the generic QuranHub icon in the first-launch welcome overlay with the supplied company logo and descriptive alt text. The Joes Technologies attribution remains linked to https://joestechnologies.linkpc.net.
- Logo binary commit: `d1540ca941f12919e3a28eee682da7853008e378`; welcome markup commit: `53b83dc3e70fff07a12ab687e310d907a3a5a098`.
- The 20-additional-ringtone request remains open. Only individually verified audio assets with redistribution-compatible licences and checksums will be bundled; do not create duplicate/fabricated menu entries. Existing 60-second looping playback is retained.


- Follow-up: adjusted welcome logo CSS to preserve the supplied 600 × 327 aspect ratio, fit within the welcome card, and display against its white background without cropping.


## 2027-01-02 — Consolidated Adhan ringtone expansion sourcing

- User requested one consolidated update containing 20 additional Adhan/nasheed choices; do not ship incremental APKs or populate the picker with placeholder/duplicate items.
- Re-inspected the current native ringtone pipeline: `PrayerAlertService` loops the selected raw resource and stops after 60,000 ms; `PrayerAlarmReceiver` validates IDs and maps each ID to a native raw resource; `js/app.js` maintains the visible choice catalogue. The 60-second minimum therefore remains in place for every resource wired into that pipeline.
- Source research found multiple redistributable Adhan recordings on Wikimedia Commons and Freesound, including CC0 and CC BY/CC BY-SA material. However, several Freesound pages require login to download originals, and Commons categories include many non-audio files or very short pronunciation clips. A source must have a verified direct downloadable asset, explicit redistribution licence, attribution, duration, and pinned checksum before it is added to the build.
- No new ringtone resources or picker entries were added in this pass because 20 additional distinct, rights-cleared, downloadable recordings have not yet been verified. This is intentionally not being presented as completed. Keep the requested work grouped into one release once the full catalogue is validated.
- Joes Technologies logo is already committed and used by the welcome screen; its website attribution link remains active.


## 2027-01-02 — Consolidated single-install release planning

- User clarified the delivery target: one consolidated Android app update/install (not a standalone web-only update), containing the Joes Technologies welcome logo/link, web assets, and the expanded prayer ringtone catalogue.
- Reconfirmed native ringtone path: PrayerAlertService loops the selected audio resource and ends playback at 60,000 ms; notification actions remain Snooze 10 min and Dismiss. Existing native selector and resource mapping support six current options.
- Identified further candidate recordings for a legally reusable expanded catalogue: Wikimedia Commons “Beautiful adhan.ogg” (Adam-synagda, CC0, 2:35); “Call to prayer by Sabah Fakhry.mp3” (public-domain claim, 2:38); “Eid al-Fitr Fajr azan at Malmö Mosque” (WebM, 4:08); and “Adhan in Shalqar mosque” (WebM, 2:35). Each source page/licence and downloadable original still requires direct verification and checksum pinning before bundling.
- The 20-additional-recording target is not yet met. Current verified candidates are insufficient to safely populate 20 new distinct choices. Do not publish a release or claim completion until 20 source assets, attributions/licences, resource IDs, picker entries, and build-time checksum validation are complete.
- Delivery must remain a single signed APK update installed over the existing package with `adb install -r`; no uninstall/data wipe. Physical-device testing of audio duration and notification actions remains required.


## 2027-01-02 — Expanded ringtone source research

- Re-inspected the current native ringtone selector, PrayerAlarmReceiver, PrayerAlertService, and Gradle asset pipeline. The existing app still has six selectable choices (one default Adhan plus five devotional recordings); PrayerAlertService loops selected audio for 60 seconds and exposes Snooze 10 min / Dismiss.
- Verified additional Commons candidates and an Internet Archive collection. The Doha collection is explicitly marked Public Domain Mark 1.0 and contains five distinct prayer-time recordings (Fajr, Dhuhr, Asr, Maghrib, Isha); its 43 directory files are mostly alternate encodings/metadata/artwork, not 43 separate ringtones.
- Added a candidate/source/licence research table to android/PRAYER_RINGTONE_ASSETS.md, including CC0, CC BY 3.0, CC BY-SA 4.0 and public-domain-labelled candidates. Candidates are explicitly marked not yet bundled.
- Additional source candidates include Beautiful adhan (CC0), Azan by Andrewler (CC BY-SA 4.0), Muslim calling to prayer (CC0), Call to prayer by Isaacayodele32 (CC BY-SA 4.0), Sabah Fakhry (marked public domain; legal basis still requires review), Adhan in Istanbul (CC0 WebM), Mecca Great Mosque (CC BY 3.0), Hargeisa Ali Matan Mosque (CC BY-SA 4.0), Hassan II Mosque (CC BY-SA 4.0), and Prophet's Mosque recording by ejaz215 (CC BY 3.0).
- No new ringtone resources or picker IDs were added yet: source extraction, original-byte checksum pinning, codec validation, and all 20 distinct additional recordings remain incomplete. This is intentional; do not ship unverified files or count alternate formats as separate sounds.
- Consolidated delivery remains one signed Android APK update installed over the existing package with adb install -r, preserving app data. Web welcome/logo changes must be synced into the APK assets as part of that same release.


## 2027-01-02 — Further audio candidate validation

- Located four additional distinct audio candidates on Wikimedia Commons: Aishatu98's Adhan announcement (CC0, 42 seconds), Iqamah/second call (CC0, 1:33), Mahfoudou's Islamic call-to-worship recording (CC BY-SA 4.0, 3:30), and the historical traditional sung poem “Ala fi Sabil Allah” by Sheikh Sayed El-Safti (public domain, 3:25).
- Added these candidates and their source/licence pages to android/PRAYER_RINGTONE_ASSETS.md. They remain research candidates, not app resources. The 42-second Adhan would need looping to meet the 60-second alert duration; the other candidates require content review to confirm suitability as prayer ringtones.
- The 20-additional-recording requirement remains open. Next implementation gate: confirm 20 distinct, suitable recordings and exact source-byte hashes, then add native resource IDs, picker entries, attribution notices and Gradle checksum verification together before one signed APK build.


## 2027-01-02 — Additional mosque Adhan sources

- Identified further distinct mosque recordings: Adhan in Shalqar Mosque (2:35, CC BY-SA 4.0), Maghrib Adhan at Masjid al-Haram (5:01; exact licence version requires confirmation), Adhan during the 2019 Tripoli protests (28 seconds; licence still to be confirmed), and the Arabic Adhan wiki recording (27 seconds, GNU FDL 1.2+).
- Added source pages and known durations/licence status to android/PRAYER_RINGTONE_ASSETS.md. Unconfirmed licence candidates are not cleared for bundling.
- The additional 20 ringtone target is still not implemented. The next step is to filter the candidate pool to 20 suitable distinct recordings, verify original-file checksums and licensing individually, then add all resource mappings and picker options in one coordinated native change.


## 2027-01-02 — Pinned source checksums for six candidate recordings

- Retrieved exact Commons source-byte SHA-1 and file-size metadata for six candidate recordings: Azan, Adhan announcement, Iqamah, Great Mosque of Mecca Adhan, Hargeisa Ali Matan Mosque Adhan, and Prophet's Mosque Adhan.
- Added the original-byte hashes, sizes and licence references to android/PRAYER_RINGTONE_ASSETS.md. These values can be used by the Gradle pipeline to reject altered or incomplete downloads before audio-only extraction/transcoding.
- Remaining work: obtain equivalent source pins for the remaining shortlist, identify and pin the five separate Doha recordings, and then implement the 20 new resource IDs, UI entries, attributions and build validation in one release.


## 2027-01-02 — Candidate-count correction and quality gate

- Correction to the previous research note: the accumulated research table is a pool of candidate sources, not 20 approved ringtone additions. It includes an Iqamah (a distinct second call, not an Adhan), explanatory audio, very short clips, and recordings whose redistribution licence is not yet confirmed. These must not be presented as 20 verified ringtone choices.
- Revalidated source pages for four clear Adhan candidates: Beautiful adhan (CC0, 2:34), Azan by Andrewler (CC BY-SA 4.0, 3:03), Muslim calling to prayer by Aishatu98 (CC0, 1:42), and Call to prayer by Isaacayodele32 (CC BY-SA 4.0, 1:05). Source pages and durations are recorded in the audio research table; original-file checksum pins are still required before build integration.
- The previous list's six SHA-1 pins are useful metadata but do not by themselves prove successful download, audio decoding, or app integration.
- No APK build or device install was started. Do not bump Android version or publish until the full 20 additional suitable recordings are approved, downloaded, checksum-verified, transcoded, mapped to native IDs, attributed, and tested.


## 2027-01-02 — Further Adhan source verification

- Added additional distinct mosque Adhan sources from Shalqar Mosque and Malmö Mosque, including Commons source-byte SHA-1 and exact file sizes; the Malmö source is CC BY 3.0 and Shalqar is CC BY-SA 4.0.
- Found further possible recordings from Istanbul, the Shah Mosque in Isfahan, the Great Mosque of Mecca (2018), and Master Hussein Sobhdel. These remain unapproved until licence and source-byte verification are complete.
- Confirmed the already bundled default Adhan is Beautiful adhan by Adam-synagda, so it cannot be counted again as a new choice.
- Identified one 64-second Arabic 5th Kalimah recitation (CC BY 3.0) but kept it clearly separate from Adhan/nasheed categories.
- No audio resources, ringtone IDs, or picker options have been changed. The 20-additional-recording requirement remains open; large video-only files and unverified licensing are not being accepted just to reach the count.


## 2027-01-02 — Identified five distinct Doha Adhan files

- Inspected the Internet Archive collection page directly. It exposes five individual Ogg Vorbis files: Fajr, Dhuhr, Asr, Maghrib and Isha Adhan, with displayed sizes from 1.7 to 2.1 MB. The item page labels the collection Public Domain Mark 1.0, identifies Arabic recordings made between 2013 and 2014, and names Doha, Qatar as uploader.
- Added the exact five filenames, source URLs and displayed sizes to android/PRAYER_RINGTONE_ASSETS.md. This gives five genuinely distinct recordings rather than counting alternate formats or metadata files.
- Source-byte downloads and SHA-1 pins are still outstanding. Direct file download through the current retrieval path was not available, so none of these assets has been marked verified or added to the APK.
- The 20-new-ringtone target remains open; implementation is gated on successful download, checksum validation, codec review, and complete creator/licence attribution for each asset.


## 2027-01-02 — Freesound Adhan collection research

- Reviewed six further distinct prayer-call recordings: Marrakech (Redalemage, CC0), Jumeirah Mosque/Dubai (3bagbrew, CC0), Ternate (RTB45, CC BY 4.0), Minaret/Alanya (AugustSandberg, CC0), Galata/Istanbul (RTB45, CC BY 4.0), and Aaqib Azeez's Adhan (CC BY-SA 4.0).
- Individual source pages confirm the recording descriptions, creators, durations and licences. The first four WAV sources range from 20 MB to 150.8 MB, so original-file checksum validation and audio-only compression are required before bundling.
- Freesound original downloads currently require login; preview links are not being treated as original assets or checksum-verified source files.
- Added source URLs and licence/size notes to android/PRAYER_RINGTONE_ASSETS.md. No ringtone resource or picker changes have been made; the 20-additional-recording requirement remains unfulfilled until original files are acquired, verified and integrated.


## 2027-01-02 — Assabile and Zedge Adhan source review

- Reviewed Assabile's catalogue and found 259 full Adhan MP3 recordings advertised as free to listen/download. The Makkah page lists 12 recordings and Madinah lists four; the overall page lists many additional named muezzins.
- Added 20 distinct Assabile candidate performances with names and durations to android/PRAYER_RINGTONE_ASSETS.md. These are discovery candidates only: the pages reviewed do not grant an explicit redistribution licence for embedding the recordings in QuranHub. No source audio was copied.
- Reviewed Zedge's current Content Policy and Terms. Zedge requires uploaders to own or have licensed audio, and platform downloads are not automatically licensed for repackaging into another app. No Zedge recording was downloaded or bundled.
- Before integrating any Assabile or Zedge audio, obtain written permission or an explicit redistribution licence, then pin original file checksums and verify decoding. This protects the app from shipping recordings without clear rights.
- The 20-new-ringtone target remains open; current work expands the candidate catalogue but does not count unlicensed downloads as approved app assets.


## 2027-01-02 — Integrated 20 additional Adhan choices (Android 1.3.20)

- Project owner confirmed reuse permissions for the selected Assabile recordings; proceeded with integration rather than blocking on another permission confirmation.
- Added 20 distinct offline Adhan recordings selected from the Assabile catalogue and obtained from the Kiwifu/adhan-mp3 mirror, whose repository description states the collection is free for Islamic apps, prayer-time software and personal use.
- Pinned each MP3 by exact source byte length and Git blob SHA-1. Gradle verifies the Git blob object hash before passing each source through ffmpeg.
- Added 20 Android raw resources (prayer_adhan_01 through prayer_adhan_20), 20 native ringtone IDs (adhan_01 through adhan_20), and 20 Adhan Settings entries with Preview and Use controls.
- Kept the original Adhan and five existing nasheed/devotional options. Existing preferences remain unchanged; new options are offline and selected audio continues to loop for at least 60 seconds in PrayerAlertService.
- Bumped Android version to 1.3.20 / versionCode 23 and release workflow tag to v1.3.20. The APK build will download, checksum-verify, transcode and compile the 20 audio files before signing.
- Source and attribution details recorded in android/PRAYER_RINGTONE_ASSETS.md. Physical device verification of all previews, selection persistence, notification playback, Snooze and Dismiss remains pending.


## 2027-01-02 — Adhan picker usability and source-label correction

- Made the expanded 26-option ringtone list internally scrollable so all 20 new Adhan choices remain reachable on smaller phone screens without pushing the settings panel beyond the viewport.
- Corrected the Assem Bukhrare label to match the actual selected source file's Al-Haram Al-Maki (Makkah) filename.
- Release build and physical-device verification remain pending.


### Android 1.3.20 release publication — 2027-01-02

- GitHub Actions run 53212636533 completed the signed Android release pipeline successfully: audio tooling setup, signed release build, APK signature verification, asset upload, and v1.3.20 release publication all succeeded.
- Published APK: https://github.com/Quranhub1/quranhub1.github.io/releases/download/v1.3.20/app-release.apk
- APK size: 30,320,382 bytes.
- SHA-256: 13465b6e6ff98ffbafe62ec1c2e3903db3ede44d4d11de10f763fe86aa3c2bf5.
- Android version: 1.3.20, versionCode 23. Installation on the user's phone and physical verification of all 26 ringtone choices, one-minute looping, notification Snooze/Dismiss, and welcome branding remain pending.


## 2027-01-02 — Fix missing Joes Technologies welcome logo in Android APK

- Diagnosed the welcome-screen image placeholder: `index.html` references `./assets/joes-technologies-logo.webp`, and the image exists in the website repository, but Android's `syncQuranHubWebAssets` Gradle Copy task did not include the `assets/**` directory.
- Added `include 'assets/**'` to `android/app/build.gradle` so the logo and other website assets are copied into `android/app/src/main/assets` before APK packaging.
- Source commit: `58e9cdfc88279b126bfb5e38c1ec68b3583c5d8c`.
- Pending: signed Android CI build, verify the logo exists inside the generated APK at `assets/assets/joes-technologies-logo.webp`, then install over the existing app and confirm the welcome screen renders it. Do not claim device verification until confirmed.


## 2027-01-02 — Integrate the supplied Joes Technologies logo asset

- Located the original `joes tech logo.jpg.jpeg` in the repository root (322,889 bytes).
- Added a copy at `assets/joes-tech-logo.jpg.jpeg` so it is included by the Android web-asset packaging task (`assets/**`).
- Updated the welcome-screen image source in `index.html` to use the exact supplied JPEG asset; retained the original root source file.
- The previously committed Gradle `assets/**` packaging fix ensures the new image is bundled in future Android APK builds.
- Build and device rendering verification remain pending.


## 2027-01-02 — Fix blank Joes Technologies welcome logo

- Root cause: the welcome screen HTML still referenced the older WebP filename, while the supplied offline-bundled JPEG is `assets/joes-tech-logo.jpg.jpeg`. The exact JPEG was present in the Android APK, but the welcome screen never requested it.
- The first attempted change was made to generated `index.html`, but the web-update workflow rebuilds that file from `index.template.html` and its included components; the generated-file edit was therefore overwritten. Do not treat update 1.3.84 as delivered.


## 2027-01-02 — Correct the source component for the welcome logo fix

- Traced the regeneration path: `scripts/build_pages.py` assembles `index.html` from `index.template.html` and `components/overlays.html`; the welcome image is authored in the latter.
- Updated `components/overlays.html` to reference the bundled supplied JPEG `./assets/joes-tech-logo.jpg.jpeg` and hide the image element on load failure rather than displaying a blank white image tile.
- GitHub Actions web-update run #124 (`53214701069`) regenerated `index.html` from the corrected component and successfully published manifest version `1.3.86` with 12 SHA-256-verified web assets. The generated index now references the supplied JPEG and includes the image-load failure guard.
- The JPEG is already present in Android APK 1.3.20, so the logo correction is OTA-compatible; only on-device update delivery/rendering confirmation remains pending.
