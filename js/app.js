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

        let currentSurahNumber = 0;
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
            

            const installPromptEl = document.getElementById('installPrompt');
            const installBtn = document.getElementById('installBtn');
            const installDismiss = document.getElementById('installDismiss');
            if (installBtn) installBtn.addEventListener('click', installApp);
            if (installDismiss) installDismiss.addEventListener('click', () => {
                storageSet('quranhub_install_dismissed', '1');
                if (installPromptEl) installPromptEl.style.display = 'none';
            });
        });