# QuranHub bundled Adhan audio

The Android build downloads the recording into `app/src/main/res/raw/adhan.ogg` from Wikimedia Commons and verifies its pinned byte length and SHA-1 before packaging.

- Recording: “Beautiful adhan.ogg”
- Author: Adam-synagda
- Source: https://commons.wikimedia.org/wiki/File:Beautiful_adhan.ogg
- License: CC0 1.0 Universal Public Domain Dedication
- Original file: https://upload.wikimedia.org/wikipedia/commons/b/b0/Beautiful_adhan.ogg
- Expected bytes: 1,229,032
- SHA-1: `a1fa4fd942401922c5c3301816384aae86956522`

The audio is bundled in the Android APK; prayer notifications do not need an internet connection to play it.
