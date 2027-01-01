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



## Additional candidate recordings researched on 2027-01-02 (not bundled yet)

The following distinct recordings have discoverable source pages and reuse terms. They are research candidates only; they have not been downloaded, transcoded, checksum-pinned, or added to the app:

| Candidate | Creator / source | Duration | Published reuse terms | Source page |
|---|---|---:|---|---|
| Beautiful adhan | Adam-synagda | 2:35 | CC0 1.0 | https://commons.wikimedia.org/wiki/File:Beautiful_adhan.ogg |
| Azan | Andrewler | 3:03 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Azan.ogg |
| Call to prayer by Sabah Fakhry | Sabah Fakhry / archived YouTube source | 2:38 | Marked public domain on Commons; legal basis should be reviewed before redistribution | https://commons.wikimedia.org/wiki/File:Call_to_prayer_by_Sabah_Fakhry.mp3 |
| Call to prayer | Isaacayodele32 | 1:05 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Call_to_prayer.ogg |
| Muslim calling to prayer | Aishatu98 | 1:43 | CC0 1.0 | https://commons.wikimedia.org/wiki/File:Muslim_calling_to_prayer.ogg |
| Adhan in Istanbul | Viceskeeni2 | 0:50 | CC0 1.0; original is large WebM video | https://commons.wikimedia.org/wiki/File:Adhan_in_Istanbul.webm |
| Adhan, Great Mosque of Mecca | Seyfula Islam | 3:17 | CC BY 3.0 | https://commons.wikimedia.org/wiki/File:Adhan,_Great_Mosque_of_Mecca_-_Jan_21,_2013.webm |
| Adhan from Ali Matan Mosque, Hargeisa | Gerard van de Bruinhorst / African Studies Centre Leiden | 1:36 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:ASC_Leiden_-_van_de_Bruinhorst_Collection_-_Somaliland_2019_-_4412_-_Oriental_Hotel._Adhan_(call_to_prayer)_from_the_Ali_Matan_Mosque,_Hargeisa.webm |
| Hassan II Mosque call to prayer | Fraguando | 2:56 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Llamada_a_oraci%C3%B3n_Mezquita_Hassan_II.wav |
| Call to prayer from Prophet's Mosque | ejaz215 | 3:07 | CC BY 3.0 | https://commons.wikimedia.org/wiki/File:33937_ejaz215_call-to-prayer-from-the-prophet-s-mo.ogg |
| Adhan recordings from Doha, Qatar (five separate prayer-time recordings) | Doha, Qatar collection | multiple | Internet Archive item displays Public Domain Mark 1.0 | https://archive.org/details/adhan.recordings.from.doha.qatar |

The Doha collection contains five distinct Fajr/Dhuhr/Asr/Maghrib/Isha recordings. Its directory has 43 files, but most are alternate formats, spectrograms, metadata, or thumbnails; these must not be miscounted as 43 distinct ringtones. See https://archive.org/download/adhan.recordings.from.doha.qatar.


| Adhan announcement | Aishatu98 | 0:42 | CC0 1.0 | https://commons.wikimedia.org/wiki/File:Adhan.ogg |
| Iqamah (second call) | Aishatu98 | 1:33 | CC0 1.0 | https://commons.wikimedia.org/wiki/File:Iqamah.ogg |
| Islamic call to worship | Mahfoudou | 3:30 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Islamic_call_to_worship.oga |
| Ala fi Sabil Allah (traditional sung poem) | Sheikh Sayed El-Safti | 3:25 | Public domain (historical recording) | https://commons.wikimedia.org/wiki/File:Ala_fi_Sabil_Allah.ogg |


| Adhan in Shalqar Mosque, Kazakhstan | Original uploader | 2:35 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Adhan_in_Shalqar_mosque.webm |
| Maghrib Adhan at Masjid al-Haram, Mecca | 3omar Faruq | 5:01 | Commons page indicates a Creative Commons YouTube release; exact licence version requires confirmation | https://commons.wikimedia.org/wiki/File:Maghrib_Adhan_at_the_Masjid_al_Haram,_Mecca_-_25_Feb,_2012.webm |
| Adhan during Lebanese protests, Tripoli | باسم | 0:28 | Licence to be confirmed from source page before reuse | https://commons.wikimedia.org/wiki/File:Adhan_During_the_Lebanese_Protests_in_Tripoli_2019.webm |
| Adhan wiki (Arabic Sunni call) | Jarih | 0:27 | GNU Free Documentation License 1.2+ | https://commons.wikimedia.org/wiki/File:Adhan_wiki.oga |

