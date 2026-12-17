        // Android WebView bridge adapter. MainActivity exposes downloadAudio(url, key)
        // and reports completion through onNativeAudioSaved/onNativeAudioFailed.
        const pendingAndroidAudioDownloads = new Map();
        window.onNativeAudioSaved = function(key, localUrl) {
            const pending = pendingAndroidAudioDownloads.get(key);
            if (!pending) return;
            clearTimeout(pending.timeout);
            pendingAndroidAudioDownloads.delete(key);
            pending.resolve(localUrl);
        };
        window.onNativeAudioFailed = function(key, message) {
            const pending = pendingAndroidAudioDownloads.get(key);
            if (!pending) return;
            clearTimeout(pending.timeout);
            pendingAndroidAudioDownloads.delete(key);
            pending.reject(new Error(message || 'Android audio download failed'));
        };
        window.onNativeAudioProgress = function(key, loaded, total) {
            const pending = pendingAndroidAudioDownloads.get(key);
            if (pending && typeof pending.onProgress === 'function') pending.onProgress(loaded, total);
        };
        function reciterNameForId(id) { const reciter = RECITERS.find(item => Number(item.id) === Number(id)); return reciter ? reciter.name : 'Reciter_' + id; }

        function downloadAudioWithAndroid(audioUrl, key, surahName, reciterName) {
            return new Promise((resolve, reject) => {
                const bridge = window.QuranHubNative;
                if (!bridge || typeof bridge.downloadAudio !== 'function') {
                    reject(new Error('Android audio bridge is unavailable. Reopen the installed Qurabhub app.'));
                    return;
                }
                if (pendingAndroidAudioDownloads.has(key)) {
                    reject(new Error('This audio is already being downloaded.'));
                    return;
                }
                const timeout = setTimeout(() => {
                    pendingAndroidAudioDownloads.delete(key);
                    reject(new Error('Audio download timed out. Check your connection and retry.'));
                }, 180000);
                pendingAndroidAudioDownloads.set(key, { resolve, reject, timeout });
                try {
                    bridge.downloadAudio(audioUrl, key, surahName, reciterName);
                } catch (error) {
                    clearTimeout(timeout);
                    pendingAndroidAudioDownloads.delete(key);
                    reject(error);
                }
            });
        }

        let currentSurahNumber = 0;
        let isPlaying = false;
        let audioReady = false;
        const MODES = ['shuffle', 'repeat-all', 'repeat-one'];
        let playbackMode = storageGet('quranhub_playbackMode') || 'single';
        let pendingStartTime = 0;
        let lastSave = 0;
        const audioPlayer = document.getElementById('audioPlayer');
        if (audioPlayer) audioPlayer.addEventListener('error', audioError);

            let audioTriedFallback = false;
            let currentObjectUrl = null;
        let audioLoadToken = 0;

        function setPlayIcon(playing) {
            const icon = document.getElementById('playPauseIcon');
            if (playing) { icon.classList.remove('fa-play'); icon.classList.add('fa-pause'); }
            else { icon.classList.remove('fa-pause'); icon.classList.add('fa-play'); }
        }

        function playSurah(number, name, startTime) {
            saveSurahForever(number);
            currentSurahNumber = number;
            pendingStartTime = startTime || 0;
            audioTriedFallback = false;
            audioLoadToken++;
            stopVerseMode();
            document.getElementById('audioPlayerTitle').textContent = `Surah ${name}`;
            document.getElementById('audioPlayerSubtitle').textContent = currentReciterName;
            document.getElementById('audioPlayerBar').classList.add('active');
            document.body.classList.add('audio-player-active');
            document.getElementById('progressFill').style.width = '0%';
            document.getElementById('currentTime').textContent = '0:00';
            document.getElementById('totalTime').textContent = '0:00';

            audioPlayer.pause();
            audioReady = false;
            audioPlayer.removeAttribute('src');
            audioPlayer.loop = (playbackMode === 'repeat-one');
            setPlayIcon(false);
            isPlaying = false;
            document.getElementById('audioEqualizer').classList.add('paused');
            document.getElementById('audioPlayerSubtitle').style.color = '';
            document.getElementById('audioPlayerSubtitle').textContent = currentReciterName + ' · preparing audio…';

            loadReciterAudio(currentReciterId, number, name, false);
        }

        async function getChapterAudioUrl(reciterId, number) {
            try {
                const response = await fetch(AUDIO_API + '/' + reciterId + '/' + number + '?language=en');
                if (!response.ok) throw new Error('Reciter audio lookup failed: HTTP ' + response.status);
                const data = await response.json();
                const url = data && data.audio_file && data.audio_file.audio_url;
                if (!url) throw new Error('The recitation API returned no complete-Surah audio URL');
                return url;
            } catch (lookupError) {
                if (Number(reciterId) === 3) return AUDIO_BASE + '/' + String(number).padStart(3, '0') + '.mp3';
                throw lookupError;
            }
        }

        async function isReciterAudioSaved(reciterId, number) {
            const key = reciterId + ':' + number;
            try {
                if (window.QuranHubNative && typeof window.QuranHubNative.getAudioUrl === 'function') return !!window.QuranHubNative.getAudioUrl(key, surahs[number - 1].name, reciterNameForId(reciterId));
                const blob = await getAudioBlob(key);
                return !!(blob && blob.size >= 1024);
            } catch (error) { console.warn('Could not verify saved reciter audio:', error); return false; }
        }

        async function loadReciterAudio(reciterId, number, name, autoStart) {
            const token = audioLoadToken;
            const key = reciterId + ':' + number;
            let streamUrl = null;
            try {
                // Native Android files are the primary offline store. Play them directly
                // instead of copying large MP3s into IndexedDB a second time.
                if (window.QuranHubNative && typeof window.QuranHubNative.getAudioUrl === 'function') {
                    const nativeUrl = window.QuranHubNative.getAudioUrl(key, name, reciterNameForId(reciterId));
                    if (nativeUrl) {
                        document.getElementById('audioPlayerSubtitle').textContent = name + ' • saved on this device';
                        loadAndPlay(nativeUrl, () => showAudioError('The saved audio for ' + name + ' could not be played.'), autoStart);
                        return;
                    }
                }

                let blob = null;
                try { blob = await getAudioBlob(key); } catch (e) { blob = null; }
                if (token !== audioLoadToken) return;

                // Always use the selected reciter's complete chapter recording.
                if (!blob) {
                    streamUrl = await getChapterAudioUrl(reciterId, number);
                    document.getElementById('audioPlayerSubtitle').textContent = 'Downloading complete Surah by ' + name + '…';

                    try {
                        if (window.QuranHubNative && typeof window.QuranHubNative.downloadAudio === 'function') {
                            document.getElementById('audioPlayerSubtitle').textContent = 'Downloading ' + name + ' to device storage…';
                            const localUrl = await downloadAudioWithAndroid(streamUrl, key, name, reciterNameForId(reciterId));
                            if (!localUrl) throw new Error('Android did not return the saved audio location');
                            if (token !== audioLoadToken) return;
                            document.getElementById('audioPlayerSubtitle').textContent = name + ' • saved on this device';
                            // Play the native file directly. Copying a complete Surah into a
                            // second in-memory Blob wastes RAM on lower-memory Android phones.
                            loadAndPlay(localUrl, () => showAudioError('The downloaded audio for ' + name + ' could not be played. Please download it again.'), autoStart);
                            return;
                        } else {
                            blob = await fetchAudioBlobWithProgress(streamUrl);
                        }
                        if (!blob || !blob.size) throw new Error('Audio file is empty');
                    } catch (downloadError) {
                        if (token !== audioLoadToken) return;
                        console.warn('Selected reciter download failed:', downloadError);
                        if (window.QuranHubNative) {
                            document.getElementById('audioPlayerSubtitle').textContent =
                                name + ' · download failed (' + downloadError.message + ') — trying online playback';
                            // A storage or mirror failure should not prevent listening while online.
                            loadAndPlay(streamUrl, () => showAudioError(
                                'Download failed: ' + downloadError.message + '. Online playback also failed; check your connection and storage.'
                            ), autoStart);
                            return;
                        }
                        // Browsers may block cross-origin downloads; streaming remains available,
                        // but the interface explicitly marks it as not saved for offline use.
                        document.getElementById('audioPlayerSubtitle').textContent = name + ' · download blocked; streaming only (not saved offline)';
                        loadAndPlay(streamUrl, () => showAudioError('Could not play the complete Surah for ' + name + '. Try another reciter or check your connection.'), autoStart);
                        return;
                    }

                    if (token !== audioLoadToken) return;
                    try {
                        await saveAudioBlob(key, blob);
                        document.getElementById('audioPlayerSubtitle').textContent = name + ' • saved on this device';
                    } catch (saveError) {
                        console.warn('Selected reciter audio downloaded but could not be saved:', saveError);
                        document.getElementById('audioPlayerSubtitle').textContent = name + ' • downloaded for this session only';
                    }
                } else {
                    document.getElementById('audioPlayerSubtitle').textContent = name + ' • saved on this device';
                }

                if (token !== audioLoadToken) return;
                if (currentObjectUrl) { try { URL.revokeObjectURL(currentObjectUrl); } catch (e) {} }
                currentObjectUrl = URL.createObjectURL(blob);
                loadAndPlay(currentObjectUrl, () => {
                    if (streamUrl) {
                        document.getElementById('audioPlayerSubtitle').textContent = name + ' • streaming (not saved offline)';
                        loadAndPlay(streamUrl, () => showAudioError('Could not play the complete Surah for ' + name + '.'), autoStart);
                    } else {
                        showAudioError('The saved audio for ' + name + ' could not be played. Please download it again.');
                    }
                }, autoStart);
            } catch (error) {
                if (token !== audioLoadToken) return;
                console.warn('Selected reciter audio load failed:', error);
                showAudioError('Unable to load the complete Surah for ' + name + '. Choose another reciter or try again later.');
            }
        }

        function loadAndPlay(url, onFail, autoStart) {
            const shouldAutoStart = autoStart !== false;
            const onCanPlay = () => {
                audioPlayer.removeEventListener('canplay', onCanPlay);
                audioPlayer.removeEventListener('error', onError);
                clearTimeout(timeout);
                audioReady = true;
                if (!shouldAutoStart) {
                    isPlaying = false;
                    setPlayIcon(false);
                    updateEqualizer();
                    const subtitle = document.getElementById('audioPlayerSubtitle');
                    if (subtitle && !subtitle.textContent.includes('ready — press Play')) {
                        subtitle.textContent += ' · ready — press Play';
                    }
                    return;
                }
                const p = audioPlayer.play();
                if (p && typeof p.then === 'function') {
                    p.then(() => { isPlaying = true; setPlayIcon(true); updateEqualizer(); })
                     .catch(error => {
                        isPlaying = false;
                        audioReady = false;
                        setPlayIcon(false);
                        updateEqualizer();
                        const reason = error && error.message ? error.message : 'Playback was rejected by the device.';
                        showAudioError('Audio loaded but playback could not start: ' + reason + '. Press Play to retry.');
                     });
                }
            };
            const onError = () => {
                audioPlayer.removeEventListener('canplay', onCanPlay);
                audioPlayer.removeEventListener('error', onError);
                clearTimeout(timeout);
                if (onFail) onFail();
            };
            const timeout = setTimeout(() => {
                audioPlayer.removeEventListener('canplay', onCanPlay);
                audioPlayer.removeEventListener('error', onError);
                if (onFail) onFail();
            }, 15000);
            audioPlayer.addEventListener('canplay', onCanPlay, { once: true });
            audioPlayer.addEventListener('error', onError, { once: true });
            audioPlayer.src = url;
            audioPlayer.load();
        }

        const AUDIO_DB_NAME = 'quranhub_audio';
        const AUDIO_STORE_NAME = 'files';
        let _audioDb = null;
        let _audioPersistenceRequested = false;
        async function requestAudioStoragePersistence() {
            if (_audioPersistenceRequested) return;
            _audioPersistenceRequested = true;
            try {
                if (navigator.storage && navigator.storage.persist) {
                    await navigator.storage.persist();
                }
            } catch (e) {
                console.warn('Persistent audio storage permission was not granted:', e);
            }
        }
        function openAudioDB() {
            return new Promise((resolve, reject) => {
                if (_audioDb) return resolve(_audioDb);
                if (!window.indexedDB) return reject(new Error('IndexedDB is unavailable'));
                const req = indexedDB.open(AUDIO_DB_NAME, 1);
                req.onupgradeneeded = (e) => {
                    const db = e.target.result;
                    if (!db.objectStoreNames.contains(AUDIO_STORE_NAME)) db.createObjectStore(AUDIO_STORE_NAME);
                };
                req.onsuccess = async () => {
                    _audioDb = req.result;
                    _audioDb.onversionchange = () => { _audioDb.close(); _audioDb = null; };
                    await requestAudioStoragePersistence();
                    resolve(_audioDb);
                };
                req.onerror = () => reject(req.error || new Error('Could not open audio storage'));
            });
        }
        async function saveAudioBlob(key, blob) {
            if (!blob || !blob.size) throw new Error('Cannot save an empty audio file');
            const db = await openAudioDB();
            await new Promise((resolve, reject) => {
                const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
                tx.objectStore(AUDIO_STORE_NAME).put(blob, key);
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error || new Error('Audio save failed'));
                tx.onabort = () => reject(tx.error || new Error('Audio save was interrupted'));
            });
            const saved = await getAudioBlob(key);
            if (!saved || saved.size !== blob.size) {
                throw new Error('Audio file could not be verified in device storage');
            }
            return true;
        }
        async function getAudioBlob(key) {
            try {
                const db = await openAudioDB();
                return await new Promise((resolve, reject) => {
                    const tx = db.transaction(AUDIO_STORE_NAME, 'readonly');
                    const r = tx.objectStore(AUDIO_STORE_NAME).get(key);
                    r.onsuccess = () => resolve(r.result || null);
                    r.onerror = () => reject(r.error);
                });
            } catch (e) { return null; }
        }

        const verseAudioCache = {};
        let verseQueue = [];
        let verseQueueIdx = -1;
        let verseMode = false;

        function ensureVerseAudio(number) {
            const cacheKey = currentReciterId + ':' + number;
            if (verseAudioCache[cacheKey]) return Promise.resolve(verseAudioCache[cacheKey]);
            return fetch(`${VERSE_AUDIO_API}/${currentReciterId}/by_chapter/${number}?per_page=300`)
                .then(r => r.ok ? r.json() : Promise.reject(r.status))
                .then(d => {
                    const map = {};
                    (d.audio_files || []).forEach(a => {
                        if (!a.verse_key || !a.url) return;
                        const rawUrl = a.url;
                        const audioUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl :
                            rawUrl.startsWith('//') ? 'https:' + rawUrl :
                            new URL(rawUrl, 'https://verses.quran.foundation/').href;
                        map[a.verse_key] = audioUrl;
                    });
                    verseAudioCache[cacheKey] = map;
                    return map;
                });
        }

        function clearAyahHighlight() {
            document.querySelectorAll('#visContent .vis-ayah').forEach(el => el.classList.remove('highlight'));
        }

        function highlightAyah(verseKey) {
            document.querySelectorAll('#visContent .vis-ayah').forEach(el => {
                el.classList.toggle('highlight', el.dataset.vkey === verseKey);
            });
        }

        function startVerseQueue(number, queue) {
            if (!queue.length) return;
            verseMode = true;
            verseQueue = queue;
            verseQueueIdx = 0;
            highlightAyah(queue[0].key);
            loadAndPlay(queue[0].url, () => stopVerseMode());
        }

        function stopVerseMode() {
            verseMode = false;
            verseQueue = [];
            verseQueueIdx = -1;
            clearAyahHighlight();
        }

        function advanceVerseQueue() {
            if (!verseMode || verseQueueIdx < 0) return;
            if (verseQueueIdx + 1 < verseQueue.length) {
                verseQueueIdx++;
                const it = verseQueue[verseQueueIdx];
                highlightAyah(it.key);
                loadAndPlay(it.url, () => stopVerseMode());
            } else {
                stopVerseMode();
            }
        }

        function playVerse(number, ayahNum) {
            const verseKey = number + ':' + ayahNum;
            ensureVerseAudio(number).then(map => {
                const url = map[verseKey];
                if (url) {
                    startVerseQueue(number, [{ key: verseKey, url: url }]);
                } else {
                    loadAndPlay(`${AUDIO_BASE}/${number.toString().padStart(3, '0')}.mp3`, null);
                }
            }).catch(() => {
                loadAndPlay(`${AUDIO_BASE}/${number.toString().padStart(3, '0')}.mp3`, null);
            });
        }

        function playAllVerses(number, name) {
            // The Play All action uses the full chapter recording for uninterrupted recitation.
            playSurah(number, name);
        }

        function showAudioError(message) {
            audioReady = false;
            isPlaying = false;
            document.getElementById('playPauseIcon').classList.remove('fa-pause');
            document.getElementById('playPauseIcon').classList.add('fa-play');
            document.getElementById('totalTime').textContent = 'Error';
            document.getElementById('audioEqualizer').classList.add('paused');
            document.getElementById('audioPlayerSubtitle').textContent = message;
            document.getElementById('audioPlayerSubtitle').style.color = '#ff6b6b';
        }

        function togglePlayPause() {
            if (isPlaying) {
                audioPlayer.pause();
                isPlaying = false;
                document.getElementById('playPauseIcon').classList.remove('fa-pause');
                document.getElementById('playPauseIcon').classList.add('fa-play');
                updateEqualizer();
            } else {
                if (!audioReady) {
                    showToast('Preparing the complete Surah. Please wait until it is ready.');
                    return;
                }
                if (audioPlayer.src) {
                    const playAttempt = audioPlayer.play();
                    if (playAttempt && typeof playAttempt.then === 'function') {
                        playAttempt.then(() => {
                            isPlaying = true;
                            setPlayIcon(true);
                            updateEqualizer();
                        }).catch(err => {
                            isPlaying = false;
                            setPlayIcon(false);
                            updateEqualizer();
                            const reason = err && err.message ? err.message : 'The Android audio player rejected playback.';
                            showAudioError('Playback could not start: ' + reason + '. Tap Play again, check media volume, and try another reciter if needed.');
                        });
                    }
                }
            }
        }

        function playNextSurah(loop) {
            if (currentSurahNumber < 114) {
                const nextSurah = surahs[currentSurahNumber];
                playSurah(nextSurah.number, nextSurah.name);
            } else if (loop) {
                playSurah(1, surahs[0].name);
            }
        }

        function playPreviousSurah() {
            if (currentSurahNumber > 1) {
                const prevSurah = surahs[currentSurahNumber - 2];
                playSurah(prevSurah.number, prevSurah.name);
            }
        }

        function closeAudioPlayer() {
            audioLoadToken++;
            saveLast();
            audioPlayer.pause();
            audioPlayer.src = '';
            audioReady = false;
            isPlaying = false;
            document.getElementById('audioPlayerBar').classList.remove('active');
            document.body.classList.remove('audio-player-active');
            document.getElementById('audioPlayerSubtitle').style.color = '';
        }

        function onAudioEnded() {
            isPlaying = false;
            document.getElementById('playPauseIcon').classList.remove('fa-pause');
            document.getElementById('playPauseIcon').classList.add('fa-play');
            updateEqualizer();
            if (verseMode) { advanceVerseQueue(); return; }
            if (playbackMode === 'repeat-all') {
                playNextSurah(true);
            } else if (playbackMode === 'shuffle') {
                playRandomSurah();
            } else {
                storageRemove('quranhub_last');
                loadResume();
            }
            // 'repeat-one' is handled by audioPlayer.loop, so 'ended' won't fire
        }

        function updateProgress() {
            if (!audioPlayer.duration) return;
            const current = audioPlayer.currentTime;
            const duration = audioPlayer.duration;
            const progress = (current / duration) * 100;
            document.getElementById('progressFill').style.width = progress + '%';
            document.getElementById('currentTime').textContent = formatTime(current);
            const now = Date.now();
            if (now - lastSave > 5000 && currentSurahNumber && !audioPlayer.paused) {
                saveLast();
                lastSave = now;
            }
        }

        function saveLast() {
            if (currentSurahNumber && audioPlayer.duration) {
                storageSet('quranhub_last', JSON.stringify({
                    number: currentSurahNumber,
                    time: audioPlayer.currentTime,
                    duration: audioPlayer.duration
                }));
            }
        }

        function updateDuration() {
            if (audioPlayer.duration) {
                document.getElementById('totalTime').textContent = formatTime(audioPlayer.duration);
                if (pendingStartTime && pendingStartTime < audioPlayer.duration - 1) {
                    audioPlayer.currentTime = pendingStartTime;
                    pendingStartTime = 0;
                }
            }
        }

        function seekAudio(event) {
            if (!audioPlayer.duration) return;
            const progressBar = event.currentTarget;
            const clickPosition = (event.offsetX / progressBar.offsetWidth);
            audioPlayer.currentTime = clickPosition * audioPlayer.duration;
        }

        function formatTime(seconds) {
            if (isNaN(seconds)) return '0:00';
            const mins = Math.floor(seconds / 60);
            const secs = Math.floor(seconds % 60);
            return `${mins}:${secs.toString().padStart(2, '0')}`;
        }

        function audioError() {
            const mediaError = audioPlayer && audioPlayer.error;
            const reasons = {
                1: 'Playback was interrupted.',
                2: 'A network error interrupted the audio download.',
                3: 'The audio file could not be decoded.',
                4: 'The audio source is unavailable or uses an unsupported format.'
            };
            const detail = mediaError ? (reasons[mediaError.code] || 'Unknown media error (code ' + mediaError.code + ').') : 'The audio source could not be loaded.';
            console.warn('QuranHub audio element error:', mediaError);
            isPlaying = false;
            audioReady = false;
            setPlayIcon(false);
            document.getElementById('totalTime').textContent = 'Error';
            document.getElementById('audioEqualizer').classList.add('paused');
            const subtitle = document.getElementById('audioPlayerSubtitle');
            if (subtitle) {
                subtitle.textContent = 'Audio playback failed: ' + detail;
                subtitle.style.color = '#ff6b6b';
            }
        }

        let previousVolume = 100;
        const storedVolume = storageGet('quranhub_volume');
        // Do not convert a missing value (null) to Number(null) === 0:
        // that silently muted every first-time installation.
        const savedVolume = storedVolume === null || storedVolume === undefined || storedVolume === ''
            ? 100 : Number(storedVolume);
        const volumeSlider = document.getElementById('volumeSlider');
        if (Number.isFinite(savedVolume) && savedVolume >= 0 && savedVolume <= 100) {
            audioPlayer.volume = savedVolume / 100;
            if (savedVolume > 0) previousVolume = savedVolume;
        } else {
            audioPlayer.volume = 1;
        }
        if (volumeSlider) volumeSlider.value = Number.isFinite(savedVolume) && savedVolume >= 0 && savedVolume <= 100 ? savedVolume : 100;
        function setVolume(value) {
            audioPlayer.volume = value / 100;
            storageSet('quranhub_volume', String(value));
            if (value > 0) previousVolume = value;
            document.getElementById('volumeSlider').value = value;
            if (value == 0) {
                document.getElementById('volumeIcon').classList.remove('fa-volume-up');
                document.getElementById('volumeIcon').classList.add('fa-volume-mute');
            } else {
                document.getElementById('volumeIcon').classList.remove('fa-volume-mute');
                document.getElementById('volumeIcon').classList.add('fa-volume-up');
            }
        }

        function toggleMute() {
            const volumeIcon = document.getElementById('volumeIcon');
            if (audioPlayer.volume > 0) {
                previousVolume = audioPlayer.volume * 100;
                audioPlayer.volume = 0;
                storageSet('quranhub_volume', '0');
                document.getElementById('volumeSlider').value = 0;
                volumeIcon.classList.remove('fa-volume-up');
                volumeIcon.classList.add('fa-volume-mute');
            } else {
                audioPlayer.volume = previousVolume / 100;
                storageSet('quranhub_volume', String(previousVolume));
                document.getElementById('volumeSlider').value = previousVolume;
                volumeIcon.classList.remove('fa-volume-mute');
                volumeIcon.classList.add('fa-volume-up');
            }
        }

        let playbackSpeed = 1;
        const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2];
        const savedPlaybackSpeed = Number(storageGet('quranhub_speed'));
        if (speeds.includes(savedPlaybackSpeed)) {
            playbackSpeed = savedPlaybackSpeed;
            audioPlayer.playbackRate = playbackSpeed;
            const speedButton = document.getElementById('speedBtn');
            if (speedButton) speedButton.textContent = playbackSpeed + 'x';
        }
        function toggleSpeed() {
            const speedIndex = speeds.indexOf(playbackSpeed);
            playbackSpeed = speeds[(speedIndex + 1) % speeds.length];
            audioPlayer.playbackRate = playbackSpeed;
            storageSet('quranhub_speed', String(playbackSpeed));
            document.getElementById('speedBtn').textContent = playbackSpeed + 'x';
        }

        function setPlaybackMode(idx) {
            const mode = MODES[idx];
            if (!mode) return;
            playbackMode = (playbackMode === mode) ? 'single' : mode;
            storageSet('quranhub_playbackMode', playbackMode);
            updateModeButtons();
            if (currentSurahNumber > 0) {
                audioPlayer.loop = (playbackMode === 'repeat-one');
            }
        }

        function updateModeButtons() {
            const btns = document.querySelectorAll('.mode-btn');
            btns.forEach((btn, i) => {
                btn.classList.toggle('active', playbackMode === MODES[i]);
            });
        }

        function playRandomSurah() {
            if (!surahs.length) return;
            let idx = Math.floor(Math.random() * surahs.length);
            if (surahs.length > 1 && surahs[idx].number === currentSurahNumber) {
                idx = (idx + 1) % surahs.length;
            }
            const s = surahs[idx];
            playSurah(s.number, s.name);
        }

        function updateEqualizer() {
            const equalizer = document.getElementById('audioEqualizer');
            if (isPlaying) {
                equalizer.classList.remove('paused');
            } else {
                equalizer.classList.add('paused');
            }
        }

        function populateReciters() {
            const sel = document.getElementById('reciterSelect');
            if (!sel) return;
            sel.innerHTML = RECITERS.map(r => `<option value="${r.id}">${r.name}</option>`).join('');
            sel.value = String(currentReciterId);
        }

        async function testAllReciters() {
            const chapter = currentSurahNumber || 1;
            showModal('Reciter compatibility check', '<p style="color:var(--text-secondary);margin-bottom:12px;">Checking complete-Surah audio sources for all listed reciters. This checks that each source returns playable audio metadata; it does not test your speaker volume.</p><div id="reciterTestResults"></div>');
            const target = document.getElementById('reciterTestResults');
            if (!target) return;
            target.innerHTML = RECITERS.map(r => '<div id="reciter-test-' + r.id + '" style="padding:9px;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;gap:10px;"><strong>' + r.name + '</strong><span>Checking…</span></div>').join('');
            await Promise.all(RECITERS.map(async reciter => {
                const row = document.getElementById('reciter-test-' + reciter.id);
                if (!row) return;
                const status = row.querySelector('span');
                try {
                    const url = await getChapterAudioUrl(reciter.id, chapter);
                    const playable = await new Promise(resolve => {
                        const probe = new Audio();
                        let settled = false;
                        const finish = value => {
                            if (settled) return;
                            settled = true;
                            clearTimeout(timer);
                            probe.onloadedmetadata = null;
                            probe.onerror = null;
                            probe.removeAttribute('src');
                            probe.load();
                            resolve(value);
                        };
                        const timer = setTimeout(() => finish(false), 12000);
                        probe.preload = 'metadata';
                        probe.onloadedmetadata = () => finish(probe.duration > 0);
                        probe.onerror = () => finish(false);
                        probe.src = url;
                        probe.load();
                    });
                    if (!playable) throw new Error('Audio metadata could not be loaded');
                    status.textContent = 'Compatible · audio verified';
                    status.style.color = '#4caf50';
                } catch (error) {
                    console.warn('Reciter check failed for ' + reciter.name, error);
                    status.textContent = 'Unavailable · not verified';
                    status.style.color = '#ff8a65';
                }
            }));
        }

        function changeReciter(id) {
            const resumeTime = currentSurahNumber > 0 && Number.isFinite(audioPlayer.currentTime) ? audioPlayer.currentTime : 0;
            currentReciterId = parseInt(id, 10) || 3;
            currentReciterName = (RECITERS.find(r => r.id === currentReciterId) || RECITERS[0]).name;
            storageSet('quranhub_reciter', String(currentReciterId));
            if (currentSurahNumber > 0) {
                const s = surahs[currentSurahNumber - 1];
                playSurah(s.number, s.name, resumeTime);
            } else {
                document.getElementById('audioPlayerSubtitle').textContent = currentReciterName + ' · selected';
            }
        }

        function toggleBookmark(number, prefix) {
            let bookmarks = safeLocalJSON('quranhub_bookmarks', []);
            const btn = document.getElementById('bookmark-' + (prefix || '') + number);
            const icon = btn ? btn.querySelector('i') : null;
            if (bookmarks.includes(number)) {
                bookmarks = bookmarks.filter(n => n !== number);
                if (btn) { btn.style.background = 'transparent'; btn.style.color = 'var(--text-secondary)'; btn.style.borderColor = 'var(--border-color)'; }
                if (icon) { icon.classList.remove('fas'); icon.classList.add('far'); }
            } else {
                bookmarks.push(number);
                if (btn) { btn.style.background = 'rgba(212,168,83,0.2)'; btn.style.color = 'var(--accent)'; btn.style.borderColor = 'var(--accent)'; }
                if (icon) { icon.classList.remove('far'); icon.classList.add('fas'); }
            }
            storageSet('quranhub_bookmarks', JSON.stringify(bookmarks));
            const sec = document.getElementById('savedSection');
            if (sec && sec.style.display === 'block') showSaved();
        }

        function saveSurahForever(number) {
            const bookmarks = safeLocalJSON('quranhub_bookmarks', []);
            if (!bookmarks.includes(number)) {
                bookmarks.push(number);
                storageSet('quranhub_bookmarks', JSON.stringify(bookmarks));
            }
        }

        async function onSurahCardTap(number, name) {
            const saved = await isReciterAudioSaved(currentReciterId, number);
            if (saved) playSurah(number, name);
            else downloadSurahInBackground(number, name);
        }

        async function downloadSurahInBackground(number, name) {
            saveSurahForever(number);
            setCardDownloadState(number, 'downloading');
            let completed = 0;
            let skipped = 0;
            const failures = [];
            const total = RECITERS.length;
            const status = document.getElementById('surah-audio-batch-status');
            const detail = document.getElementById('surah-audio-batch-detail');
            const progress = document.getElementById('surah-audio-batch-progress');
            const updateProgress = (message) => {
                const done = completed + skipped + failures.length;
                if (status) status.textContent = message;
                if (detail) detail.textContent = done + ' of ' + total + ' reciters processed · ' +
                    completed + ' saved · ' + skipped + ' already saved · ' + failures.length + ' failed';
                if (progress) progress.style.width = Math.round(done / total * 100) + '%';
            };

            for (const reciter of RECITERS) {
                const key = reciter.id + ':' + number;
                try {
                    const existing = await getAudioBlob(key);
                    if (existing && existing.size > 0) {
                        skipped++;
                        updateProgress(reciter.name + ' is already saved.');
                        continue;
                    }

                    updateProgress('Getting the Surah recording for ' + reciter.name + '…');
                    const audioUrl = await getChapterAudioUrl(reciter.id, number);

                    if (window.QuranHubNative && typeof window.QuranHubNative.downloadAudio === 'function') {
                        updateProgress('Downloading ' + reciter.name + ' to device storage…');
                        await downloadAudioWithAndroid(audioUrl, key, name, reciter.name);
                        const savedUrl = window.QuranHubNative.getAudioUrl(key, name, reciter.name);
                        if (!savedUrl) throw new Error('Android finished downloading but the saved file could not be verified');
                        completed++;
                        updateProgress('Saved ' + reciter.name + ' on this device.');
                        continue;
                    }

                    const blob = await fetchAudioBlobWithProgress(audioUrl);
                    if (!blob || blob.size < 1024) throw new Error('Downloaded audio is empty or incomplete');
                    await saveAudioBlob(key, blob);
                    completed++;
                    updateProgress('Saved ' + reciter.name + '.');
                } catch (error) {
                    console.warn('Reciter audio download failed:', reciter.name, error);
                    failures.push(reciter.name + ': ' + (error.message || 'download failed'));
                    updateProgress('Could not save ' + reciter.name + '; continuing with the next reciter…');
                }
            }

            const done = completed + skipped;
            const allSaved = failures.length === 0;
            setCardDownloadState(number, allSaved ? 'saved' : (done > 0 ? 'partial' : 'error'));
            const summary = 'Surah ' + name + ': ' + completed + ' newly downloaded, ' + skipped +
                ' already saved, ' + failures.length + ' unavailable.';
            if (status) status.textContent = allSaved ? 'All reciter recordings are ready offline.' : 'Download finished; unavailable reciters are listed below.';
            if (detail) detail.textContent = summary + (failures.length ? ' Unavailable: ' + failures.join('; ') : '');
            if (progress) progress.style.width = '100%';
            showToast(summary);
            if (await isReciterAudioSaved(currentReciterId, number)) playSurah(number, name);
            else showToast('The selected reciter could not be saved. Choose a compatible reciter and retry.');
        }

        function setCardDownloadState(number, state) {
            const flag = document.getElementById('surah-flag-' + number);
            if (!flag) return;
            if (state === 'downloading') flag.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
            else if (state === 'saved') flag.innerHTML = '<i class="fas fa-bookmark"></i>';
            else if (state === 'partial') flag.innerHTML = '<i class="fas fa-exclamation-triangle" style="color:#d28b24;"></i>';
            else if (state === 'error') flag.innerHTML = '<i class="fas fa-exclamation-circle" style="color:#c62828;"></i>';
        }

        function showToast(msg) {
            let t = document.getElementById('qh-toast');
            if (!t) {
                t = document.createElement('div');
                t.id = 'qh-toast';
                t.style.cssText = 'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);background:var(--card-bg);color:var(--text-primary);padding:12px 20px;border-radius:10px;z-index:9998;box-shadow:0 4px 20px rgba(0,0,0,0.4);border:1px solid var(--border-color);font-weight:600;opacity:0;transition:opacity .3s;pointer-events:none;max-width:90%;text-align:center;';
                document.body.appendChild(t);
            }
            t.textContent = msg;
            t.style.opacity = '1';
            clearTimeout(t._timer);
            t._timer = setTimeout(function() { t.style.opacity = '0'; }, 2600);
        }

