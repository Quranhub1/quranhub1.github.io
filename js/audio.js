        // Android WebView bridge adapter. MainActivity exposes downloadAudio(url, key)
        // and reports completion through onNativeAudioSaved/onNativeAudioFailed.
        const pendingAndroidAudioDownloads = new Map();
        function formatQuranHubAudioError(error) {
            if (error && typeof error.message === 'string' && error.message) return error.message;
            if (typeof error === 'string' && error) return error;
            try {
                const encoded = JSON.stringify(error);
                if (encoded && encoded !== '{}') return encoded;
            } catch (_) {}
            return String(error || 'Unknown audio error');
        }
        window.onNativeAudioSaved = function(key, localUrl) {
            console.info('[QuranHubAudio] Native download saved', { key, hasLocalUrl: !!localUrl });
            // Always resolve the saved file against the WebView app origin. Android normally
            // returns an absolute appassets URL; this also supports older installed bridges.
            if (localUrl && localUrl.charAt(0) === '/') localUrl = new URL(localUrl, window.location.href).href;
            const pending = pendingAndroidAudioDownloads.get(key);
            if (!pending) return;
            clearTimeout(pending.timeout);
            pendingAndroidAudioDownloads.delete(key);
            pending.resolve(localUrl);
        };
        window.onNativeAudioFailed = function(key, message) {
            const detail = formatQuranHubAudioError(message);
            console.error('[QuranHubAudio] Native download failed', { key, message: detail });
            const pending = pendingAndroidAudioDownloads.get(key);
            if (!pending) return;
            clearTimeout(pending.timeout);
            pendingAndroidAudioDownloads.delete(key);
            pending.reject(new Error(detail || 'Android audio download failed'));
        };
        window.onNativeAudioProgress = function(key, loaded, total) {
            const pending = pendingAndroidAudioDownloads.get(key);
            if (pending && typeof pending.onProgress === 'function') pending.onProgress(loaded, total);
        };
        function ensureAudioDownloadProgressUI() {
            let panel = document.getElementById('quranhub-download-progress');
            if (panel) return panel;
            panel = document.createElement('div');
            panel.id = 'quranhub-download-progress';
            panel.style.cssText = 'position:fixed;left:12px;right:12px;bottom:18px;z-index:12000;background:var(--card-bg,#173326);color:var(--text-primary,#fff);border:1px solid var(--accent,#d4a853);border-radius:12px;padding:12px 14px;box-shadow:0 8px 28px rgba(0,0,0,.4);display:none;';
            panel.innerHTML = '<div id="quranhub-download-label" style="font-weight:700;font-size:14px;margin-bottom:7px;">Preparing audio…</div><div style="height:9px;background:var(--border-color,#555);border-radius:8px;overflow:hidden;"><div id="quranhub-download-fill" style="height:100%;width:0%;background:var(--accent,#d4a853);transition:width .15s;"></div></div><div id="quranhub-download-detail" style="font-size:12px;color:var(--text-secondary,#ccc);margin-top:6px;display:flex;justify-content:space-between;gap:8px;"><span>Waiting for download</span><strong id="quranhub-download-percent">0%</strong></div>';
            document.body.appendChild(panel);
            return panel;
        }

        function updateAudioDownloadProgress(label, percent, detail) {
            const panel = ensureAudioDownloadProgressUI();
            panel.style.display = 'block';
            const fill = document.getElementById('quranhub-download-fill');
            const title = document.getElementById('quranhub-download-label');
            const sub = document.getElementById('quranhub-download-detail');
            const pct = document.getElementById('quranhub-download-percent');
            const value = Number.isFinite(percent) ? Math.max(0, Math.min(100, Math.round(percent))) : null;
            if (title) title.textContent = label;
            if (fill && value !== null) fill.style.width = value + '%';
            if (pct) pct.textContent = value === null ? '…' : value + '%';
            if (sub && detail) sub.firstChild.textContent = detail;
        }

        function finishAudioDownloadProgress(message, success) {
            updateAudioDownloadProgress(message, 100, success ? 'Download complete · preparing playback' : 'Download stopped');
            const panel = document.getElementById('quranhub-download-progress');
            if (panel) setTimeout(() => { panel.style.display = 'none'; }, success ? 2200 : 5000);
        }

        const AUDIO_HEALTH_ISSUES_KEY = 'quranhub_audio_health_issues_v1';
        let audioHealthEntries = [];
        let audioHealthFilter = 'all';
        function getAudioHealthIssues() {
            try { return JSON.parse(localStorage.getItem(AUDIO_HEALTH_ISSUES_KEY) || '{}') || {}; }
            catch (_) { return {}; }
        }
        function saveAudioHealthIssues(issues) {
            try { localStorage.setItem(AUDIO_HEALTH_ISSUES_KEY, JSON.stringify(issues)); } catch (_) {}
        }
        function markAudioHealthIssue(key, reason) {
            const issues = getAudioHealthIssues();
            issues[key] = { reason: String(reason || 'Playback or integrity check failed').slice(0, 180), markedAt: Date.now() };
            saveAudioHealthIssues(issues);
        }
        function clearAudioHealthIssue(key) {
            const issues = getAudioHealthIssues();
            if (issues[key]) { delete issues[key]; saveAudioHealthIssues(issues); }
        }
        function audioHealthIdentity(key) {
            const parts = String(key).split(':').map(Number);
            const reciter = RECITERS.find(item => item.id === parts[0]);
            const surah = surahs[parts[1] - 1];
            return {
                reciterId: parts[0], surahNumber: parts[1],
                reciterName: reciter ? reciter.name : 'Reciter ' + parts[0],
                surahName: surah ? surah.name : 'Surah ' + parts[1]
            };
        }
        function audioHealthEscape(value) {
            return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
        }
        function showAudioHealth() {
            if (!window.QuranHubNative || typeof window.QuranHubNative.getAudioDiagnosticsJson !== 'function') {
                showModal('Audio Health', '<p>Audio Health management is available in the installed Android app.</p>');
                return;
            }
            let overlay = document.getElementById('qh-audio-health-overlay');
            if (!overlay) {
                overlay = document.createElement('section');
                overlay.id = 'qh-audio-health-overlay';
                overlay.className = 'qh-audio-health-overlay';
                overlay.innerHTML = '<div class="qh-audio-health-shell"><header class="qh-audio-health-header"><div><span class="qh-audio-health-kicker">QURANHUB STORAGE</span><h2>Audio Health</h2><p>Inspect saved recitations and repair damaged downloads.</p></div><button type="button" class="qh-audio-health-close" aria-label="Close Audio Health" onclick="closeAudioHealth()">×</button></header><div class="qh-audio-health-summary" id="qh-audio-health-summary"><div class="qh-audio-health-stat"><strong>—</strong><span>Saved files</span></div><div class="qh-audio-health-stat"><strong>—</strong><span>Need repair</span></div><div class="qh-audio-health-stat"><strong>—</strong><span>Storage used</span></div></div><div class="qh-audio-health-toolbar"><div class="qh-audio-health-filters" role="group" aria-label="Filter audio files"><button type="button" data-audio-filter="all" class="is-active" onclick="setAudioHealthFilter(\'all\')">All files</button><button type="button" data-audio-filter="issues" onclick="setAudioHealthFilter(\'issues\')">Needs repair</button><button type="button" data-audio-filter="stored" onclick="setAudioHealthFilter(\'stored\')">Stored</button></div><button type="button" class="qh-audio-health-scan" onclick="refreshAudioHealth()">↻ Scan</button></div><div class="qh-audio-health-notice" id="qh-audio-health-notice">Files marked for repair are listed first. A storage check verifies the encrypted copy; playback errors are also recorded here.</div><div class="qh-audio-health-actions"><button type="button" class="qh-audio-health-bulk" id="qh-audio-health-bulk" onclick="repairAllAudioHealthIssues()">Repair all damaged files</button><span id="qh-audio-health-connectivity"></span></div><div class="qh-audio-health-list" id="qh-audio-health-list"><div class="qh-audio-health-empty">Scanning saved audio…</div></div><footer class="qh-audio-health-footer"><span id="qh-audio-health-footnote">Audio remains stored privately on this device.</span></footer></div>';
                document.body.appendChild(overlay);
            }
            overlay.classList.add('is-open');
            document.body.classList.add('qh-audio-health-open');
            refreshAudioHealth();
        }
        function closeAudioHealth() {
            const overlay = document.getElementById('qh-audio-health-overlay');
            if (overlay) overlay.classList.remove('is-open');
            document.body.classList.remove('qh-audio-health-open');
        }
        function setAudioHealthFilter(filter) {
            audioHealthFilter = ['all','issues','stored'].includes(filter) ? filter : 'all';
            const overlay = document.getElementById('qh-audio-health-overlay');
            if (overlay) overlay.querySelectorAll('[data-audio-filter]').forEach(button => button.classList.toggle('is-active', button.dataset.audioFilter === audioHealthFilter));
            renderAudioHealthEntries();
        }
        function refreshAudioHealth() {
            const bridge = window.QuranHubNative;
            const list = document.getElementById('qh-audio-health-list');
            if (!bridge || !list) return;
            list.innerHTML = '<div class="qh-audio-health-empty"><i class="fas fa-spinner fa-spin"></i> Scanning encrypted audio library…</div>';
            try {
                const report = JSON.parse(bridge.getAudioDiagnosticsJson() || '{}');
                const issues = getAudioHealthIssues();
                const entries = Array.isArray(report.files) ? report.files.map(file => {
                    const identity = audioHealthIdentity(file.key);
                    const issue = issues[file.key];
                    return Object.assign({}, file, identity, {
                        needsRepair: !file.valid || !!issue,
                        reason: !file.valid ? 'Encrypted file failed its integrity check' : (issue ? issue.reason : ''),
                        saved: true
                    });
                }) : [];
                Object.keys(issues).forEach(key => {
                    if (!entries.some(entry => entry.key === key)) {
                        const identity = audioHealthIdentity(key);
                        entries.push(Object.assign({ key, bytes: 0, valid: false, needsRepair: true, reason: issues[key].reason, saved: false }, identity));
                    }
                });
                entries.sort((a,b) => Number(b.needsRepair)-Number(a.needsRepair) || a.surahNumber-b.surahNumber || a.reciterId-b.reciterId);
                audioHealthEntries = entries;
                const saved = entries.filter(entry => entry.saved).length;
                const damaged = entries.filter(entry => entry.needsRepair).length;
                const bytes = entries.reduce((sum,entry) => sum + (Number(entry.bytes)||0),0);
                const summary = document.getElementById('qh-audio-health-summary');
                if (summary) summary.innerHTML = '<div class="qh-audio-health-stat"><strong>' + saved + '</strong><span>Saved files</span></div><div class="qh-audio-health-stat ' + (damaged ? 'is-warning' : 'is-good') + '"><strong>' + damaged + '</strong><span>Need repair</span></div><div class="qh-audio-health-stat"><strong>' + formatAudioBytes(bytes) + '</strong><span>Storage used</span></div>';
                const connection = document.getElementById('qh-audio-health-connectivity');
                if (connection) connection.innerHTML = navigator.onLine ? '<i class="fas fa-wifi"></i> Online · repairs available' : '<i class="fas fa-cloud-slash"></i> Offline · reconnect to repair';
                const bulk = document.getElementById('qh-audio-health-bulk');
                if (bulk) { bulk.disabled = !navigator.onLine || damaged === 0; bulk.textContent = damaged ? 'Repair all damaged files (' + damaged + ')' : 'All saved files look healthy'; }
                const footnote = document.getElementById('qh-audio-health-footnote');
                if (footnote) footnote.textContent = (report.unindexedFiles || 0) + ' unindexed · ' + (report.temporaryFiles || 0) + ' temporary files · encrypted app-private storage';
                renderAudioHealthEntries();
            } catch (error) {
                list.innerHTML = '<div class="qh-audio-health-empty is-error">Could not scan audio library: ' + audioHealthEscape(error.message) + '</div>';
            }
        }
        function renderAudioHealthEntries() {
            const list = document.getElementById('qh-audio-health-list');
            if (!list) return;
            const entries = audioHealthEntries.filter(entry => audioHealthFilter === 'all' || (audioHealthFilter === 'issues' ? entry.needsRepair : !entry.needsRepair));
            if (!entries.length) {
                list.innerHTML = '<div class="qh-audio-health-empty"><i class="fas fa-check-circle"></i><strong>' + (audioHealthFilter === 'issues' ? 'No damaged files found' : 'No saved audio here yet') + '</strong><span>' + (audioHealthFilter === 'issues' ? 'Your saved library has no files currently marked for repair.' : 'Download a Surah to see it listed here.') + '</span></div>';
                return;
            }
            list.innerHTML = entries.map(entry => {
                const key = audioHealthEscape(entry.key);
                const state = entry.needsRepair ? '<span class="qh-audio-health-status is-bad"><i class="fas fa-exclamation-circle"></i> Needs repair</span>' : '<span class="qh-audio-health-status is-neutral"><i class="fas fa-lock"></i> Stored</span>';
                const detail = entry.reason ? '<small class="qh-audio-health-reason">' + audioHealthEscape(entry.reason) + '</small>' : '<small>' + (entry.saved ? formatAudioBytes(Number(entry.bytes)||0) + ' · protected on device' : 'Saved copy missing') + '</small>';
                const action = entry.needsRepair ? '<button type="button" class="qh-audio-health-repair" data-repair-key="' + key + '" onclick="repairAudioHealthFile(\'' + key + '\')" ' + (!navigator.onLine ? 'disabled' : '') + '>↻ Redownload</button>' : '<button type="button" class="qh-audio-health-check" onclick="verifyAudioHealthFile(\'' + key + '\')">Check file</button>';
                return '<article class="qh-audio-health-row"><div class="qh-audio-health-row-icon"><i class="fas fa-music"></i></div><div class="qh-audio-health-row-main"><div class="qh-audio-health-row-title"><strong>' + audioHealthEscape(entry.surahName) + '</strong><span>#' + entry.surahNumber + '</span></div><small>' + audioHealthEscape(entry.reciterName) + '</small>' + detail + '</div><div class="qh-audio-health-row-side">' + state + action + '</div></article>';
            }).join('');
        }
        async function verifyAudioHealthFile(key) {
            const bridge = window.QuranHubNative;
            if (!bridge || typeof bridge.testSavedAudio !== 'function') return;
            try {
                const integrity = JSON.parse(bridge.testSavedAudio(key) || '{}');
                if (!integrity.success) throw new Error(integrity.error || 'Encrypted audio failed its integrity check');
                const localUrl = bridge.getAudioUrl(key);
                if (!localUrl) throw new Error('Saved audio cannot be opened from protected storage');
                const response = await fetch(localUrl, { method: 'GET', cache: 'no-store' });
                if (!response.ok) throw new Error('Protected audio read returned HTTP ' + response.status);
                const type = response.headers.get('content-type') || 'audio/mpeg';
                const blob = await response.blob();
                if (!blob || blob.size < 1024) throw new Error('Saved audio is empty or incomplete');
                const probeUrl = URL.createObjectURL(new Blob([blob], { type }));
                const probe = new Audio();
                probe.preload = 'auto';
                const playable = await new Promise((resolve, reject) => {
                    const timer = setTimeout(() => reject(new Error('Audio decoder check timed out')), 15000);
                    const finish = (error) => {
                        clearTimeout(timer);
                        probe.removeEventListener('canplay', onReady);
                        probe.removeEventListener('error', onError);
                        if (error) reject(error); else resolve(true);
                    };
                    const onReady = () => finish();
                    const onError = () => finish(new Error('Audio decoder could not read this saved file'));
                    probe.addEventListener('canplay', onReady, { once: true });
                    probe.addEventListener('error', onError, { once: true });
                    probe.src = probeUrl;
                    probe.load();
                }).finally(() => {
                    probe.pause();
                    probe.removeAttribute('src');
                    probe.load();
                    URL.revokeObjectURL(probeUrl);
                });
                if (playable) showToast('Audio passed encrypted-storage and decoder checks.');
            } catch (error) {
                markAudioHealthIssue(key, error.message || 'Audio integrity or decoder check failed');
                showToast('This recording failed its health check and is now marked for redownload.');
            }
            refreshAudioHealth();
        }
        async function repairAudioHealthFile(key, silent) {
            const bridge = window.QuranHubNative;
            if (!navigator.onLine) { showToast('Connect to the internet before repairing audio.'); return false; }
            if (!bridge || typeof bridge.deleteAudio !== 'function' || typeof bridge.downloadAudio !== 'function') {
                showToast('Native audio repair is unavailable in this app version.'); return false;
            }
            const identity = audioHealthIdentity(key);
            const surah = surahs[identity.surahNumber - 1];
            if (!surah || !identity.reciterId) { showToast('Could not identify this Surah or reciter.'); return false; }
            const list = document.getElementById('qh-audio-health-list');
            if (list) {
                const row = Array.from(list.querySelectorAll('.qh-audio-health-row')).find(item => item.querySelector('[data-repair-key]')?.getAttribute('data-repair-key') === key);
                if (row) { const action = row.querySelector('button'); if (action) { action.disabled = true; action.textContent = 'Repairing…'; } }
            }
            const previousReciterName = currentReciterName;
            try {
                const removed = bridge.deleteAudio(key);
                if (!removed) throw new Error('Could not remove the damaged saved copy');
                await deleteAudioBlob(key);
                currentReciterName = identity.reciterName;
                markAudioHealthIssue(key, 'Replacement download in progress');
                await loadReciterAudio(identity.reciterId, identity.surahNumber, surah.name, false, 0);
                currentReciterName = previousReciterName;
                await new Promise(resolve => setTimeout(resolve, 900));
                const check = JSON.parse(bridge.testSavedAudio(key) || '{}');
                if (!check.success || !bridge.getAudioUrl(key)) throw new Error(check.error || 'Replacement was not saved and verified');
                clearAudioHealthIssue(key);
                if (!silent) showToast('Surah ' + surah.name + ' was redownloaded and its encrypted storage check passed.');
                refreshAudioHealth();
                return true;
            } catch (error) {
                currentReciterName = previousReciterName;
                markAudioHealthIssue(key, error.message || 'Redownload failed');
                if (!silent) showToast('Repair failed: ' + (error.message || 'Unknown error'));
                refreshAudioHealth();
                return false;
            }
        }
        async function repairAllAudioHealthIssues() {
            const damaged = audioHealthEntries.filter(entry => entry.needsRepair).map(entry => entry.key);
            if (!damaged.length || !navigator.onLine) return;
            if (!window.confirm('Redownload ' + damaged.length + ' damaged Surah file(s)? This uses mobile data if Wi-Fi is not connected.')) return;
            const button = document.getElementById('qh-audio-health-bulk');
            if (button) { button.disabled = true; button.textContent = 'Repairing 0 / ' + damaged.length + '…'; }
            let repaired = 0;
            for (const key of damaged) {
                if (await repairAudioHealthFile(key, true)) repaired++;
                if (button) button.textContent = 'Repairing ' + repaired + ' / ' + damaged.length + '…';
            }
            showToast('Audio repair finished: ' + repaired + ' of ' + damaged.length + ' repaired.');
            refreshAudioHealth();
        }
        window.addEventListener('online', () => {
            const overlay = document.getElementById('qh-audio-health-overlay');
            if (overlay && overlay.classList.contains('is-open')) refreshAudioHealth();
        });
        window.addEventListener('offline', () => {
            const overlay = document.getElementById('qh-audio-health-overlay');
            if (overlay && overlay.classList.contains('is-open')) refreshAudioHealth();
        });

        function recoverNativeAudioPlayback(key, name, autoStart) {
            const bridge = window.QuranHubNative;
            if (!bridge || typeof bridge.testSavedAudio !== 'function') {
                showAudioError('The saved audio for ' + name + ' could not be played. Run Audio health diagnostics.');
                return;
            }
            try {
                let test = JSON.parse(bridge.testSavedAudio(key));
                if (!test.success && typeof bridge.repairAudioIndex === 'function') {
                    JSON.parse(bridge.repairAudioIndex());
                    test = JSON.parse(bridge.testSavedAudio(key));
                }
                if (!test.success) {
                    showAudioError('Saved audio failed its integrity test: ' + (test.error || 'unknown file error') + '. Delete and download this Surah again.');
                    return;
                }
                const repairedUrl = bridge.getAudioUrl(key);
                if (!repairedUrl) {
                    showAudioError('The MP3 passed its file test, but its library entry could not be opened. Run Audio health diagnostics.');
                    return;
                }
                loadAndPlay(repairedUrl, () => showAudioError('The MP3 passed its file test but Android WebView could not decode it. Check the audio source or try downloading it again.'), autoStart);
            } catch (error) {
                showAudioError('Audio recovery failed: ' + error.message);
            }
        }

        // Validate the complete MP3 frame stream in JavaScript so existing installed
        // apps can repair damaged saved files through the web updater without an APK reinstall.
        async function isCompleteMp3Blob(blob) {
            if (!blob || blob.size < 1024) return false;
            const bytes = new Uint8Array(await blob.arrayBuffer());
            const size = bytes.length;
            let end = size;
            const hasTag = (at, text) => at >= 0 && at + text.length <= size &&
                text.split('').every((character, index) => bytes[at + index] === character.charCodeAt(0));
            const readLe32 = (at) => (bytes[at] | (bytes[at + 1] << 8) |
                (bytes[at + 2] << 16) | (bytes[at + 3] << 24)) >>> 0;

            // Common trailing tags must not be mistaken for broken MPEG frames.
            if (end >= 128 && hasTag(end - 128, 'TAG')) end -= 128; // ID3v1
            if (end >= 32 && hasTag(end - 32, 'APETAGEX')) {
                const apeSize = readLe32(end - 20);
                if (apeSize < 32 || apeSize > end) return false;
                end -= apeSize;
            }

            let offset = 0;
            if (hasTag(0, 'ID3')) {
                if (size < 10) return false;
                const tagSize = ((bytes[6] & 0x7f) << 21) |
                    ((bytes[7] & 0x7f) << 14) |
                    ((bytes[8] & 0x7f) << 7) | (bytes[9] & 0x7f);
                if ((bytes[6] | bytes[7] | bytes[8] | bytes[9]) & 0x80) return false;
                offset = 10 + tagSize + ((bytes[5] & 0x10) ? 10 : 0);
                if (offset >= end) return false;
            }

            // MPEG-1 and MPEG-2/2.5 have different Layer III bitrate tables.
            // In particular, MPEG-2/2.5 Layer III uses 8–160 kbps, not the
            // 32–320 kbps MPEG-1 table. Confusing these tables miscalculates
            // frame lengths and falsely rejects otherwise valid reciter files.
            const bitrates = [
                [0,32,40,48,56,64,80,96,112,128,160,192,224,256,320,0], // MPEG-1 Layer III
                [0,32,48,56,64,80,96,112,128,160,192,224,256,320,384,0], // MPEG-1 Layer II
                [0,32,64,96,128,160,192,224,256,288,320,352,384,416,448,0], // MPEG-1 Layer I
                [0,8,16,24,32,40,48,56,64,80,96,112,128,144,160,0], // MPEG-2/2.5 Layer III
                [0,8,16,24,32,40,48,56,64,80,96,112,128,144,160,0], // MPEG-2/2.5 Layer II
                [0,32,64,96,128,160,192,224,256,288,320,352,384,416,448,0] // MPEG-2/2.5 Layer I
            ];
            const rates = [44100, 48000, 32000];
            let frames = 0, firstVersion = -1, firstLayer = -1, firstRate = -1;
            while (offset + 4 <= end) {
                const b1 = bytes[offset], b2 = bytes[offset + 1], b3 = bytes[offset + 2];
                if (b1 !== 0xff || (b2 & 0xe0) !== 0xe0) return false;
                const version = (b2 >> 3) & 3;
                const layer = (b2 >> 1) & 3;
                const bitrateIndex = (b3 >> 4) & 15;
                const sampleIndex = (b3 >> 2) & 3;
                const padding = (b3 >> 1) & 1;
                if (version === 1 || layer === 0 || bitrateIndex === 0 ||
                    bitrateIndex === 15 || sampleIndex === 3) return false;

                const table = version === 3
                    ? (layer === 3 ? 2 : layer === 2 ? 1 : 0)
                    : (layer === 3 ? 5 : layer === 2 ? 4 : 3);
                const bitrate = bitrates[table][bitrateIndex] * 1000;
                const sampleRate = rates[sampleIndex] /
                    (version === 3 ? 1 : version === 2 ? 2 : 4);
                const frameLength = layer === 3
                    ? (Math.floor(12 * bitrate / sampleRate) + padding) * 4
                    : Math.floor((version === 3 || layer === 2 ? 144 : 72) *
                        bitrate / sampleRate) + padding;
                if (frameLength < 24 || offset + frameLength > end) return false;

                if (frames === 0) {
                    firstVersion = version;
                    firstLayer = layer;
                    firstRate = sampleRate;
                } else if (version !== firstVersion || layer !== firstLayer ||
                    sampleRate !== firstRate) {
                    return false;
                }
                frames++;
                offset += frameLength;
            }
            return frames >= 3 && offset === end;
        }

        const nativeAudioRepairAttempts = new Set();
        async function discardDamagedSavedAudio(key, name, autoStart, localUrl) {
            if (nativeAudioRepairAttempts.has(key)) {
                // The replacement also failed validation or decoding. Remove that
                // copy so it is never offered as a healthy offline recording again.
                const bridge = window.QuranHubNative;
                if (bridge && typeof bridge.deleteAudio === 'function') {
                    try { bridge.deleteAudio(key); } catch (error) { console.warn('Could not remove the failed replacement audio:', error); }
                }
                try { await deleteAudioBlob(key); } catch (error) { console.warn('Could not remove failed replacement browser cache:', error); }
                nativeAudioRepairAttempts.delete(key);
                markAudioHealthIssue(key, 'Replacement download also failed playback decoding');
                showAudioError('The Surah was redownloaded once, but this replacement also failed to decode. The damaged copy was removed; use Audio Health to retry later.');
                return;
            }
            nativeAudioRepairAttempts.add(key);
            markAudioHealthIssue(key, 'Saved audio failed local read or decoder validation');
            const bridge = window.QuranHubNative;
            if (!bridge || typeof bridge.deleteAudio !== 'function' || !bridge.deleteAudio(key)) {
                nativeAudioRepairAttempts.delete(key);
                showAudioError('The saved audio is damaged, but QuranHub could not remove it. Open Audio diagnostics and retry.');
                return;
            }
            try { await deleteAudioBlob(key); } catch (error) { console.warn('Could not remove stale browser audio cache:', error); }
            if (window.QuranHubIntelligence) window.QuranHubIntelligence.record('audio_native_cache_corrupt', { reciterId: Number(String(key).split(':')[0]) || 0, surahNumber: Number(String(key).split(':')[1]) || 0 });
            if (window.QuranHubIntelligence) window.QuranHubIntelligence.record('audio_auto_redownload_started', { reciterId: Number(String(key).split(':')[0]) || 0, surahNumber: Number(String(key).split(':')[1]) || 0 });
            const parts = String(key).split(':');
            console.warn('QuranHub removed an invalid saved MP3 and is downloading a clean copy:', { key, localUrl });
            document.getElementById('audioPlayerSubtitle').textContent = name + ' · damaged copy removed; downloading again…';
            await loadReciterAudio(Number(parts[0]), Number(parts[1]), name, autoStart);
        }

        // Read native offline MP3s into a Blob before assigning them to the media element.
        // This avoids Chromium's broken HTTP byte-range probing on the appassets URL.
        // The Blob URL remains seekable locally and requires no second audio download.
        async function isCompleteM4aBlob(blob) {
            if (!blob || blob.size < 1024) return false;
            try {
                const bytes = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
                return bytes.length >= 12 &&
                    bytes[4] === 0x66 && bytes[5] === 0x74 &&
                    bytes[6] === 0x79 && bytes[7] === 0x70;
            } catch (error) { return false; }
        }

        async function playNativeAudioThroughBlob(localUrl, key, name, autoStart) {
            const token = audioLoadToken;
            try {
                const response = await fetch(localUrl, { method: 'GET', cache: 'no-store' });
                const type = response.headers.get('content-type') || 'unknown';
                console.info('[QuranHubAudio] Protected local read response', { key, status: response.status, contentType: type, contentLength: response.headers.get('content-length') });
                if (!response.ok) throw new Error('Local audio read returned HTTP ' + response.status);
                const isM4a = /^audio\/mp4/i.test(type);
                if (!/^audio\/(mpeg|mp3)/i.test(type) && !isM4a && !/application\/octet-stream/i.test(type)) {
                    throw new Error('Local audio returned unexpected content type: ' + type);
                }
                const blob = await response.blob();
                if (!blob || blob.size < 1024) throw new Error('Local audio response was empty or incomplete');
                if (token !== audioLoadToken) return;
                const valid = isM4a ? await isCompleteM4aBlob(blob) : await isCompleteMp3Blob(blob);
                console.info('[QuranHubAudio] Protected local payload checked', { key, bytes: blob.size, format: isM4a ? 'm4a' : 'mp3', valid });
                if (!valid) {
                    await discardDamagedSavedAudio(key, name, autoStart, localUrl);
                    return;
                }
                if (currentObjectUrl) { try { URL.revokeObjectURL(currentObjectUrl); } catch (e) {} }
                const playbackMime = isM4a ? 'audio/mp4' : 'audio/mpeg';
                currentObjectUrl = URL.createObjectURL(new Blob([blob], { type: playbackMime }));
                document.getElementById('audioPlayerSubtitle').textContent = name + ' • saved offline';
                loadAndPlay(currentObjectUrl, (reason) => {
                    const mediaCode = audioPlayer.error ? audioPlayer.error.code : 0;
                    console.error('QuranHub local audio Blob playback failed:', { key, bytes: blob.size, localUrl, playbackMime, reason, mediaCode });
                    if (mediaCode === 2 || mediaCode === 3 || mediaCode === 4) {
                        // A local protected file that passes AES-GCM and container checks
                        // can still fail during Chromium demux/read/decode. Replace it once.
                        void discardDamagedSavedAudio(key, name, autoStart, localUrl);
                        return;
                    }
                    showAudioError('The saved audio could not be played (' + (reason || 'media error') + '). Retry the Surah while online.');
                }, autoStart, () => nativeAudioRepairAttempts.delete(key));
            } catch (error) {
                if (token !== audioLoadToken) return;
                console.error('[QuranHubAudio] Could not read protected offline audio', { key, error: error && error.message ? error.message : String(error) });
                await discardDamagedSavedAudio(key, name, autoStart, localUrl);
            }
        }

        function downloadAudioWithAndroid(audioUrl, key, onProgress) {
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
                pendingAndroidAudioDownloads.set(key, { resolve, reject, timeout, onProgress });
                try {
                    bridge.downloadAudio(audioUrl, key);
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


        let lastNativePlaybackSync = 0;
        function syncNativePlayback(force) {
            const bridge = window.QuranHubNative;
            if (!bridge || typeof bridge.setPlaybackInfo !== 'function' || !audioPlayer || !currentSurahNumber) return;
            const now = Date.now();
            if (!force && now - lastNativePlaybackSync < 2500) return;
            lastNativePlaybackSync = now;
            const titleNode = document.getElementById('audioPlayerTitle');
            const title = titleNode ? titleNode.textContent : 'Surah ' + currentSurahNumber;
            const state = audioPlayer.error ? 'paused' :
                (audioPlayer.paused ? (audioReady ? 'paused' : 'buffering') : 'playing');
            try {
                bridge.setPlaybackInfo(title, currentReciterName || 'Quran recitation',
                    Number.isFinite(audioPlayer.duration) ? Math.round(audioPlayer.duration * 1000) : 0,
                    Number.isFinite(audioPlayer.currentTime) ? Math.round(audioPlayer.currentTime * 1000) : 0,
                    state);
            } catch (error) { console.warn('Could not update Android media controls:', error); }
        }

        window.qhMediaCommand = function(command) {
            if (command === 'play') {
                if (audioReady && audioPlayer.src) audioPlayer.play().catch(error => console.warn('Media notification play failed:', error));
                else if (audioPlayer.src) togglePlayPause();
                return;
            }
            if (command === 'pause') { audioPlayer.pause(); return; }
            if (command === 'toggle') { togglePlayPause(); return; }
            if (command === 'previous') { if (currentSurahNumber > 0) playPreviousSurah(); return; }
            if (command === 'next') { if (currentSurahNumber > 0) playNextSurah(); return; }
            if (command.indexOf('seek:') === 0) {
                const position = Number(command.slice(5)) / 1000;
                if (Number.isFinite(position) && audioPlayer.duration) audioPlayer.currentTime = Math.max(0, Math.min(position, audioPlayer.duration));
            }
        };

        if (audioPlayer) {
            audioPlayer.addEventListener('play', () => syncNativePlayback(true));
            audioPlayer.addEventListener('pause', () => syncNativePlayback(true));
            audioPlayer.addEventListener('loadedmetadata', () => syncNativePlayback(true));
            audioPlayer.addEventListener('durationchange', () => syncNativePlayback(true));
            audioPlayer.addEventListener('timeupdate', () => syncNativePlayback(false));
            audioPlayer.addEventListener('waiting', () => syncNativePlayback(true));
            audioPlayer.addEventListener('playing', () => syncNativePlayback(true));
            audioPlayer.addEventListener('ended', () => syncNativePlayback(true));
            audioPlayer.addEventListener('error', () => syncNativePlayback(true));
        }

        function setPlayIcon(playing) {
            const icon = document.getElementById('playPauseIcon');
            if (playing) { icon.classList.remove('fa-play'); icon.classList.add('fa-pause'); }
            else { icon.classList.remove('fa-pause'); icon.classList.add('fa-play'); }
        }

        function playSurah(number, name, startTime) {
            initialiseAudioBoost();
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
            toggleAudioPlayerExpanded(false);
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

            loadReciterAudio(currentReciterId, number, name, true);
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
                if (window.QuranHubNative && typeof window.QuranHubNative.getAudioUrl === 'function') return !!window.QuranHubNative.getAudioUrl(key);
                const blob = await getAudioBlob(key);
                return !!(blob && blob.size >= 1024);
            } catch (error) { console.warn('Could not verify saved reciter audio:', error); return false; }
        }

        async function loadReciterAudio(reciterId, number, name, autoStart, recoveryAttempt) {
            const token = audioLoadToken;
            recoveryAttempt = Number.isFinite(recoveryAttempt) ? recoveryAttempt : 0;
            const key = reciterId + ':' + number;
            let streamUrl = null;
            console.info('[QuranHubAudio] Playback requested', { key, reciterId: Number(reciterId), surah: Number(number), retry: recoveryAttempt });
            try {
                // Native Android files are the primary offline store. Play them directly
                // instead of copying large MP3s into IndexedDB a second time.
                if (window.QuranHubNative && typeof window.QuranHubNative.getAudioUrl === 'function') {
                    const nativeUrl = window.QuranHubNative.getAudioUrl(key);
                    if (nativeUrl) {
                        console.info('[QuranHubAudio] Using indexed protected offline file', { key });
                        document.getElementById('audioPlayerSubtitle').textContent = name + ' • saved on this device';
                        playNativeAudioThroughBlob(nativeUrl, key, name, autoStart);
                        return;
                    }
                }

                let blob = null;
                try { blob = await getAudioBlob(key); } catch (e) { blob = null; }
                if (token !== audioLoadToken) return;
                if (blob && !(await isCompleteMp3Blob(blob))) {
                    if (window.QuranHubIntelligence) window.QuranHubIntelligence.record('audio_cache_corrupt', { bytes: blob.size, reciterId: Number(reciterId) || 0, surahNumber: Number(number) || 0 });
                    console.warn('QuranHub detected a damaged browser-cached Surah; removing it before redownload:', key);
                    try { await deleteAudioBlob(key); } catch (cacheError) { console.warn('Could not remove damaged browser audio cache:', cacheError); }
                    blob = null;
                }

                // Always use the selected reciter's complete chapter recording.
                if (!blob) {
                    streamUrl = await getChapterAudioUrl(reciterId, number);
                    try { const u = new URL(streamUrl); console.info('[QuranHubAudio] Download source resolved', { key, host: u.host, path: u.pathname }); } catch (_) { console.warn('[QuranHubAudio] Download source URL could not be parsed', { key }); }
                    document.getElementById('audioPlayerSubtitle').textContent = 'Downloading complete Surah by ' + name + '…';

                    try {
                        if (window.QuranHubNative && typeof window.QuranHubNative.downloadAudio === 'function') {
                            document.getElementById('audioPlayerSubtitle').textContent = 'Downloading ' + name + ' to device storage…';
                            updateAudioDownloadProgress('Downloading Surah ' + name + ' · ' + currentReciterName, 0, 'Starting download');
                            const localUrl = await downloadAudioWithAndroid(streamUrl, key, (loaded, total) => {
                                const percent = total > 0 ? loaded / total * 100 : null;
                                const detail = total > 0 ? formatAudioBytes(loaded) + ' of ' + formatAudioBytes(total) : formatAudioBytes(loaded) + ' downloaded';
                                updateAudioDownloadProgress('Downloading Surah ' + name + ' · ' + currentReciterName, percent, detail);
                                document.getElementById('audioPlayerSubtitle').textContent = 'Downloading ' + currentReciterName + ' · ' + (percent === null ? formatAudioBytes(loaded) : Math.round(percent) + '%');
                            });
                            if (!localUrl) throw new Error('Android did not return the saved audio location');
                            if (token !== audioLoadToken) return;
                            finishAudioDownloadProgress('Surah ' + name + ' downloaded', true);
                            document.getElementById('audioPlayerSubtitle').textContent = name + ' • saved on this device';
                            // Play the native file directly. Copying a complete Surah into a
                            // second in-memory Blob wastes RAM on lower-memory Android phones.
                            playNativeAudioThroughBlob(localUrl, key, name, autoStart);
                            return;
                        } else {
                            updateAudioDownloadProgress('Downloading Surah ' + name + ' · ' + currentReciterName, 0, 'Starting download');
                            blob = await fetchAudioBlobWithProgress(streamUrl, (loaded, total) => {
                                const percent = total > 0 ? loaded / total * 100 : null;
                                const detail = total > 0 ? formatAudioBytes(loaded) + ' of ' + formatAudioBytes(total) : formatAudioBytes(loaded) + ' downloaded';
                                updateAudioDownloadProgress('Downloading Surah ' + name + ' · ' + currentReciterName, percent, detail);
                                document.getElementById('audioPlayerSubtitle').textContent =
                                    'Downloading ' + currentReciterName + ' · ' + (percent === null ? formatAudioBytes(loaded) : Math.round(percent) + '%');
                            });
                            if (!blob || !blob.size) throw new Error('Audio file is empty');
                            if (!(await isCompleteMp3Blob(blob))) {
                                if (window.QuranHubIntelligence) window.QuranHubIntelligence.record('audio_download_corrupt', { bytes: blob.size, reciterId: Number(reciterId) || 0, surahNumber: Number(number) || 0 });
                                throw new Error('The downloaded file failed MP3 integrity validation');
                            }
                            finishAudioDownloadProgress('Surah ' + name + ' downloaded', true);
                        }
                        if (!blob || !blob.size) throw new Error('Audio file is empty');
                    } catch (downloadError) {
                        if (token !== audioLoadToken) return;
                        if (window.QuranHubIntelligence) window.QuranHubIntelligence.record('audio_download_failed', { count: recoveryAttempt + 1, reciterId: Number(reciterId) || 0, surahNumber: Number(number) || 0 });
                        const maxRetries = window.QuranHubNative ? 2 : 1;
                        const downloadErrorMessage = formatQuranHubAudioError(downloadError);
                        console.error('[QuranHubAudio] Download attempt failed', { key, attempt: recoveryAttempt + 1, maxRetries, error: downloadErrorMessage });
                        if (recoveryAttempt < maxRetries) {
                            const delay = recoveryAttempt === 0 ? 1200 : 3000;
                            console.warn('[QuranHubAudio] Scheduling automatic retry', { key, nextAttempt: recoveryAttempt + 2, delayMs: delay });
                            document.getElementById('audioPlayerSubtitle').textContent = name + ' · repairing audio download (' + (recoveryAttempt + 1) + '/' + maxRetries + ')…';
                            await new Promise(resolve => setTimeout(resolve, delay));
                            if (token !== audioLoadToken) return;
                            if (window.QuranHubIntelligence) window.QuranHubIntelligence.record('audio_auto_redownload_retry', { count: recoveryAttempt + 1, reciterId: Number(reciterId) || 0, surahNumber: Number(number) || 0 });
                            await loadReciterAudio(reciterId, number, name, autoStart, recoveryAttempt + 1);
                            return;
                        }
                        if (window.QuranHubNative) nativeAudioRepairAttempts.delete(key);
                        finishAudioDownloadProgress('Download failed: ' + downloadErrorMessage, false);
                        console.warn('Selected reciter download failed:', downloadError);
                        if (window.QuranHubNative && streamUrl) {
                            document.getElementById('audioPlayerSubtitle').textContent =
                                name + ' · local repair unavailable — trying online playback';
                            // A storage or mirror failure should not prevent listening while online.
                            loadAndPlay(streamUrl, () => showAudioError(
                                'The audio could not be repaired after two attempts. Check your connection and retry later.'
                            ), autoStart);
                            return;
                        }
                        // Browsers may block cross-origin downloads; streaming remains available,
                        // but the interface explicitly marks it as not saved for offline use.
                        if (window.QuranHubIntelligence) window.QuranHubIntelligence.record('audio_streaming_fallback', { reciterId: Number(reciterId) || 0, surahNumber: Number(number) || 0 });
                        document.getElementById('audioPlayerSubtitle').textContent = name + ' · download blocked; streaming only (not saved offline)';
                        loadAndPlay(streamUrl, () => showAudioError('Could not play the complete Surah for ' + name + '. Try another reciter or check your connection.'), autoStart);
                        return;
                    }

                    if (token !== audioLoadToken) return;
                    try {
                        await saveAudioBlob(key, blob);
                        document.getElementById('audioPlayerSubtitle').textContent = name + ' • saved on this device';
                    } catch (saveError) {
                        if (window.QuranHubIntelligence) window.QuranHubIntelligence.record('audio_cache_save_failed', { bytes: blob.size, reciterId: Number(reciterId) || 0, surahNumber: Number(number) || 0 });
                        console.warn('Selected reciter audio downloaded but could not be saved:', saveError);
                        document.getElementById('audioPlayerSubtitle').textContent = name + ' • downloaded for this session only';
                    }
                } else {
                    document.getElementById('audioPlayerSubtitle').textContent = name + ' • saved on this device';
                }

                if (token !== audioLoadToken) return;
                if (!(await isCompleteMp3Blob(blob))) {
                    if (window.QuranHubIntelligence) window.QuranHubIntelligence.record('audio_cached_blob_corrupt', { bytes: blob.size, reciterId: Number(reciterId) || 0, surahNumber: Number(number) || 0 });
                    try { await deleteAudioBlob(key); } catch (cacheError) { console.warn('Could not clear invalid cached audio:', cacheError); }
                    if (recoveryAttempt < 1) {
                        await loadReciterAudio(reciterId, number, name, autoStart, recoveryAttempt + 1);
                        return;
                    }
                    showAudioError('The downloaded audio failed its integrity check. Try again when the connection is stable.');
                    return;
                }
                if (window.QuranHubIntelligence) window.QuranHubIntelligence.record('audio_file_verified', { bytes: blob.size, reciterId: Number(reciterId) || 0, surahNumber: Number(number) || 0 });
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

        // Fetch a complete reciter chapter as a Blob for browser/IndexedDB storage.
        // Android uses the native download bridge above to avoid large in-memory copies.
        async function fetchAudioBlobWithProgress(url, onProgress) {
            const response = await fetch(url, { method: 'GET', cache: 'no-store' });
            if (!response.ok) {
                throw new Error('Audio server returned HTTP ' + response.status);
            }

            const contentType = response.headers.get('content-type') || 'audio/mpeg';
            if (/text\/html|application\/json/i.test(contentType)) {
                throw new Error('The audio server returned a webpage instead of an audio file');
            }

            const contentLength = Number(response.headers.get('content-length'));
            const total = Number.isFinite(contentLength) && contentLength > 0 ? contentLength : 0;

            // Older WebViews may not expose a readable response stream.
            if (!response.body || typeof response.body.getReader !== 'function') {
                const blob = await response.blob();
                if (!blob || !blob.size) throw new Error('Audio file is empty');
                if (typeof onProgress === 'function') onProgress(blob.size, total || blob.size);
                return blob;
            }

            const reader = response.body.getReader();
            const chunks = [];
            let loaded = 0;
            try {
                while (true) {
                    const part = await reader.read();
                    if (part.done) break;
                    if (!part.value) continue;
                    chunks.push(part.value);
                    loaded += part.value.byteLength;
                    if (typeof onProgress === 'function') onProgress(loaded, total);
                }
            } catch (error) {
                try { await reader.cancel(); } catch (cancelError) {}
                throw error;
            }

            if (!loaded) throw new Error('Audio file is empty');
            return new Blob(chunks, { type: contentType });
        }

        function formatAudioBytes(bytes) {
            if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
            if (bytes < 1024) return bytes + ' B';
            if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
            return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
        }

        function loadAndPlay(url, onFail, autoStart, onSuccess) {
            const shouldAutoStart = autoStart !== false;
            let settled = false;
            let playRequested = false;
            let timeout = null;
            const cleanup = () => {
                audioPlayer.removeEventListener('canplay', onCanPlay);
                audioPlayer.removeEventListener('playing', onPlaying);
                audioPlayer.removeEventListener('error', onError);
                audioPlayer.removeEventListener('abort', onAbort);
                if (timeout) clearTimeout(timeout);
            };
            const fail = (reason) => {
                if (settled) return;
                settled = true;
                cleanup();
                console.error('QuranHub audio playback failed:', {
                    reason,
                    mediaErrorCode: audioPlayer.error ? audioPlayer.error.code : null,
                    mediaErrorMessage: audioPlayer.error ? audioPlayer.error.message : null,
                    networkState: audioPlayer.networkState,
                    readyState: audioPlayer.readyState,
                    currentSrc: audioPlayer.currentSrc || audioPlayer.src
                });
                if (window.QuranHubIntelligence) {
                    window.QuranHubIntelligence.record('audio_playback_failed', {
                        mediaErrorCode: audioPlayer.error ? audioPlayer.error.code : 0,
                        networkState: audioPlayer.networkState,
                        readyState: audioPlayer.readyState,
                        surahNumber: currentSurahNumber || 0,
                        reciterId: Number(currentReciterId) || 0
                    });
                }
                if (onFail) onFail(reason);
            };
            const onCanPlay = () => {
                if (settled || !shouldAutoStart || playRequested) return;
                playRequested = true;
                const result = audioPlayer.play();
                if (result && typeof result.then === 'function') {
                    result.catch(error => {
                    const message = error && error.message ? error.message : String(error);
                    if (error && (error.name === 'NotAllowedError' || /user gesture|user interaction|play\(\) can only/i.test(message))) {
                        // The file is ready; this is a WebView playback-policy rejection,
                        // not damaged audio. Keep the source loaded and let the next
                        // explicit tap on the Play control start it synchronously.
                        settled = true;
                        cleanup();
                        audioReady = true;
                        isPlaying = false;
                        setPlayIcon(false);
                        const subtitle = document.getElementById('audioPlayerSubtitle');
                        if (subtitle) {
                            subtitle.textContent = 'Audio is ready · tap Play to start';
                            subtitle.style.color = '';
                        }
                        console.warn('QuranHub audio is ready but WebView requires a fresh Play tap:', message);
                        return;
                    }
                    fail('Playback was rejected: ' + message);
                });
                }
            };
            const onPlaying = () => {
                if (settled) return;
                settled = true;
                cleanup();
                audioReady = true;
                isPlaying = true;
                setPlayIcon(true);
                updateEqualizer();
                if (typeof onSuccess === 'function') {
                    const callback = onSuccess;
                    onSuccess = null;
                    try { callback(); } catch (error) { console.warn('Audio success callback failed:', error); }
                }
            };
            const onError = () => {
                const mediaError = audioPlayer.error;
                const descriptions = {
                    1: 'media loading was aborted',
                    2: 'a network error interrupted the audio download',
                    3: 'the audio could not be decoded',
                    4: 'the audio format or source is unsupported'
                };
                fail(descriptions[mediaError ? mediaError.code : 0] || 'unknown media playback error');
            };
            const onAbort = () => fail('the audio request was aborted');
            audioPlayer.addEventListener('canplay', onCanPlay);
            audioPlayer.addEventListener('playing', onPlaying);
            audioPlayer.addEventListener('error', onError);
            audioPlayer.addEventListener('abort', onAbort);
            timeout = setTimeout(() => fail('audio did not begin playing before the timeout'), 30000);
            audioReady = false;
            isPlaying = false;
            audioPlayer.src = url;
            audioPlayer.load();
            if (!shouldAutoStart) {
                const onReady = () => {
                    if (settled) return;
                    settled = true;
                    cleanup();
                    audioReady = true;
                    isPlaying = false;
                    setPlayIcon(false);
                    updateEqualizer();
                    if (typeof onSuccess === 'function') {
                        const callback = onSuccess;
                        onSuccess = null;
                        try { callback(); } catch (error) { console.warn('Audio success callback failed:', error); }
                    }
                    const subtitle = document.getElementById('audioPlayerSubtitle');
                    if (subtitle && !subtitle.textContent.includes('ready — press Play')) {
                        subtitle.textContent += ' · ready — press Play';
                    }
                };
                audioPlayer.addEventListener('canplay', onReady, { once: true });
            }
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
        async function deleteAudioBlob(key) {
            const db = await openAudioDB();
            await new Promise((resolve, reject) => {
                const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
                tx.objectStore(AUDIO_STORE_NAME).delete(key);
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error || new Error('Audio cache removal failed'));
                tx.onabort = () => reject(tx.error || new Error('Audio cache removal was interrupted'));
            });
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
            initialiseAudioBoost();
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


        function playHifzRange(number, startVerse, endVerse, repeatCount) {
            initialiseAudioBoost();
            const start = Math.max(1, Math.floor(Number(startVerse) || 1));
            const end = Math.max(start, Math.floor(Number(endVerse) || start));
            const repeats = Math.max(1, Math.min(10, Math.floor(Number(repeatCount) || 1)));
            ensureVerseAudio(number).then(map => {
                const queue = [];
                for (let verse = start; verse <= end; verse++) {
                    const key = number + ':' + verse;
                    const url = map[key];
                    if (!url) throw new Error('Verse audio unavailable for ' + key);
                    for (let repeat = 0; repeat < repeats; repeat++) queue.push({ key: key, url: url });
                }
                if (!queue.length) throw new Error('The selected range is empty');
                startVerseQueue(number, queue);
                if (typeof showToast === 'function') showToast('Playing ayahs ' + start + '–' + end + ' · ' + repeats + ' repeat(s) each.');
            }).catch(error => {
                console.warn('Hifz range audio unavailable:', error);
                if (typeof showToast === 'function') showToast('Could not load recitation audio for the selected range. Check your connection and try again.');
            });
        }
        window.playHifzRange = playHifzRange;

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

        function toggleAudioPlayerExpanded(forceExpanded) {
            const bar = document.getElementById('audioPlayerBar');
            const toggle = document.getElementById('audioPlayerToggle');
            if (!bar || !toggle) return;
            const expanded = typeof forceExpanded === 'boolean' ? forceExpanded : !bar.classList.contains('expanded');
            bar.classList.toggle('expanded', expanded);
            document.body.classList.toggle('audio-player-expanded', expanded);
            toggle.setAttribute('aria-expanded', String(expanded));
            toggle.setAttribute('aria-label', expanded ? 'Collapse audio controls' : 'Expand audio controls');
            toggle.title = expanded ? 'Collapse audio controls' : 'Expand audio controls';
            toggle.innerHTML = expanded ? '<i class="fas fa-chevron-down"></i>' : '<i class="fas fa-chevron-up"></i>';
        }

        function togglePlayPause() {
            initialiseAudioBoost();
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
                    audioPlayer.play().then(() => {
                        isPlaying = true;
                        document.getElementById('playPauseIcon').classList.remove('fa-play');
                        document.getElementById('playPauseIcon').classList.add('fa-pause');
                        updateEqualizer();
                    }).catch(err => {
                        console.log('Play error:', err);
                    });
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
            document.getElementById('audioPlayerBar').classList.remove('active', 'expanded');
            document.body.classList.remove('audio-player-active', 'audio-player-expanded');
            toggleAudioPlayerExpanded(false);
            document.getElementById('audioPlayerSubtitle').style.color = '';
            if (window.QuranHubNative && typeof window.QuranHubNative.clearPlaybackNotification === 'function') {
                window.QuranHubNative.clearPlaybackNotification();
            }
        }

        function onAudioEnded() {
            isPlaying = false;
            document.getElementById('playPauseIcon').classList.remove('fa-pause');
            document.getElementById('playPauseIcon').classList.add('fa-play');
            updateEqualizer();
            syncNativePlayback(true);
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
            console.warn('QuranHub audio element error: code=' + (mediaError ? mediaError.code : 'none') + ' message=' + (mediaError && mediaError.message ? mediaError.message : 'unavailable') + ' networkState=' + (audioPlayer ? audioPlayer.networkState : 'none') + ' readyState=' + (audioPlayer ? audioPlayer.readyState : 'none') + ' currentSrc=' + (audioPlayer ? (audioPlayer.currentSrc || audioPlayer.src) : 'none'));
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

        // Fixed background amplification: the existing audio element volume and mute
        // controls remain the only user-facing controls. The compressor follows gain
        // so peaks are controlled after amplification.
        let audioBoostContext = null;
        let audioBoostSource = null;
        let audioBoostCompressor = null;
        let audioBoostGain = null;
        const FIXED_AUDIO_BOOST = 2.5;

        function applyAudioBoost() {
            if (!audioBoostGain || !audioBoostContext) return;
            audioBoostGain.gain.setTargetAtTime(FIXED_AUDIO_BOOST, audioBoostContext.currentTime, 0.04);
        }

        function initialiseAudioBoost() {
            if (audioBoostContext) {
                if (audioBoostContext.state === 'suspended') audioBoostContext.resume().catch(() => {});
                return true;
            }
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            if (!AudioContextClass || !audioPlayer) return false;
            try {
                audioBoostContext = new AudioContextClass();
                audioBoostSource = audioBoostContext.createMediaElementSource(audioPlayer);
                audioBoostGain = audioBoostContext.createGain();
                audioBoostCompressor = audioBoostContext.createDynamicsCompressor();
                audioBoostCompressor.threshold.value = -3;
                audioBoostCompressor.knee.value = 0;
                audioBoostCompressor.ratio.value = 20;
                audioBoostCompressor.attack.value = 0.003;
                audioBoostCompressor.release.value = 0.25;
                audioBoostSource.connect(audioBoostGain);
                audioBoostGain.connect(audioBoostCompressor);
                audioBoostCompressor.connect(audioBoostContext.destination);
                applyAudioBoost();
                if (audioBoostContext.state === 'suspended') audioBoostContext.resume().catch(() => {});
                return true;
            } catch (error) {
                console.warn('QuranHub audio boost could not initialise; using standard audio output:', error);
                audioBoostContext = null;
                audioBoostSource = null;
                audioBoostCompressor = null;
                audioBoostGain = null;
                return false;
            }
        }

        let previousVolume = 100;
        function syncVolumeControls(value) {
            const volume = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
            const slider = document.getElementById('volumeSlider');
            const output = document.getElementById('volumeValue');
            const icon = document.getElementById('volumeIcon');
            const muteButton = document.getElementById('volumeMuteBtn');
            if (slider) slider.value = String(volume);
            if (output) output.value = volume + '%';
            if (icon) {
                icon.classList.toggle('fa-volume-mute', volume === 0);
                icon.classList.toggle('fa-volume-up', volume > 0);
            }
            if (muteButton) muteButton.setAttribute('aria-label', volume === 0 ? 'Unmute audio' : 'Mute audio');
        }
        const savedVolumeRaw = storageGet('quranhub_volume');
        const savedVolume = savedVolumeRaw === null || savedVolumeRaw === '' ? 100 : Number(savedVolumeRaw);
        if (Number.isFinite(savedVolume) && savedVolume >= 0 && savedVolume <= 100) {
            audioPlayer.volume = savedVolume / 100;
            if (savedVolume > 0) previousVolume = savedVolume;
        } else {
            audioPlayer.volume = 1;
        }
        syncVolumeControls(audioPlayer.volume * 100);

        function setVolume(value) {
            const volume = Math.max(0, Math.min(100, Number(value) || 0));
            audioPlayer.volume = volume / 100;
            storageSet('quranhub_volume', String(volume));
            if (volume > 0) previousVolume = volume;
            syncVolumeControls(volume);
        }

        function toggleMute() {
            if (audioPlayer.volume > 0) {
                previousVolume = Math.max(1, Math.round(audioPlayer.volume * 100));
                audioPlayer.volume = 0;
                storageSet('quranhub_volume', '0');
            } else {
                audioPlayer.volume = Math.max(1, previousVolume) / 100;
                storageSet('quranhub_volume', String(previousVolume));
            }
            syncVolumeControls(audioPlayer.volume * 100);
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
            showModal('Available Quran reciters', '<p style="color:var(--text-secondary);margin-bottom:12px;">All supported reciters are listed below. QuranHub checks whether each has a complete-Surah recording for Surah ' + chapter + '. A link can exist even when the remote server blocks browser playback verification.</p><p id="reciter-test-summary" style="font-weight:700;margin-bottom:10px;">Checking ' + RECITERS.length + ' reciters…</p><div id="reciterTestResults"></div>');
            const target = document.getElementById('reciterTestResults');
            if (!target) return;
            target.innerHTML = RECITERS.map(r => '<div id="reciter-test-' + r.id + '" style="padding:10px 2px;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center;gap:10px;"><strong>' + r.name + '</strong><span style="text-align:right;">Checking…</span></div>').join('');
            let linksFound = 0;
            let playbackVerified = 0;
            await Promise.all(RECITERS.map(async reciter => {
                const row = document.getElementById('reciter-test-' + reciter.id);
                if (!row) return;
                const status = row.querySelector('span');
                try {
                    const url = await getChapterAudioUrl(reciter.id, chapter);
                    if (!url) throw new Error('No complete-Surah recording for this chapter');
                    linksFound++;
                    status.textContent = 'Recording found · checking playback…';
                    status.style.color = '#d4a853';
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
                        const timer = setTimeout(() => finish(false), 10000);
                        probe.preload = 'metadata';
                        probe.onloadedmetadata = () => finish(probe.duration > 0);
                        probe.onerror = () => finish(false);
                        probe.src = url;
                        probe.load();
                    });
                    if (playable) {
                        playbackVerified++;
                        status.textContent = 'Available · playback verified';
                        status.style.color = '#4caf50';
                    } else {
                        status.textContent = 'Recording link found · playback not verified';
                        status.style.color = '#d4a853';
                    }
                } catch (error) {
                    console.warn('Reciter check failed for ' + reciter.name, error);
                    status.textContent = error.message || 'No recording found';
                    status.style.color = '#ff8a65';
                }
                const summary = document.getElementById('reciter-test-summary');
                if (summary) summary.textContent = linksFound + ' recording links found · ' + playbackVerified + ' playback checks passed · ' + RECITERS.length + ' reciters listed';
            }));
            const summary = document.getElementById('reciter-test-summary');
            if (summary) summary.textContent = linksFound + ' recording links found · ' + playbackVerified + ' playback checks passed · ' + RECITERS.length + ' reciters listed';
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
            const readyReciters = [];
            const total = RECITERS.length;
            const updateProgress = (message, reciterPercent, reciterName) => {
                const done = completed + skipped + failures.length;
                const overall = Math.round((done / total) * 100);
                const label = reciterName ? message + ' · ' + reciterName : message;
                const detail = done + ' of ' + total + ' reciters processed · ' + completed + ' saved · ' + skipped + ' already saved · ' + failures.length + ' failed';
                updateAudioDownloadProgress(label, overall, detail);
                const fill = document.getElementById('quranhub-download-fill');
                const pct = document.getElementById('quranhub-download-percent');
                if (reciterPercent !== undefined && reciterPercent !== null) {
                    if (fill) fill.style.width = reciterPercent + '%';
                    if (pct) pct.textContent = reciterPercent + '%';
                }
            };

            for (const reciter of RECITERS) {
                const key = reciter.id + ':' + number;
                try {
                    const existing = await getAudioBlob(key);
                    const nativeExisting = window.QuranHubNative && typeof window.QuranHubNative.getAudioUrl === 'function'
                        ? window.QuranHubNative.getAudioUrl(key) : null;
                    if ((existing && existing.size > 0) || nativeExisting) {
                        skipped++;
                        readyReciters.push(reciter);
                        updateProgress(reciter.name + ' is already saved.', null, 'Complete');
                        continue;
                    }

                    updateProgress('Finding recording', 0, reciter.name);
                    const audioUrl = await getChapterAudioUrl(reciter.id, number);

                    if (window.QuranHubNative && typeof window.QuranHubNative.downloadAudio === 'function') {
                        updateProgress('Downloading', 0, reciter.name);
                        await downloadAudioWithAndroid(audioUrl, key, (loaded, totalBytes) => {
                            const percent = totalBytes > 0 ? Math.min(99, Math.round(loaded / totalBytes * 100)) : null;
                            const detail = totalBytes > 0 ? formatAudioBytes(loaded) + ' / ' + formatAudioBytes(totalBytes) : formatAudioBytes(loaded) + ' downloaded';
                            updateProgress('Downloading ' + reciter.name, percent, detail);
                        });
                        const savedUrl = window.QuranHubNative.getAudioUrl(key);
                        if (!savedUrl) throw new Error('Downloaded file could not be verified');
                        completed++;
                        readyReciters.push(reciter);
                        updateProgress('Saved', null, reciter.name);
                        continue;
                    }

                    const blob = await fetchAudioBlobWithProgress(audioUrl, (loaded, totalBytes) => {
                        const percent = totalBytes > 0 ? Math.min(99, Math.round(loaded / totalBytes * 100)) : null;
                        updateProgress('Downloading ' + reciter.name, percent, totalBytes > 0 ? formatAudioBytes(loaded) + ' / ' + formatAudioBytes(totalBytes) : formatAudioBytes(loaded) + ' downloaded');
                    });
                    if (!blob || blob.size < 1024) throw new Error('Downloaded audio is empty or incomplete');
                    await saveAudioBlob(key, blob);
                    completed++;
                    readyReciters.push(reciter);
                    updateProgress('Saved', null, reciter.name);
                } catch (error) {
                    failures.push(reciter.name + ': ' + error.message);
                    updateProgress('Could not save', null, reciter.name);
                }
            }

            const done = completed + skipped;
            const allSaved = failures.length === 0;
            setCardDownloadState(number, allSaved ? 'saved' : (done > 0 ? 'partial' : 'error'));
            const summary = 'Surah ' + name + ': ' + completed + ' newly downloaded, ' + skipped + ' already saved, ' + failures.length + ' failed.';
            updateAudioDownloadProgress(allSaved ? 'Surah ' + name + ' is ready' : 'Surah ' + name + ' download finished with errors', 100, summary);
            if (readyReciters.length) {
                let chosen = readyReciters.find(r => r.id === currentReciterId) || readyReciters[0];
                currentReciterId = chosen.id;
                currentReciterName = chosen.name;
                storageSet('quranhub_reciter', String(chosen.id));
                populateReciters();
                updateAudioDownloadProgress('Download complete · playing ' + chosen.name, 100, 'Starting Surah ' + name);
                playSurah(number, name, 0);
                finishAudioDownloadProgress('Playing Surah ' + name + ' · ' + chosen.name, true);
            } else {
                finishAudioDownloadProgress('No playable recording was downloaded for Surah ' + name, false);
            }
            showToast(summary);
            if (await isReciterAudioSaved(currentReciterId, number)) playSurah(number, name);
            else showToast('The selected reciter could not be saved. Choose a compatible reciter and retry.');
        }

        function openOfflineAudioLibrary() {
            const bridge = window.QuranHubNative;
            if (!bridge || typeof bridge.getAudioLibraryJson !== 'function') {
                showModal('Offline audio library', '<p>Device audio library management is available in the installed Android app.</p>');
                return;
            }
            let entries = [];
            try { entries = JSON.parse(bridge.getAudioLibraryJson() || '[]'); } catch (error) {
                showModal('Offline audio library', '<p>The saved audio index could not be read. Reopen QuranHub and try again.</p>');
                return;
            }
            entries.sort((left, right) => {
                const leftParts = left.key.split(':').map(Number);
                const rightParts = right.key.split(':').map(Number);
                return leftParts[1] - rightParts[1] || leftParts[0] - rightParts[0];
            });
            const totalBytes = entries.reduce((sum, item) => sum + (Number(item.bytes) || 0), 0);
            const formatDate = value => value ? new Date(value).toLocaleDateString() : 'Date unavailable';
            const rows = entries.map(item => {
                const parts = item.key.split(':').map(Number);
                const reciter = RECITERS.find(candidate => candidate.id === parts[0]);
                const surah = surahs[parts[1] - 1];
                const title = surah ? 'Surah ' + surah.name : 'Surah ' + parts[1];
                const reciterName = reciter ? reciter.name : 'Reciter ' + parts[0];
                return '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid var(--border-color);">' +
                    '<div style="min-width:0;"><strong>' + title + '</strong><div style="font-size:13px;color:var(--text-secondary);">' + reciterName + ' · ' + formatAudioBytes(Number(item.bytes) || 0) + ' · ' + formatDate(item.savedAt) + '</div></div>' +
                    '<div style="display:flex;gap:7px;flex-shrink:0;"><button class="action-btn" style="padding:7px 10px;" onclick="playOfflineAudioEntry(' + JSON.stringify(item.key) + ')">Play</button><button class="action-btn" style="padding:7px 10px;" onclick="deleteOfflineAudio(' + JSON.stringify(item.key) + ')">Delete</button></div></div>';
            }).join('');
            showModal('Offline audio library', '<p style="color:var(--text-secondary);margin-bottom:12px;">' + entries.length + ' saved recordings · ' + formatAudioBytes(totalBytes) + '<br>Stored in Internal storage/QuranHub/offline-audio. MP3 files play directly inside QuranHub.</p>' +
                (rows || '<p>No offline recordings found yet. Download a Surah to build your library.</p>') +
                '<div style="margin-top:14px;text-align:right;"><button class="action-btn" onclick="closeModal()">Close</button></div>');
        }

        function playOfflineAudioEntry(key) {
            const parts = String(key).split(':').map(Number);
            if (parts.length !== 2 || !parts.every(Number.isFinite)) return;
            currentReciterId = parts[0];
            currentReciterName = (RECITERS.find(candidate => candidate.id === currentReciterId) || RECITERS[0]).name;
            storageSet('quranhub_reciter', String(currentReciterId));
            const selector = document.getElementById('reciterSelect');
            if (selector) selector.value = String(currentReciterId);
            const surah = surahs[parts[1] - 1];
            closeModal();
            if (surah) playSurah(surah.number, surah.name, 0);
        }

        function deleteOfflineAudio(key) {
            const bridge = window.QuranHubNative;
            if (!bridge || typeof bridge.deleteAudio !== 'function') {
                showToast('Audio deletion is only available in the Android app.');
                return;
            }
            if (!window.confirm('Delete this downloaded recording from this device?')) return;
            const deleted = bridge.deleteAudio(key);
            if (deleted) {
                showToast('Downloaded recording deleted.');
                openOfflineAudioLibrary();
            } else {
                showToast('Could not delete this recording. Check storage access and try again.');
            }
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