Some Commons candidates are video containers or large WAV files; a build-time audio-only extraction and checksum verification step will be required. The 20-additional-recording requirement remains open until 20 distinct, usable, properly attributed assets are selected and integrated.

## Source-byte checksum pins verified from Commons metadata

| Recording | SHA-1 | Source size | Licence |
|---|---|---:|---|
| Azan — Andrewler | `ada13592b01c12b0128af40035ed7a803e08b563` | 1,473,809 bytes | CC BY-SA 4.0 |
| Adhan announcement — Aishatu98 | `b86432f1581e11f898de1dc3402af0d541af110e` | 338,741 bytes | CC0 1.0 |
| Iqamah — Aishatu98 | `563ec4bbc12c8a67ddb5c96adce597fdb526f988` | 748,447 bytes | CC0 1.0 |
| Adhan, Great Mosque of Mecca — Seyfula Islam | `818becd553dde887095641bd1c86549db44060bc` | 9,359,941 bytes | CC BY 3.0 |
| Ali Matan Mosque Adhan, Hargeisa — Gerard van de Bruinhorst / African Studies Centre Leiden | `8b8d88a45f89ffad226fa9e9430ae2e8a8b2e727` | 27,322,789 bytes | CC BY-SA 4.0 |
| Prophet's Mosque Adhan — ejaz215 | `4aa432b9e44804e7d72af4429bd743aa5fa9e3a4` | 2,974,689 bytes | CC BY 3.0 |

These hashes and sizes identify the original source files, not the trimmed Ogg resources. The build must verify the downloaded source bytes before audio extraction/transcoding. The Hargeisa and Mecca files are WebM containers; extraction must retain audio only. The Doha collection still requires selecting and pinning the five individual audio files.


## Additional Commons candidates reviewed on 2027-01-02

| Candidate | Creator / source | Duration | Licence | Source-byte SHA-1 | Source size |
|---|---|---:|---|---|---:|
| Adhan in Shalqar Mosque, Kazakhstan | Esetok | 2:35 | CC BY-SA 4.0 | 5d7301c0c142d8e5d8f281f4dd02846eaf05529b | 31,501,823 bytes |
| Eid al-Fitr Fajr Azan at Malmö Mosque | Islamic Center i Malmö - Moskén | 4:08 | CC BY 3.0 | bc75d5cee271efb67f03d3f35474a9362fce103f | 78,385,315 bytes |
| Adhan in Istanbul | Viceskeeni2 | 0:51 | CC0 1.0 | Not yet retrieved | 61.89 MB WebM |
| Tour guide recites Adhan at Shah Mosque, Isfahan | 10EldarionElessar | 0:48 | Creative Commons YouTube release; page/licence details need final review | Not yet retrieved | 25.85 MB WebM |
| Time of Adhan, Great Mosque of Mecca (2018) | M SOHAIL Ahmad | 3:09 | Creative Commons YouTube release; exact licence version needs final review | Not yet retrieved | 266.02 MB WebM |
| Adhan of Master Hussein Sobhdel | Hussein Sobhdel | 8:30 | Permission statement on Commons says free use; verify exact source terms and checksum | Not yet retrieved | 236.49 MB WebM |
| Arabic recitation of 5th Kalimah | Hawk786 | 1:04 | CC BY 3.0 | 3009d64f44b7a60a4203d39675009f6291aa1a99 | 1,003,234 bytes |

The Kalimah recording is an Arabic devotional recitation, not an Adhan or nasheed; it is recorded as a possible devotional audio candidate but must not be labelled as either. The existing default adhan.ogg is already the Beautiful adhan by Adam-synagda, so that source is not an additional ringtone. Large WebM files should be rejected unless a smaller verified audio rendition is available; downloading hundreds of megabytes for a 24-second alert clip is unnecessary.


## Internet Archive Doha collection: individually identified audio files

