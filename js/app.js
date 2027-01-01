function toggleTheme() {
            const body = document.body;
            const themeIcon = document.getElementById('themeIcon');
            body.classList.toggle('light-theme');
            if (body.classList.contains('light-theme')) {
                themeIcon.classList.remove('fa-moon');
                themeIcon.classList.add('fa-sun');
                storageSet('theme', 'light');
            } else {
                themeIcon.classList.remove('fa-sun');
                themeIcon.classList.add('fa-moon');
                storageSet('theme', 'dark');
            }
        }

        function loadTheme() {
            const savedTheme = storageGet('theme');
            if (savedTheme === 'light') {
                document.body.classList.add('light-theme');
                const themeIcon = document.getElementById('themeIcon');
                themeIcon.classList.remove('fa-moon');
                themeIcon.classList.add('fa-sun');
            }
        }

        let deferredInstallPrompt = null;
        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            deferredInstallPrompt = e;
            const el = document.getElementById('installPrompt');
            if (el && !storageGet('quranhub_install_dismissed')) el.style.display = 'flex';
        });
        async function installApp() {
            const isIos = /iP(hone|ad|od)/.test(navigator.userAgent) && !window.MSStream;
            if (deferredInstallPrompt) {
                const promptEvent = deferredInstallPrompt;
                deferredInstallPrompt = null;
                try {
                    await promptEvent.prompt();
                    const choice = await promptEvent.userChoice;
                    const el = document.getElementById('installPrompt');
                    if (el) el.style.display = 'none';
                    if (choice && choice.outcome === 'accepted') {
                        storageRemove('quranhub_install_dismissed');
                    } else {
                        storageSet('quranhub_install_dismissed', '1');
                    }
                } catch (error) {
                    console.error('QuranHub installation prompt failed:', error);
                    showToast('Open Chrome menu (⋮) and choose "Add to Home screen" or "Install app".');
                }
            } else if (isIos) {
                showToast('Tap the Share icon, then "Add to Home Screen" to install.');
            } else {
                showToast('Open Chrome menu (⋮) and choose "Add to Home screen" or "Install app".');
            }
        }

        window.addEventListener('appinstalled', () => {
            const el = document.getElementById('installPrompt');
            if (el) el.style.display = 'none';
            storageRemove('quranhub_install_dismissed');
            showToast('QuranHub installed successfully.');
        });

        function loadBookmarks(prefix) {
            const bookmarks = safeLocalJSON('quranhub_bookmarks', []);
            bookmarks.forEach(num => {
                const btn = document.getElementById('bookmark-' + (prefix || '') + num);
                if (btn) {
                    btn.style.background = 'rgba(212,168,83,0.2)';
                    btn.style.color = 'var(--accent)';
                    btn.style.borderColor = 'var(--accent)';
                    const icon = btn.querySelector('i');
                    if (icon) { icon.classList.remove('far'); icon.classList.add('fas'); }
                }
            });
        }

        function showSaved(e) {
            if (e && e.preventDefault) e.preventDefault();
            const grid = document.getElementById('savedGrid');
            const sec = document.getElementById('savedSection');
            const bookmarks = safeLocalJSON('quranhub_bookmarks', []);
            if (bookmarks.length === 0) {
                grid.innerHTML = '<div class="saved-empty">No saved surahs yet. Tap any surah to play and save it for quick replay.</div>';
            } else {
                grid.innerHTML = bookmarks.map(n => createSurahCard(surahs[n - 1], 'saved')).join('');
            }
            sec.style.display = 'block';
            sec.scrollIntoView({ behavior: 'smooth' });
        }

        function loadResume() {
            const btn = document.getElementById('resumeBtn');
            if (!btn) return;
            const last = safeLocalJSON('quranhub_last', null);
            if (last && last.number && surahs[last.number - 1]) {
                btn.style.display = 'block';
                btn.innerHTML = '<i class="fas fa-play"></i> Resume: Surah ' + surahs[last.number - 1].name;
            } else {
                btn.style.display = 'none';
            }
        }

        function resumePlayback() {
            const last = safeLocalJSON('quranhub_last', null);
            if (!last || !last.number) return;
            const s = surahs[last.number - 1];
            if (s) playSurah(s.number, s.name, last.time);
        }

        document.addEventListener('DOMContentLoaded', () => {
            renderSurahs(surahs);
            loadTheme();
            updateModeButtons();
            populateReciters();
            loadBookmarks();
            loadResume();
            loadDailyHadith();
            showQuranHubWelcome();

            const installPromptEl = document.getElementById('installPrompt');
            const installBtn = document.getElementById('installBtn');
            const installDismiss = document.getElementById('installDismiss');
            if (installBtn) installBtn.addEventListener('click', installApp);
            if (installDismiss) installDismiss.addEventListener('click', () => {
                storageSet('quranhub_install_dismissed', '1');
                if (installPromptEl) installPromptEl.style.display = 'none';
            });
        });


