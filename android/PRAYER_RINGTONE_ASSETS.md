# Prayer ringtone audio assets

QuranHub includes the existing Arabic Adhan plus five short vocal/devotional ringtone choices. The five added recordings are fetched from Wikimedia Commons during the Android build, checked against their published source SHA-1 values where available (and source-size bounds), then trimmed to the first 24 seconds and transcoded to mono Ogg/Vorbis at 44.1 kHz. The resulting app resources are bundled offline.

| Resource | Recording / creator | Source | License |
|---|---|---|---|
| `prayer_nasheed_1.ogg` | **Alhamdulilah (vocal-only nasheed)** — SyedsLife / Jawad Syed | https://commons.wikimedia.org/wiki/File:Jawad_Syed_-_Alhamdulilah_(Vocal_Only_Nasheed).flac | CC BY 3.0 |
| `prayer_nasheed_2.ogg` | **Fedai** — Ali Ismail | https://commons.wikimedia.org/wiki/File:Fedai.ogg | Public domain, as released by the author |
| `prayer_nasheed_3.ogg` | **Ramadan Masnavi recitation** — Saeed Hatamzadeh-Varmazyar | https://commons.wikimedia.org/wiki/File:MasnaviRamazaan-BaazKhaani160.ogg | CC BY-SA 4.0 |
| `prayer_nasheed_4.ogg` | **Praise God Before Dawn** — Yyaabb | https://commons.wikimedia.org/wiki/File:Praise_God_before_dawn.wav | CC BY-SA 4.0 |
| `prayer_nasheed_5.ogg` | **Azaan Maahur** — Saeed Hatamzadeh-Varmazyar | https://commons.wikimedia.org/wiki/File:AzaanMaahur.ogg | CC BY-SA 4.0 |

The CC BY 3.0 recording is attributed to SyedsLife. The CC BY-SA 4.0 recordings remain under CC BY-SA 4.0 after trimming/transcoding. Attribution and license details are preserved here; the creators do not endorse QuranHub. The public-domain declaration for Fedai is recorded on its Wikimedia Commons file page.

The default `adhan.ogg` remains the separately bundled CC0 recording documented in `ADHAN_ASSET.md`.

## License references

- CC BY 3.0: https://creativecommons.org/licenses/by/3.0/
- CC BY-SA 4.0: https://creativecommons.org/licenses/by-sa/4.0/
- CC0 1.0: https://creativecommons.org/publicdomain/zero/1.0/