The collection page exposes five distinct Ogg Vorbis recordings and marks the item Public Domain Mark 1.0. These are five separate prayer-time performances, not alternate encodings of one file. Source-page listing and displayed sizes:

| Recording | Ogg source file | Displayed size | Source URL |
|---|---|---:|---|
| Fajr Adhan | Adhan_Doha_Qatar_01_Fajr_Adhan.ogg | 2.1 MB | https://archive.org/download/adhan.recordings.from.doha.qatar/Adhan_Doha_Qatar_01_Fajr_Adhan.ogg |
| Dhuhr Adhan | Adhan_Doha_Qatar_02_Dhuhr_Adhan.ogg | 1.7 MB | https://archive.org/download/adhan.recordings.from.doha.qatar/Adhan_Doha_Qatar_02_Dhuhr_Adhan.ogg |
| Asr Adhan | Adhan_Doha_Qatar_03_Asr_Adhan.ogg | 1.7 MB | https://archive.org/download/adhan.recordings.from.doha.qatar/Adhan_Doha_Qatar_03_Asr_Adhan.ogg |
| Maghrib Adhan | Adhan_Doha_Qatar_04_Maghrib_Adhan.ogg | 1.8 MB | https://archive.org/download/adhan.recordings.from.doha.qatar/Adhan_Doha_Qatar_04_Maghrib_Adhan.ogg |
| Isha Adhan | Adhan_Doha_Qatar_05_Isha_Adhan.ogg | 1.7 MB | https://archive.org/download/adhan.recordings.from.doha.qatar/Adhan_Doha_Qatar_05_Isha_Adhan.ogg |

Collection page: https://archive.org/details/adhan.recordings.from.doha.qatar. The collection page identifies the uploader as Doha, Qatar, Arabic language, recordings made between 2013 and 2014, and displays Public Domain Mark 1.0. Individual source-byte hashes and actual download/decoder validation are still required before build integration. Do not treat the item-level mark as a substitute for retaining the collection attribution and source terms.


## Freesound Adhan recordings identified on 2027-01-02

These Freesound records were reviewed through their individual sound pages. They are additional candidates, not yet downloaded or checksum-pinned. Freesound currently requires login to download the original files; preview links on the discovery page are not being substituted for original source assets.

| Recording | Creator | Duration | Licence shown on source page | Source page | File size |
|---|---|---:|---|---|---:|
| Call Of Prayer - ADHAN - Marrakech | Redalemage | 3:06 | CC0 1.0 | https://freesound.org/people/Redalemage/sounds/583206/ | 102.2 MB WAV |
| Call to Prayer, Jumeirah Mosque, Dubai | 3bagbrew | 9:58 | CC0 1.0 | https://freesound.org/people/3bagbrew/sounds/144431/ | 150.8 MB WAV |
| Sunset Adhan, Ternate, Indonesia | RTB45 | 5:52 | CC BY 4.0 | https://freesound.org/people/RTB45/sounds/255761/ | 59.3 MB WAV |
| Minaret, Alanya | AugustSandberg | 1:13 | CC0 1.0 | https://freesound.org/people/AugustSandberg/sounds/677581/ | 20.0 MB WAV |
| Adhan at Night, Galata Istanbul | RTB45 | 4:20 | CC BY 4.0 | https://freesound.org/people/RTB45/sounds/705292/ | Source size not captured |
| The Adhan - Muslim Call to Prayer | Atcovi / Aaqib Azeez | 1:26 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:The_Adhan_-_Muslim_Call_to_Prayer_-_Aaqib_Azeez.mp3 | 1.38 MB MP3 |

The Marrakech, Dubai and Ternate pages describe recordings made at actual prayer calls; Minaret is a nearby-mosque field recording. The Freesound original WAVs are large, so the build pipeline must download and checksum originals before trimming/transcoding. Do not use the third-party MP3 previews as checksum substitutes. The Aaqib Azeez file is CC BY-SA 4.0 according to current independent credits; preserve attribution and share-alike notices if selected.


## Assabile catalogue — 20 additional Adhan candidates (discovery only)