/* Prayer-time notification ringtone selector */
(function () {
    const choices = [
        { id: 'adhan', name: 'Arabic Adhan', detail: 'Traditional call to prayer', kind: 'Default' },
        { id: 'nasheed_1', name: 'Alhamdulilah', detail: 'Vocal-only nasheed · SyedsLife', kind: 'Nasheed' },
        { id: 'nasheed_2', name: 'Fedai', detail: 'Palestinian patriotic nasheed · Ali Ismail', kind: 'Nasheed' },
        { id: 'nasheed_3', name: 'Ramadan Masnavi', detail: 'Devotional recitation · Saeed Hatamzadeh-Varmazyar', kind: 'Nasheed' },
        { id: 'nasheed_4', name: 'Praise God Before Dawn', detail: 'Yemeni devotional heritage chant · Yyaabb', kind: 'Nasheed' },
        { id: 'nasheed_5', name: 'Azaan Maahur', detail: 'Persian Adhan melody · Saeed Hatamzadeh-Varmazyar', kind: 'Adhan style' },
        { id: 'adhan_01', name: "Makkah — Muhammad Ramadan Saad", detail: "Makkah · Masjid al-Haram", kind: 'Adhan' },
        { id: 'adhan_02', name: "Makkah — Ali Ibn Ahmad Mala 1", detail: "Makkah · Masjid al-Haram", kind: 'Adhan' },
        { id: 'adhan_03', name: "Makkah — Ali Ibn Ahmad Mala 2", detail: "Makkah · Masjid al-Haram", kind: 'Adhan' },
        { id: 'adhan_04', name: "Makkah — Ali Ibn Ahmad Mala 3", detail: "Makkah · Masjid al-Haram", kind: 'Adhan' },
        { id: 'adhan_05', name: "Makkah — Ali Ibn Ahmad Mala 4", detail: "Makkah · Masjid al-Haram", kind: 'Adhan' },
        { id: 'adhan_06', name: "Makkah — Ali Ibn Ahmad Mala 5", detail: "Makkah · Masjid al-Haram", kind: 'Adhan' },
        { id: 'adhan_07', name: "Makkah — Ali Ibn Ahmad Mala 6", detail: "Makkah · Masjid al-Haram", kind: 'Adhan' },
        { id: 'adhan_08', name: "Makkah — Muhammad Khaleel Raml", detail: "Makkah · Masjid al-Haram", kind: 'Adhan' },
        { id: 'adhan_09', name: "Makkah — Nayf Fedah", detail: "Makkah · Masjid al-Haram", kind: 'Adhan' },
        { id: 'adhan_10', name: "Makkah — Faruq Abdul Rahman Hadrawe", detail: "Makkah · Masjid al-Haram", kind: 'Adhan' },
        { id: 'adhan_11', name: "Madinah — Assem Bukhrare", detail: "Madinah · Prophet's Mosque", kind: 'Adhan' },
        { id: 'adhan_12', name: "Al-Aqsa — NurDin Hamza Al Maghriby", detail: "Jerusalem · Al-Aqsa Mosque", kind: 'Adhan' },
        { id: 'adhan_13', name: "Al-Aqsa — Najee Qazaz", detail: "Jerusalem · Al-Aqsa Mosque", kind: 'Adhan' },
        { id: 'adhan_14', name: "Al-Aqsa — Mosque Adhan", detail: "Jerusalem · Al-Aqsa Mosque", kind: 'Adhan' },
        { id: 'adhan_15', name: "Madinah — Prophet's Mosque 1", detail: "Madinah · Prophet's Mosque", kind: 'Adhan' },
        { id: 'adhan_16', name: "Madinah — Prophet's Mosque 2", detail: "Madinah · Prophet's Mosque", kind: 'Adhan' },
        { id: 'adhan_17', name: "Fajr — Makkah Haram", detail: "Fajr · Masjid al-Haram, Makkah", kind: 'Adhan' },
        { id: 'adhan_18', name: "Fajr — Madinah Haram", detail: "Fajr · Prophet's Mosque, Madinah", kind: 'Adhan' },
        { id: 'adhan_19', name: "Fajr — Cairo", detail: "Fajr · Cairo, Egypt", kind: 'Adhan' },
        { id: 'adhan_20', name: "Fajr — Algeria", detail: "Fajr · Algeria", kind: 'Adhan' }
    ];
    let selected = 'adhan';
    let previewing = null;
    let previewTimer = null;
    const nativeBridge = () => window.QuranHubNative || null;

    function stopPreview() {
        if (previewTimer) clearTimeout(previewTimer);
        previewTimer = null;
        const native = nativeBridge();
        if (previewing && native && typeof native.stopPrayerRingtonePreview === 'function') native.stopPrayerRingtonePreview();
        previewing = null;
    }
    function render() {
        const list = document.getElementById('qh-prayer-ringtone-list');
        if (!list) return;
        list.innerHTML = choices.map(item => {
            const active = selected === item.id;
            const playing = previewing === item.id;
            return '<article class="qh-prayer-tone-card ' + (active ? 'is-selected' : '') + '">' +
                '<div class="qh-prayer-tone-icon"><i class="fas fa-music"></i></div>' +
                '<div class="qh-prayer-tone-copy"><div class="qh-prayer-tone-title">' + item.name +
                (active ? '<span class="qh-prayer-tone-current"><i class="fas fa-check"></i> Selected</span>' : '') +
                '</div><p>' + item.detail + '</p><small>' + item.kind + '</small></div>' +
                '<div class="qh-prayer-tone-actions"><button type="button" class="qh-prayer-tone-preview" onclick="previewPrayerRingtone(\'' + item.id + '\')">' +
                (playing ? '<i class="fas fa-stop"></i> Stop' : '<i class="fas fa-play"></i> Preview') +
                '</button><button type="button" class="qh-prayer-tone-select" onclick="selectPrayerRingtone(\'' + item.id + '\')" ' +
                (active ? 'disabled' : '') + '>' + (active ? 'In use' : 'Use') + '</button></div></article>';
        }).join('');
    }

    window.showPrayerRingtoneSettings = function () {
        const native = nativeBridge();
        if (!native || typeof native.getPrayerRingtoneSelection !== 'function') {
            if (typeof showToast === 'function') showToast('Prayer ringtone selection is available in the installed Android app.');
            return;
        }
        try {
            const current = native.getPrayerRingtoneSelection();
            selected = choices.some(item => item.id === current) ? current : 'adhan';
        } catch (_) { selected = 'adhan'; }
        let overlay = document.getElementById('qh-prayer-ringtone-overlay');
        if (!overlay) {
            overlay = document.createElement('section');
            overlay.id = 'qh-prayer-ringtone-overlay';
            overlay.className = 'qh-prayer-ringtone-overlay';
            overlay.innerHTML = '<div class="qh-prayer-tone-shell"><header class="qh-prayer-tone-header"><div><span class="qh-prayer-tone-kicker">PRAYER NOTIFICATIONS</span><h2>Adhan Settings</h2><p>Choose the ringtone used at each of the five daily prayer times.</p></div><button type="button" class="qh-prayer-tone-close" aria-label="Close" onclick="closePrayerRingtoneSettings()">×</button></header>' +
                '<div class="qh-prayer-tone-note"><i class="fas fa-clock"></i><span>This selection applies to Fajr, Dhuhr, Asr, Maghrib and Isha. Your separate reminder 15 minutes later remains unchanged.</span></div>' +
                '<div id="qh-prayer-ringtone-list" class="qh-prayer-tone-list"></div>' +
                '<footer class="qh-prayer-tone-footer">All 26 choices work offline and loop for at least 60 seconds. Existing nasheed credits are listed in the bundled notices. The 20 added Adhan recordings are selected from the Assabile catalogue; audio files are mirrored by Kiwifu/adhan-mp3. Reuse permission for the selected recordings was confirmed by the project owner. Full source and attribution notes are bundled with the app.</footer></div>';
            document.body.appendChild(overlay);
        }
        overlay.classList.add('is-open');
        document.body.classList.add('qh-prayer-tone-open');
        render();
    };

    window.closePrayerRingtoneSettings = function () {
        stopPreview();
        const overlay = document.getElementById('qh-prayer-ringtone-overlay');
        if (overlay) overlay.classList.remove('is-open');
        document.body.classList.remove('qh-prayer-tone-open');
    };

    window.previewPrayerRingtone = function (id) {
        const native = nativeBridge();
        if (!choices.some(item => item.id === id) || !native) return;
        if (previewing === id) { stopPreview(); render(); return; }
        stopPreview();
        if (typeof native.previewPrayerRingtone !== 'function') {
            if (typeof showToast === 'function') showToast('Ringtone preview is unavailable in this app version.');
            return;
        }
        native.previewPrayerRingtone(id);
        previewing = id;
        render();
        previewTimer = setTimeout(() => { previewing = null; previewTimer = null; render(); }, 26000);
    };

    window.selectPrayerRingtone = function (id) {
        const native = nativeBridge();
        if (!choices.some(item => item.id === id) || !native || typeof native.setPrayerRingtoneSelection !== 'function') return;
        try {
            if (!native.setPrayerRingtoneSelection(id)) throw new Error('The selected ringtone is not available in this app build.');
            stopPreview();
            selected = id;
            render();
            const item = choices.find(value => value.id === id);
            if (typeof showToast === 'function') showToast(item.name + ' is now your prayer-time ringtone.');
        } catch (error) {
            if (typeof showToast === 'function') showToast(error.message || 'Could not save prayer ringtone.');
        }
    };

    document.addEventListener('visibilitychange', () => {
        if (document.hidden && previewing) { stopPreview(); render(); }
    });
})();


/* First-launch welcome screen: shown once per app storage profile. */
window.showQuranHubWelcome = function () {
    const screen = document.getElementById('qh-welcome-screen');
    if (!screen) return;
    try {
        if (storageGet('quranhub_welcome_seen_v1') === '1') return;
    } catch (_) {}
    screen.hidden = false;
    document.body.classList.add('qh-welcome-active');
};

window.dismissQuranHubWelcome = function () {
    const screen = document.getElementById('qh-welcome-screen');
    try { storageSet('quranhub_welcome_seen_v1', '1'); } catch (_) {}
    if (!screen) return;
    screen.classList.add('is-leaving');
    document.body.classList.remove('qh-welcome-active');
    window.setTimeout(() => { screen.hidden = true; screen.classList.remove('is-leaving'); }, 300);
};