Assabile's Adhan catalogue advertises 259 full-length MP3 recordings, free to listen to and download. The Makkah category lists 12 performances, Madinah lists four, and the overall catalogue includes many named muezzins and mosque recordings. The pages do not expose an explicit redistribution licence for each recording in the material reviewed. Therefore these are discovery candidates only; they must not be copied into QuranHub until Assabile and the relevant recording/performance rightsholders grant permission or a suitable reuse licence is documented.

| # | Recording / muezzin as listed by Assabile | Duration | Catalogue/source page | Rights status |
|---:|---|---:|---|---|
| 1 | Muhammad Ramadan Saad — Makkah | 3:39 | https://www.assabile.com/adhan-call-prayer/makkah | Permission required / unverified |
| 2 | Ali Ibn Ahmad Mala — Makkah | 4:06 | https://www.assabile.com/adhan-call-prayer/makkah | Permission required / unverified |
| 3 | Ali Ibn Ahmad Mala — Makkah (recording 2) | 3:34 | https://www.assabile.com/adhan-call-prayer/makkah | Permission required / unverified |
| 4 | Ali Ibn Ahmad Mala — Makkah (recording 3) | 3:24 | https://www.assabile.com/adhan-call-prayer/makkah | Permission required / unverified |
| 5 | Ali Ibn Ahmad Mala — Makkah (recording 4) | 2:38 | https://www.assabile.com/adhan-call-prayer/makkah | Permission required / unverified |
| 6 | Ali Ibn Ahmad Mala — Makkah (recording 5) | 3:22 | https://www.assabile.com/adhan-call-prayer/makkah | Permission required / unverified |
| 7 | Ali Ibn Ahmad Mala — Makkah (recording 6) | 2:55 | https://www.assabile.com/adhan-call-prayer/makkah | Permission required / unverified |
| 8 | Ali Ibn Ahmad Mala — Makkah (recording 7) | 1:08 | https://www.assabile.com/adhan-call-prayer/makkah | Permission required / unverified |
| 9 | Muhammad Khaleel Raml — Makkah | 3:11 | https://www.assabile.com/adhan-call-prayer/makkah | Permission required / unverified |
| 10 | Nayf Fedah — Makkah | 3:30 | https://www.assabile.com/adhan-call-prayer/makkah | Permission required / unverified |
| 11 | Faruq Abdul Rahman Hadrawe — Makkah | 4:39 | https://www.assabile.com/adhan-call-prayer/makkah | Permission required / unverified |
| 12 | Assem Bukhrare — Madinah | 4:41 | https://www.assabile.com/adhan-call-prayer/madinah | Permission required / unverified |
| 13 | Unidentified muezzin — Madinah (recording 2) | 3:09 | https://www.assabile.com/adhan-call-prayer/madinah | Permission required / unverified |
| 14 | Unidentified muezzin — Madinah (recording 3) | 3:55 | https://www.assabile.com/adhan-call-prayer/madinah | Permission required / unverified |
| 15 | Unidentified muezzin — Madinah (recording 4) | 4:38 | https://www.assabile.com/adhan-call-prayer/madinah | Permission required / unverified |
| 16 | Rabeh Ibn Darah Al Jazairi — Algeria | 2:53 | https://www.assabile.com/adhan-call-prayer | Permission required / unverified |
| 17 | Ahmed El Kourdi | 3:17 | https://www.assabile.com/adhan-call-prayer | Permission required / unverified |
| 18 | Adham Al Sharqawe | 2:33 | https://www.assabile.com/adhan-call-prayer | Permission required / unverified |
| 19 | Hamza Al Majale | 2:54 | https://www.assabile.com/adhan-call-prayer | Permission required / unverified |
| 20 | Muhammad Al Damradash | 2:56 | https://www.assabile.com/adhan-call-prayer | Permission required / unverified |

These are 20 individually listed performances, not 20 approved app assets. Assabile's catalogue page describes them as free MP3 downloads but does not, by itself, grant permission to redistribute the files inside another application. The original source file URL, exact file checksum, performer/recording attribution and redistribution permission must be captured before build integration.

## Zedge source assessment

Zedge is retained as a discovery-only source. Its published Content Policy says uploaders must own or have obtained rights to uploaded audio; its Terms restrict copying/distribution of platform content except where expressly permitted. A free ringtone download from Zedge is not a licence for QuranHub to repackage it. No Zedge audio has been downloaded or approved for inclusion.
