function surahSeoSlug(surah) {
            const slug = surah.name.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
            return String(surah.number).padStart(3, '0') + '-' + slug;
        }

        function createSurahCard(surah, prefix) {
            const isSaved = safeLocalJSON('quranhub_bookmarks', []).includes(surah.number);
            const safeName = surah.name.replace(/'/g, "\\'");
            return `<div class="surah-card" id="surah-card-${surah.number}" onclick="onSurahCardTap(${surah.number}, '${safeName}')">
                <div class="surah-header">
                    <div class="surah-number">${surah.number}</div>
                    <div class="surah-type">${surah.type} • ${surah.verses} verses</div>
                </div>
                <div class="surah-names">
                    <div class="surah-name-arabic">${surah.nameArabic}</div>
                    <div class="surah-name-english">${surah.name}</div>
                    <div class="surah-meaning">${surah.meaning}</div>
                </div>
                <div class="surah-card-actions" style="display:flex;align-items:center;gap:10px;margin-top:12px;">
                    <button class="action-btn read" onclick="event.stopPropagation();viewVisualQuran(${surah.number})" title="Read"><i class="fas fa-book-open"></i> Read</button>
                    <a class="action-btn read" href="/surah/${surahSeoSlug(surah)}/" title="Surah guide" onclick="if(window.QuranHubNative){event.preventDefault();event.stopPropagation();viewVisualQuran(${surah.number});}else{event.stopPropagation();}">Guide</a>
                    <span id="surah-flag-${surah.number}" class="saved-flag" title="Saved" style="color:var(--accent);">${isSaved ? '<i class="fas fa-bookmark"></i>' : ''}</span>
                </div>
            </div>`;
        }

        let currentFilter = 'all';

        function filterByType(type) {
            currentFilter = type;
            document.querySelectorAll('[id^="filter"]').forEach(btn => {
                btn.style.background = 'var(--card-bg)';
                btn.style.color = 'var(--text-secondary)';
                btn.style.border = '1px solid var(--border-color)';
            });
            const activeBtn = document.getElementById(type === 'all' ? 'filterAll' : type === 'Meccan' ? 'filterMeccan' : 'filterMedinan');
            if (activeBtn) {
                activeBtn.style.background = 'var(--primary)';
                activeBtn.style.color = 'var(--text-primary)';
                activeBtn.style.border = 'none';
            }
            applyFilters();
        }

        function applyFilters() {
            const searchTerm = document.getElementById('searchInput').value.toLowerCase().trim();
            let filtered = surahs;

            if (currentFilter !== 'all') {
                filtered = filtered.filter(surah => surah.type === currentFilter);
            }

            if (searchTerm !== '') {
                filtered = filtered.filter(surah =>
                    surah.name.toLowerCase().includes(searchTerm) ||
                    surah.nameArabic.includes(searchTerm) ||
                    surah.meaning.toLowerCase().includes(searchTerm) ||
                    surah.number.toString() === searchTerm
                );
            }

            renderSurahs(filtered);
        }

        function renderSurahs(surahList) {
            const grid = document.getElementById('surahGrid');
            if (surahList.length === 0) {
                grid.innerHTML = '<div style="text-align:center;padding:60px;color:var(--text-secondary);"><i class="fas fa-search" style="font-size:4rem;"></i><h3>No surahs found</h3></div>';
                return;
            }
            grid.innerHTML = surahList.map(createSurahCard).join('');
        }

        function searchSurahs(query) {
            applyFilters();
            const resultsBox = document.getElementById('surahSearchResults');
            const term = String(query || '').trim().toLowerCase();
            if (!resultsBox) return;
            if (!term) {
                resultsBox.hidden = true;
                resultsBox.innerHTML = '';
                return;
            }
            const matches = surahs.filter(surah =>
                surah.name.toLowerCase().includes(term) ||
                surah.nameArabic.includes(term) ||
                surah.meaning.toLowerCase().includes(term) ||
                String(surah.number) === term
            ).slice(0, 7);
            if (!matches.length) {
                resultsBox.innerHTML = '<div class="surah-search-empty">No matching Surah found</div>';
                resultsBox.hidden = false;
                return;
            }
            resultsBox.innerHTML = matches.map(surah =>
                '<button type="button" class="surah-search-result" role="option" onclick="openSurahFromSearch(' + surah.number + ')">' +
                '<span class="surah-search-result-number">' + surah.number + '</span>' +
                '<span class="surah-search-result-names"><strong>' + escapeHtml(surah.name) + '</strong><small>' + escapeHtml(surah.meaning) + '</small></span>' +
                '<span class="surah-search-result-arabic" lang="ar" dir="rtl">' + escapeHtml(surah.nameArabic) + '</span>' +
                '</button>'
            ).join('');
            resultsBox.hidden = false;
        }

        function openSurahFromSearch(number) {
            const resultsBox = document.getElementById('surahSearchResults');
            if (resultsBox) resultsBox.hidden = true;
            viewVisualQuran(Number(number));
        }

        function handleSurahSearchKeydown(event) {
            if (event.key !== 'Enter') return;
            const first = document.querySelector('#surahSearchResults .surah-search-result');
            if (first) {
                event.preventDefault();
                first.click();
            }
        }

        let activeReaderSurahNumber = null;
        let activeReaderSurahName = '';
        let activeReaderSection = 'surah';

        function updateSurahSectionNavigation() {
            const nav = document.getElementById('surahSectionNav');
            const reader = document.getElementById('visualQuranPage');
            const visible = !!(nav && reader && reader.classList.contains('active') && activeReaderSurahNumber);
            if (nav) nav.hidden = !visible;
            if (nav) nav.querySelectorAll('[data-reader-section]').forEach(button => {
                const active = button.dataset.readerSection === activeReaderSection;
                button.classList.toggle('is-active', active);
                if (active) button.setAttribute('aria-current', 'page');
                else button.removeAttribute('aria-current');
            });
        }

        function navigateReaderSection(section) {
            if (!activeReaderSurahNumber) return;
            const number = activeReaderSurahNumber;
            const name = activeReaderSurahName || surahs[number - 1].name;
            if (section === 'surah') {
                activeReaderSection = 'surah';
                closeModal();
                updateSurahSectionNavigation();
                const page = document.getElementById('visualQuranPage');
                if (page) page.scrollTo({ top: 0, behavior: 'smooth' });
                return;
            }
            if (section === 'seerah') return viewSeerah(number, name);
            if (section === 'hadith') return viewHadith(number, name);
            if (section === 'translation') return viewTranslation(number, name);
            if (section === 'meaning') return viewMeaning(number, name);
            if (section === 'tafsir') return viewTafsir(number, name);
        }

        function showModal(title, content) { 
            document.getElementById('modalTitle').textContent = title; 
            document.getElementById('modalBody').innerHTML = content; 
            document.getElementById('modalOverlay').classList.add('active');
            updateSurahSectionNavigation();
        }
        function closeModal() { document.getElementById('modalOverlay').classList.remove('active'); }
        document.getElementById('modalOverlay').addEventListener('click', function(e) { if (e.target === this) closeModal(); });
        document.addEventListener('keydown', function(e) { if (e.key === 'Escape') { closeModal(); closeVisualQuran(); } });

        function toggleBookmark(number) {
            let bookmarks = safeLocalJSON('quranhub_bookmarks', []);
            const btn = document.getElementById(`bookmark-${number}`);
            const icon = btn.querySelector('i');

            if (bookmarks.includes(number)) {
                bookmarks = bookmarks.filter(n => n !== number);
                btn.style.background = 'transparent';
                btn.style.color = 'var(--text-secondary)';
                icon.classList.remove('fas');
                icon.classList.add('far');
            } else {
                bookmarks.push(number);
                btn.style.background = 'rgba(212,168,83,0.2)';
                btn.style.color = 'var(--accent)';
                btn.style.borderColor = 'var(--accent)';
                icon.classList.remove('far');
                icon.classList.add('fas');
            }

            storageSet('quranhub_bookmarks', JSON.stringify(bookmarks));
        }

        function getVerseBookmarks() {
            const saved = safeLocalJSON('quranhub_verse_bookmarks', []);
            return Array.isArray(saved) ? saved.filter(item => item && Number.isInteger(Number(item.surah)) && Number.isInteger(Number(item.ayah))) : [];
        }

        function toggleVerseBookmark(surahNumber, verseNumber, button) {
            const saved = getVerseBookmarks();
            const key = surahNumber + ':' + verseNumber;
            const exists = saved.some(item => item.surah + ':' + item.ayah === key);
            const next = exists
                ? saved.filter(item => item.surah + ':' + item.ayah !== key)
                : saved.concat([{ surah: surahNumber, ayah: verseNumber, savedAt: Date.now() }]);
            storageSet('quranhub_verse_bookmarks', JSON.stringify(next));
            if (button) {
                button.classList.toggle('is-saved', !exists);
                button.setAttribute('aria-label', exists ? 'Save this ayah' : 'Remove ayah bookmark');
                button.innerHTML = exists ? '<i class="far fa-bookmark"></i>' : '<i class="fas fa-bookmark"></i>';
            }
            showToast(exists ? 'Ayah bookmark removed.' : 'Ayah saved to your bookmarks.');
        }

        function openSavedAyah(surahNumber, verseNumber) {
            closeModal();
            viewVisualQuran(surahNumber);
            window.setTimeout(() => {
                const target = document.querySelector('#visContent [data-vkey="' + surahNumber + ':' + verseNumber + '"]');
                if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 650);
        }

        function showVerseBookmarks() {
            const saved = getVerseBookmarks().sort((a, b) => a.surah - b.surah || a.ayah - b.ayah);
            if (!saved.length) {
                showModal('Saved Ayahs', '<p>You have not bookmarked any Ayahs yet. Open a Surah and tap the bookmark icon beside an Ayah number.</p>');
                return;
            }
            const rows = saved.map(item => {
                const surah = surahs[item.surah - 1];
                if (!surah || item.ayah < 1 || item.ayah > surah.verses) return '';
                return '<button class="saved-ayah-row" onclick="openSavedAyah(' + item.surah + ',' + item.ayah + ')"><span><strong>' + escapeHtml(surah.name) + '</strong><small>Ayah ' + item.ayah + '</small></span><i class="fas fa-chevron-right"></i></button>';
            }).filter(Boolean).join('');
            showModal('Saved Ayahs (' + saved.length + ')', '<div class="saved-ayah-list">' + rows + '</div>');
        }

        function shareSurah(number, name) {
            const url = `${window.location.origin}${window.location.pathname}#surah-card-${number}`;
            const text = `Surah ${name} - QuranHub`;

            if (navigator.share) {
                navigator.share({ title: `Surah ${name}`, text, url }).catch(() => {});
            } else if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(url).then(() => alert('Link copied to clipboard!')).catch(() => prompt('Copy this QuranHub link:', url));
            } else {
                prompt('Copy this QuranHub link:', url);
            }
        }

        function loadBookmarks() {
            const bookmarks = safeLocalJSON('quranhub_bookmarks', []);
            bookmarks.forEach(num => {
                const btn = document.getElementById(`bookmark-${num}`);
                if (btn) {
                    btn.style.background = 'rgba(212,168,83,0.2)';
                    btn.style.color = 'var(--accent)';
                    btn.style.borderColor = 'var(--accent)';
                    const icon = btn.querySelector('i');
                    if (icon) {
                        icon.classList.remove('far');
                        icon.classList.add('fas');
                    }
                }
            });
        }

        function showDownloadOptions(number, name) {
            const surah = surahs[number - 1];
            const content = `
                <div style="text-align:center;">
                    <div class="arabic-text" style="text-align:center;margin-bottom:10px;">${surah.nameArabic}</div>
                    <h3 style="color:var(--text-primary);margin-bottom:5px;">${surah.name}</h3>
                    <p style="color:var(--text-secondary);margin-bottom:25px;">${surah.meaning} • ${surah.verses} verses</p>
                    <p style="color:var(--text-secondary);margin-bottom:20px;">Choose an option:</p>
                    <div class="download-options">
                        <div class="download-option" onclick="playSurah(${number}, '${name}')">
                            <i class="fas fa-play"></i>
                            <h4>Play Audio</h4>
                            <p>Listen Online</p>
                        </div>
                        <div class="download-option" onclick="playAllVerses(${number}, '${name}')">
                            <i class="fas fa-play-circle"></i>
                            <h4>Play All Verses</h4>
                            <p>Recite all verses</p>
                        </div>
                        <div class="download-option" onclick="downloadSurahPdf(${number}, '${name}')">
                            <i class="fas fa-file-pdf"></i>
                            <h4>PDF Format</h4>
                            <p>Download as PDF file</p>
                        </div>
                        <div class="download-option" onclick="downloadSurahAudio(${number}, '${name}')">
                            <i class="fas fa-headphones"></i>
                            <h4>Browse Recitations</h4>
                            <p>Save selected reciter for offline playback</p>
                        </div>
                    </div>
                </div>`;
            showModal(`Download Surah ${name}`, content);
        }

        async function downloadSurahPdf(number, name) {
            const paddedNum = number.toString().padStart(3, '0');
            const url = `${PDF_BASE}/${paddedNum}.pdf`;
            const body = document.getElementById('modalBody');
            if (body) body.innerHTML = '<p>Preparing Surah PDF inside QuranHub…</p>';
            try {
                const response = await fetch(url);
                if (!response.ok) throw new Error('PDF download failed: ' + response.status);
                const blob = await response.blob();
                if (!blob.size) throw new Error('PDF file is empty');
                const objectUrl = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = objectUrl;
                link.download = 'Surah_' + number + '_' + name.replace(/[^a-z0-9]+/gi, '_') + '.pdf';
                document.body.appendChild(link);
                link.click();
                link.remove();
                setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
                closeModal();
                showToast('Surah PDF downloaded');
            } catch (error) {
                console.warn('Surah PDF download failed:', error);
                if (body) body.innerHTML = '<p>This PDF source is not available for in-app download right now. You can still read and save the Surah text inside QuranHub.</p>';
            }
        }

        function downloadSurahAudio(number, name) {
            closeModal();
            downloadSurahInBackground(number, name);
        }

        // Offline Quran text and QuranEnc editions are bundled into the Android APK.
        const offlineEditionPromises = {};
        let offlineEditionManifestPromise = null;
        let offlineQuranChaptersPromise = null;

        async function loadOfflineQuranChapters() {
            if (!offlineQuranChaptersPromise) {
                offlineQuranChaptersPromise = (async () => {
                    const response = await fetch('./offline-content/tanzil-uthmani-1.1.txt');
                    if (!response.ok) throw new Error('Bundled Tanzil Quran text is unavailable');
                    const raw = await response.text();
                    const lines = raw.split(/\\r?\\n/);
                    if (lines[lines.length - 1] === '') lines.pop();
                    const expected = surahs.reduce((sum, chapter) => sum + chapter.verses, 0);
                    if (lines.length !== expected || expected !== 6236) {
                        throw new Error('Bundled Quran text failed the 6,236-verse integrity check');
                    }
                    const chapters = {};
                    let cursor = 0;
                    surahs.forEach(chapter => {
                        chapters[chapter.number] = lines.slice(cursor, cursor + chapter.verses);
                        cursor += chapter.verses;
                    });
                    return chapters;
                })().catch(error => {
                    offlineQuranChaptersPromise = null;
                    throw error;
                });
            }
            return offlineQuranChaptersPromise;
        }

        async function loadOfflineEditionManifest() {
            if (!offlineEditionManifestPromise) {
                offlineEditionManifestPromise = fetch('./offline-content/quranenc/manifest.json')
                    .then(response => {
                        if (!response.ok) throw new Error('Offline QuranEnc catalogue is unavailable');
                        return response.json();
                    })
                    .catch(error => {
                        offlineEditionManifestPromise = null;
                        throw error;
                    });
            }
            return offlineEditionManifestPromise;
        }

        async function loadOfflineEdition(editionId) {
            if (!offlineEditionPromises[editionId]) {
                offlineEditionPromises[editionId] = fetch('./offline-content/quranenc/' + encodeURIComponent(editionId) + '.json')
                    .then(response => {
                        if (!response.ok) throw new Error('Offline edition is missing: ' + editionId);
                        return response.json();
                    })
                    .then(payload => {
                        if (!payload || !payload.verses || !payload.edition || payload.edition.id !== editionId) {
                            throw new Error('Offline edition metadata is invalid: ' + editionId);
                        }
                        return payload;
                    })
                    .catch(error => {
                        delete offlineEditionPromises[editionId];
                        throw error;
                    });
            }
            return offlineEditionPromises[editionId];
        }

        function escapeHtml(value) {
            return String(value == null ? '' : value).replace(/[&<>"']/g, character => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
            })[character]);
        }

        function renderPublisherText(value) {
            // QuranEnc packages preserve publisher text/footnotes. Allow only basic
            // formatting elements and remove scripts, styles, event handlers and URLs.
            const parsed = new DOMParser().parseFromString(String(value || ''), 'text/html');
            parsed.querySelectorAll('script,style,iframe,object,embed,form').forEach(node => node.remove());
            const allowed = new Set(['P','BR','B','STRONG','I','EM','U','SUP','SUB','UL','OL','LI','SPAN','DIV','BLOCKQUOTE']);
            parsed.body.querySelectorAll('*').forEach(node => {
                if (!allowed.has(node.tagName)) {
                    node.replaceWith(document.createTextNode(node.textContent || ''));
                    return;
                }
                Array.from(node.attributes).forEach(attribute => node.removeAttribute(attribute.name));
            });
            return parsed.body.innerHTML;
        }

        function getSavedTranslationId() {
            return storageGet('quranhub_offline_translation_id') || 'en_qe_english_saheeh';
        }

        function getSavedTafsirId() {
            return storageGet('quranhub_offline_tafsir_id') || 'ar_qe_arabic_moyassar';
        }

        async function loadOfflineChapterTranslation(number, editionId) {
            const payload = await loadOfflineEdition(editionId);
            const chapter = payload.verses[String(number)] || {};
            return Object.keys(chapter).sort((a, b) => Number(a) - Number(b)).map(verseNumber => ({
                verse_key: number + ':' + verseNumber,
                verse_number: Number(verseNumber),
                translations: [{ text: chapter[verseNumber].text, footnotes: chapter[verseNumber].footnotes || '' }]
            }));
        }

        async function loadOfflineChapterArabic(number) {
            const chapters = await loadOfflineQuranChapters();
            return chapters[number].map((text, index) => ({
                verse_key: number + ':' + (index + 1),
                verse_number: index + 1,
                text_uthmani: text
            }));
        }

        function populateEditionSelect(selectId, editions, selectedId, onChangeName, number, name) {
            const select = document.getElementById(selectId);
            if (!select) return;
            select.innerHTML = editions.map(edition =>
                '<option value="' + escapeHtml(edition.id) + '"' + (edition.id === selectedId ? ' selected' : '') + '>' +
                escapeHtml(edition.name) + ' · ' + escapeHtml(edition.version) + '</option>'
            ).join('');
            select.onchange = function () {
                if (onChangeName === 'translation') {
                    storageSet('quranhub_offline_translation_id', this.value);
                    renderTranslationVerses(number, name, this.value);
                } else {
                    storageSet('quranhub_offline_tafsir_id', this.value);
                    renderTafsirVerses(number, this.value);
                }
            };
        }

        async function renderTranslationVerses(number, name, editionId) {
            const target = document.getElementById('verseContent');
            if (!target) return;
            target.innerHTML = '<p>Opening the bundled translation…</p>';
            try {
                const manifest = await loadOfflineEditionManifest();
                const editions = manifest.editions.filter(edition => !edition.isTafsir);
                const selected = editions.find(edition => edition.id === editionId) || editions.find(edition => edition.id === 'en_qe_english_saheeh') || editions[0];
                if (!selected) throw new Error('No offline translation is bundled');
                const select = document.getElementById('offlineTranslationSelect');
                if (select && select.value !== selected.id) select.value = selected.id;
                storageSet('quranhub_offline_translation_id', selected.id);
                const verses = await loadOfflineChapterTranslation(number, selected.id);
                let html = '<div style="max-height:440px;overflow-y:auto;">';
                verses.forEach(verse => {
                    const translation = verse.translations[0];
                    html += '<div style="margin-bottom:15px;padding:10px;background:rgba(26,71,42,0.3);border-radius:8px;"><strong style="color:var(--accent);">' +
                        escapeHtml(verse.verse_key) + ':</strong> ' + renderPublisherText(translation.text) +
                        (translation.footnotes ? '<details style="margin-top:8px;"><summary>Footnotes</summary><div style="padding:8px;">' + renderPublisherText(translation.footnotes) + '</div></details>' : '') +
                        '</div>';
                });
                target.innerHTML = html + '</div><p style="margin-top:12px;font-size:.8rem;color:var(--text-secondary);">Source: ' +
                    escapeHtml(selected.author) + ' · ' + escapeHtml(selected.source) + ' · version ' + escapeHtml(selected.version) +
                    ' · <a href="https://quranenc.com" target="_blank" rel="noopener">QuranEnc.com</a></p>' +
                    '<details style="margin-top:8px;font-size:.8rem;"><summary>Original edition information</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere;">' + escapeHtml(selected.transcript || '') + '</pre></details>';
            } catch (error) {
                console.error('Offline translation load failed:', error);
                target.innerHTML = '<p>The bundled translation could not be opened. Reinstall the latest verified QuranHub build.</p>';
            }
        }

        async function renderTafsirVerses(number, editionId) {
            const target = document.getElementById('tafsirContent');
            if (!target) return;
            target.innerHTML = '<p>Opening the bundled tafsir…</p>';
            try {
                const manifest = await loadOfflineEditionManifest();
                const editions = manifest.editions.filter(edition => edition.isTafsir);
                const selected = editions.find(edition => edition.id === editionId) || editions.find(edition => edition.id === 'ar_qe_arabic_moyassar') || editions[0];
                if (!selected) throw new Error('No offline tafsir is bundled');
                const select = document.getElementById('offlineTafsirSelect');
                if (select && select.value !== selected.id) select.value = selected.id;
                storageSet('quranhub_offline_tafsir_id', selected.id);
                const payload = await loadOfflineEdition(selected.id);
                const chapter = payload.verses[String(number)] || {};
                let html = '<div style="max-height:440px;overflow-y:auto;"' + (selected.language === 'ar' ? ' dir="rtl"' : '') + '>';
                Object.keys(chapter).sort((a, b) => Number(a) - Number(b)).forEach(verseNumber => {
                    const verse = chapter[verseNumber];
                    html += '<div style="margin-bottom:16px;padding:12px;border-bottom:1px solid var(--border-color);"><strong style="color:var(--accent);">' +
                        number + ':' + verseNumber + '</strong><p style="margin-top:8px;line-height:1.8;color:var(--text-primary);">' +
                        renderPublisherText(verse.text) + '</p>' +
                        (verse.footnotes ? '<details style="margin-top:8px;"><summary>Footnotes</summary><div style="padding:8px;">' + renderPublisherText(verse.footnotes) + '</div></details>' : '') +
                        '</div>';
                });
                target.innerHTML = html + '</div><p style="margin-top:12px;font-size:.8rem;color:var(--text-secondary);">Source: ' +
                    escapeHtml(selected.author) + ' · ' + escapeHtml(selected.source) + ' · version ' + escapeHtml(selected.version) +
                    ' · <a href="https://quranenc.com" target="_blank" rel="noopener">QuranEnc.com</a></p>' +
                    '<details style="margin-top:8px;font-size:.8rem;"><summary>Original edition information</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere;">' + escapeHtml(selected.transcript || '') + '</pre></details>';
            } catch (error) {
                console.error('Offline tafsir load failed:', error);
                target.innerHTML = '<p>The bundled tafsir could not be opened. Reinstall the latest verified QuranHub build.</p>';
            }
        }

        function showOfflineLibraryOverview() {
            const content = '<p style="color:var(--text-secondary);margin-bottom:16px;">These learning resources are included in the Android installation and are available without an internet connection. Reciter audio is stored separately when you choose to download it.</p>' +
                '<div style="display:grid;gap:10px;">' +
                '<section style="padding:12px;border:1px solid var(--border-color);border-radius:9px;"><strong>Quran text</strong><p>6,236 Arabic verses · Tanzil Uthmani 1.1</p><button class="action-btn translation" onclick="closeModal();viewVisualQuran(1)">Open Quran reader</button></section>' +
                '<section style="padding:12px;border:1px solid var(--border-color);border-radius:9px;"><strong>Translations</strong><p>25 editions across 19 languages · QuranEnc.com</p><button class="action-btn translation" onclick="closeModal();viewTranslation(1, \'Al-Fatihah\')">Browse translations</button></section>' +
                '<section style="padding:12px;border:1px solid var(--border-color);border-radius:9px;"><strong>Tafsir</strong><p>7 bundled editions · QuranEnc.com</p><button class="action-btn tafsir" onclick="closeModal();viewTafsir(1, \'Al-Fatihah\')">Browse tafsir</button></section>' +
                '<section style="padding:12px;border:1px solid var(--border-color);border-radius:9px;"><strong>Hadith Encyclopedia</strong><p>2,328 Arabic and English narrations · 452 topic categories · HadeethEnc.com</p><button class="action-btn hadith" onclick="closeModal();viewHadith(1, \'Al-Fatihah\')">Browse hadith</button></section>' +
                '<section style="padding:12px;border:1px solid var(--border-color);border-radius:9px;"><strong>Seerah & History</strong><p>Offline narrations from the HadeethEnc Seerah and History topic; not a complete chronological biography.</p><button class="action-btn seerah" onclick="closeModal();viewSeerah(1, \'Al-Fatihah\')">Browse Seerah reports</button></section>' +
                '<section style="padding:12px;border:1px solid var(--border-color);border-radius:9px;"><strong>Fiqh & worship topics</strong><p>Hadith-based topics covering prayer, fasting, Hajj, Zakat and jurisprudence.</p><button class="action-btn hadith" onclick="closeModal();showOfflineHadithLibrary(\'4\', \'Fiqh and Jurisprudence\')">Browse Fiqh topics</button></section>' +
                '<section style="padding:12px;border:1px solid var(--border-color);border-radius:9px;"><strong>Dua & Adhkar</strong><p>121 narrations on supplications and remembrance, including morning/evening dhikr.</p><button class="action-btn hadith" onclick="closeModal();showOfflineHadithLibrary(\'268\', \'Supplications and Remembrance\')">Browse Dua & Adhkar topics</button></section>' +
                '<section style="padding:12px;border:1px solid var(--border-color);border-radius:9px;"><strong>Prayer, fasting & pilgrimage</strong><p>Hadith-based guidance topics for salah, fasting, Hajj and Umrah.</p><div style="display:flex;flex-wrap:wrap;gap:6px;"><button class="action-btn hadith" onclick="closeModal();showOfflineHadithLibrary(\'134\', \'Prayer topics\')">Prayer</button><button class="action-btn hadith" onclick="closeModal();showOfflineHadithLibrary(\'137\', \'Fasting topics\')">Fasting</button><button class="action-btn hadith" onclick="closeModal();showOfflineHadithLibrary(\'138\', \'Hajj and Umrah topics\')">Hajj & Umrah</button></div></section>' +
                '<section style="padding:12px;border:1px solid var(--border-color);border-radius:9px;"><strong>Reciter audio</strong><p>Download on demand and keep it on this device for future offline playback.</p><button class="action-btn audio" onclick="showAudioLibrary()">Manage audio downloads</button></section>' +
                '</div><p style="margin-top:14px;font-size:.82rem;color:var(--text-secondary);">Full canonical hadith collections, complete Seerah books, dedicated fiqh manuals, standalone dua/adhkar collections and full prayer guides are not yet bundled; related Hadith topics are available.</p>';
            showModal('QuranHub Offline Library', content);
        }

        // HadeethEnc's Arabic + English encyclopedia corpus is bundled in the APK.
        let offlineHadithLibraryPromise = null;
        let activeHadithCategoryId = '';
        let activeHadithSearch = '';

        async function loadOfflineHadithLibrary() {
            if (!offlineHadithLibraryPromise) {
                offlineHadithLibraryPromise = Promise.all([
                    fetch('./offline-content/hadeethenc/narrations.json').then(response => {
                        if (!response.ok) throw new Error('Bundled HadeethEnc narrations are unavailable');
                        return response.json();
                    }),
                    fetch('./offline-content/hadeethenc/categories.json').then(response => {
                        if (!response.ok) throw new Error('Bundled HadeethEnc categories are unavailable');
                        return response.json();
                    })
                ]).then(([narrations, categories]) => {
                    if (narrations.source !== 'hadeethenc.com' || narrations.count !== 2328 ||
                        !Array.isArray(narrations.narrations) || narrations.narrations.length !== 2328 ||
                        categories.source !== 'hadeethenc.com' || !Array.isArray(categories.tree) ||
                        categories.tree.length !== 452) throw new Error('Bundled HadeethEnc corpus failed its integrity checks');
                    const byId = {};
                    narrations.narrations.forEach(item => { byId[item.id] = item; });
                    const categoryById = {};
                    categories.tree.forEach(item => { categoryById[String(item.id)] = item; });
                    return { narrations: narrations.narrations, byId, categories: categories.tree, categoryById };
                }).catch(error => { offlineHadithLibraryPromise = null; throw error; });
            }
            return offlineHadithLibraryPromise;
        }

        function getHadithCategoryDescendants(categoryId, categories) {
            const result = new Set([String(categoryId)]);
            let changed = true;
            while (changed) {
                changed = false;
                categories.forEach(category => {
                    if (category.parent != null && result.has(String(category.parent)) && !result.has(String(category.id))) {
                        result.add(String(category.id));
                        changed = true;
                    }
                });
            }
            return result;
        }

        function showOfflineHadithLibrary(initialCategoryId, modalTitle) {
            activeHadithCategoryId = initialCategoryId ? String(initialCategoryId) : '';
            activeHadithSearch = '';
            showModal(modalTitle || 'Hadith Encyclopedia · 2,328 narrations', '<p>Opening the offline Hadith Encyclopedia…</p>');
            loadOfflineHadithLibrary().then(library => {
                const roots = library.categories.filter(category => category.parent == null);
                const selectedCategory = activeHadithCategoryId ? library.categoryById[activeHadithCategoryId] : null;
                const availableCategories = selectedCategory && !roots.some(category => String(category.id) === activeHadithCategoryId) ?
                    [selectedCategory].concat(roots) : roots;
                const options = ['<option value="">All topics</option>'].concat(availableCategories.map(category =>
                    '<option value="' + escapeHtml(category.id) + '"' + (String(category.id) === activeHadithCategoryId ? ' selected' : '') + '>' +
                    escapeHtml(category.labels.en) + ' · ' + escapeHtml(category.labels.ar) + '</option>'
                )).join('');
                const body = document.getElementById('modalBody');
                if (!body) return;
                body.innerHTML = '<p style="color:var(--text-secondary);margin-bottom:12px;">2,328 curated narrations with Arabic and English text, explanations, benefits, grading and references. Browse by topic or search the full offline corpus.</p>' +
                    '<input id="offlineHadithSearch" type="search" placeholder="Search titles, narrations and explanations…" style="width:100%;padding:11px;border-radius:8px;border:1px solid var(--border-color);background:var(--card-bg);color:var(--text-primary);margin-bottom:10px;" />' +
                    '<select id="offlineHadithCategory" style="width:100%;padding:10px;border-radius:8px;border:1px solid var(--border-color);background:var(--card-bg);color:var(--text-primary);margin-bottom:12px;">' + options + '</select>' +
                    '<div id="offlineHadithResults"></div><p style="margin-top:12px;font-size:.8rem;color:var(--text-secondary);">Source: HadeethEnc.com · <a href="https://hadeethenc.com" target="_blank" rel="noopener">HadeethEnc.com</a></p>';
                const search = document.getElementById('offlineHadithSearch');
                const category = document.getElementById('offlineHadithCategory');
                if (search) search.oninput = function () { activeHadithSearch = this.value; renderOfflineHadithResults(); };
                if (category) category.onchange = function () { activeHadithCategoryId = this.value; renderOfflineHadithResults(); };
                renderOfflineHadithResults();
            }).catch(error => {
                console.info('Bundled HadeethEnc content is not present in this web deployment.', error);
                const body = document.getElementById('modalBody');
                if (body) body.innerHTML = '<p>The offline Hadith Encyclopedia is included in the Android APK. This website build does not contain the bundled hadith files.</p>';
            });
        }

        async function renderOfflineHadithResults() {
            const target = document.getElementById('offlineHadithResults');
            if (!target) return;
            try {
                const library = await loadOfflineHadithLibrary();
                const query = String(activeHadithSearch || '').trim().toLocaleLowerCase();
                const categoryIds = activeHadithCategoryId ? getHadithCategoryDescendants(activeHadithCategoryId, library.categories) : null;
                const matches = [];
                for (const narration of library.narrations) {
                    if (categoryIds && !narration.categories.some(id => categoryIds.has(String(id)))) continue;
                    if (query) {
                        const searchable = [narration.english.title, narration.english.body, narration.english.explanation,
                            narration.arabic.title, narration.arabic.body, narration.arabic.explanation].join(' ').toLocaleLowerCase();
                        if (!searchable.includes(query)) continue;
                    }
                    matches.push(narration);
                    if (matches.length >= 40) break;
                }
                if (!matches.length) {
                    target.innerHTML = '<p class="saved-empty">No narrations match this search and topic.</p>';
                    return;
                }
                target.innerHTML = '<p style="font-size:.82rem;color:var(--text-secondary);margin-bottom:8px;">Showing up to 40 matches. Refine the search to narrow the list.</p>' +
                    matches.map(item => '<button type="button" onclick="openOfflineHadith(\'' + escapeHtml(item.id) + '\')" style="display:block;width:100%;text-align:left;padding:12px;margin:0 0 9px;border:1px solid var(--border-color);border-radius:9px;background:rgba(26,71,42,.22);color:var(--text-primary);">' +
                        '<strong>' + escapeHtml(item.english.title) + '</strong><div dir="rtl" style="margin-top:6px;text-align:right;font-family:var(--arabic-font);">' + escapeHtml(item.arabic.title) + '</div>' +
                        '<div style="font-size:.8rem;color:var(--text-secondary);margin-top:7px;">' + escapeHtml(item.english.grade) + ' · ' + escapeHtml(item.english.attribution) + ' · HadeethEnc.com</div></button>'
                    ).join('');
            } catch (error) { target.innerHTML = '<p>Unable to read the bundled Hadith Encyclopedia.</p>'; }
        }

        async function openOfflineHadith(id) {
            const body = document.getElementById('modalBody');
            if (!body) return;
            body.innerHTML = '<p>Opening narration…</p>';
            try {
                const library = await loadOfflineHadithLibrary();
                const item = library.byId[String(id)];
                if (!item) throw new Error('Hadith ID not found');
                const english = item.english, arabic = item.arabic;
                const categoryNames = item.categories.map(categoryId => {
                    const category = library.categoryById[String(categoryId)];
                    return category ? category.labels.en : '';
                }).filter(Boolean).join(' · ');
                const englishBenefits = (english.benefits || []).map(value => '<li style="margin-bottom:7px;">' + escapeHtml(value) + '</li>').join('');
                const arabicBenefits = (arabic.benefits || []).map(value => '<li style="margin-bottom:7px;">' + escapeHtml(value) + '</li>').join('');
                const optionalIntro = value => value ? '<p style="color:var(--text-secondary);margin:8px 0;">' + escapeHtml(value) + '</p>' : '';
                body.innerHTML = '<button type="button" class="reciter-test-btn" onclick="showOfflineHadithLibrary(activeHadithCategoryId, \'Hadith Encyclopedia · 2,328 narrations\')">← Back to results</button>' +
                    '<section style="margin-top:14px;padding:14px;border-radius:10px;background:rgba(26,71,42,.2);"><h3 style="color:var(--accent);">' + escapeHtml(english.title) + '</h3>' +
                    optionalIntro(english.intro) + '<p style="line-height:1.8;white-space:pre-wrap;margin:12px 0;">' + escapeHtml(english.body) + '</p>' +
                    '<p style="font-size:.85rem;color:var(--text-secondary);"><strong>Grade:</strong> ' + escapeHtml(english.grade) + ' · <strong>Attribution:</strong> ' + escapeHtml(english.attribution) + '</p>' +
                    '<h4 style="margin-top:16px;color:var(--accent);">Explanation</h4><p style="white-space:pre-wrap;line-height:1.8;">' + escapeHtml(english.explanation) + '</p>' +
                    (englishBenefits ? '<h4 style="margin-top:14px;color:var(--accent);">Benefits</h4><ul style="padding-left:22px;line-height:1.7;">' + englishBenefits + '</ul>' : '') + '</section>' +
                    '<section dir="rtl" style="margin-top:14px;padding:14px;border-radius:10px;background:rgba(26,71,42,.2);font-family:var(--arabic-font);"><h3 style="color:var(--accent);">' + escapeHtml(arabic.title) + '</h3>' +
                    optionalIntro(arabic.intro) + '<p style="line-height:2;white-space:pre-wrap;margin:12px 0;font-size:1.15rem;">' + escapeHtml(arabic.body) + '</p>' +
                    '<p style="font-size:.9rem;color:var(--text-secondary);"><strong>الدرجة:</strong> ' + escapeHtml(arabic.grade) + ' · <strong>العزو:</strong> ' + escapeHtml(arabic.attribution) + '</p>' +
                    '<h4 style="margin-top:16px;color:var(--accent);">الشرح</h4><p style="white-space:pre-wrap;line-height:2;">' + escapeHtml(arabic.explanation) + '</p>' +
                    (arabicBenefits ? '<h4 style="margin-top:14px;color:var(--accent);">الفوائد</h4><ul style="padding-right:22px;line-height:2;">' + arabicBenefits + '</ul>' : '') +
                    (arabic.reference ? '<h4 style="margin-top:14px;color:var(--accent);">التخريج والمراجع</h4><p style="white-space:pre-wrap;line-height:1.9;">' + escapeHtml(arabic.reference) + '</p>' : '') + '</section>' +
                    '<p style="margin-top:14px;font-size:.82rem;color:var(--text-secondary);">Topics: ' + escapeHtml(categoryNames) + '</p>' +
                    '<p style="margin-top:8px;font-size:.82rem;color:var(--text-secondary);">Source: HadeethEnc.com · <a href="https://hadeethenc.com" target="_blank" rel="noopener">HadeethEnc.com</a></p>';
            } catch (error) { body.innerHTML = '<p>Could not open this narration from the offline library.</p>'; }
        }

        async function viewTafsir(number, name) {
            if (number && surahs[number - 1]) { activeReaderSurahNumber = number; activeReaderSurahName = name || surahs[number - 1].name; }
            activeReaderSection = 'tafsir';
            const surah = surahs[number - 1];
            if (!surah) return;
            const content = '<div class="arabic-text" style="text-align:center;margin-bottom:20px;">' + surah.nameArabic + '</div>' +
                '<h3 style="color:var(--accent);margin-bottom:15px;">' + surah.name + '</h3>' +
                '<p style="color:var(--text-secondary);margin-bottom:12px;">Choose from the tafsir editions bundled with the app. These texts are available offline.</p>' +
                '<label for="offlineTafsirSelect">Tafsir edition</label><select id="offlineTafsirSelect" style="width:100%;padding:10px;margin:8px 0 14px;border-radius:8px;background:var(--card-bg);color:var(--text-primary);border:1px solid var(--border-color);"></select>' +
                '<div id="tafsirContent" style="margin-top:10px;padding:16px;background:rgba(26,71,42,0.3);border-radius:12px;"><p>Loading offline tafsir…</p></div>';
            showModal('Tafsir - Surah ' + name, content);
            try {
                const manifest = await loadOfflineEditionManifest();
                const editions = manifest.editions.filter(edition => edition.isTafsir);
                populateEditionSelect('offlineTafsirSelect', editions, getSavedTafsirId(), 'tafsir', number, name);
                await renderTafsirVerses(number, getSavedTafsirId());
            } catch (error) {
                console.info('Bundled tafsir unavailable; trying the online source for the website version.', error);
                const target = document.getElementById('tafsirContent');
                if (!target) return;
                target.innerHTML = '<p>Loading tafsir…</p>';
                try {
                    const response = await fetch(TAFSIR_API + '/' + number + '?tafsirs=en-tafsir-ibn-kathir');
                    if (!response.ok) throw new Error('Tafsir API error: ' + response.status);
                    const data = await response.json();
                    const verses = data && data.data && Array.isArray(data.data.verses) ? data.data.verses :
                        (data && Array.isArray(data.verses) ? data.verses : []);
                    let html = '<div style="max-height:420px;overflow-y:auto;">';
                    verses.forEach(verse => {
                        const item = verse.tafsirs && verse.tafsirs.length ? verse.tafsirs[0].text : '';
                        if (item) html += '<div style="margin-bottom:16px;padding:12px;border-bottom:1px solid var(--border-color);"><strong style="color:var(--accent);">' +
                            escapeHtml(verse.verse_key || '') + '</strong><p style="margin-top:8px;line-height:1.7;">' + renderPublisherText(item) + '</p></div>';
                    });
                    target.innerHTML = html === '<div style="max-height:420px;overflow-y:auto;"></div>' ? '<p>Tafsir is not available for this chapter.</p>' : html + '</div>';
                } catch (onlineError) {
                    target.innerHTML = '<p>Tafsir could not be loaded. Check your connection and retry.</p>';
                }
            }
        }

        async function fetchAllChapterVerses(number, query) {
            // Android reads the bundled files first. The website/PWA keeps its
            // online API fallback when it is not running from a packaged APK.
            try {
                if (query && query.includes('fields=text_uthmani')) return await loadOfflineChapterArabic(number);
                if (query && query.includes('translations=20')) return await loadOfflineChapterTranslation(number, getSavedTranslationId());
            } catch (offlineError) {
                console.info('Bundled Quran text unavailable in this web deployment; using the online source.', offlineError);
            }
            const allVerses = [];
            for (let page = 1; page <= 20; page++) {
                const response = await fetch(TRANSLATION_API + '/' + number + '?' + query + '&per_page=50&page=' + page);
                if (!response.ok) throw new Error('Quran content request failed: ' + response.status);
                const data = await response.json();
                const batch = Array.isArray(data.verses) ? data.verses : [];
                if (!batch.length) break;
                allVerses.push(...batch);
                if (batch.length < 50) break;
            }
            return allVerses;
        }

        async function showVersesModal(number, name, titlePrefix) {
            const surah = surahs[number - 1];
            if (!surah) return;
            const intro = '<div class="arabic-text" style="text-align:center;margin-bottom:20px;">' + surah.nameArabic + '</div>' +
                '<p style="color:var(--text-secondary);margin-bottom:14px;"><strong>Surah ' + name + '</strong> — ' + surah.meaning + ' (' + surah.type + ')</p>' +
                '<p style="color:var(--text-secondary);margin-bottom:10px;">Choose a translation already included in this installation.</p>' +
                '<label for="offlineTranslationSelect">Translation edition</label><select id="offlineTranslationSelect" style="width:100%;padding:10px;margin:8px 0 14px;border-radius:8px;background:var(--card-bg);color:var(--text-primary);border:1px solid var(--border-color);"></select>' +
                '<div id="verseContent" style="padding:15px;background:rgba(26,71,42,0.3);border-radius:8px;"><p>Loading offline translation…</p></div>';
            showModal(titlePrefix + ' - Surah ' + name, intro);
            try {
                const manifest = await loadOfflineEditionManifest();
                const editions = manifest.editions.filter(edition => !edition.isTafsir);
                populateEditionSelect('offlineTranslationSelect', editions, getSavedTranslationId(), 'translation', number, name);
                await renderTranslationVerses(number, name, getSavedTranslationId());
            } catch (error) {
                console.info('Bundled translations unavailable; using the online source for the website version.', error);
                const target = document.getElementById('verseContent');
                if (!target) return;
                target.innerHTML = '<p>Loading translation…</p>';
                try {
                    const verses = await fetchAllChapterVerses(number, 'translations=20');
                    if (!verses.length) throw new Error('No translated verses returned');
                    let html = '<div style="max-height:400px;overflow-y:auto;">';
                    verses.forEach(verse => {
                        const translation = verse.translations && verse.translations.length ? verse.translations[0].text : '';
                        const verseNumber = verse.verse_key ? verse.verse_key.split(':')[1] : verse.verse_number;
                        html += '<div style="margin-bottom:15px;padding:10px;background:rgba(26,71,42,0.3);border-radius:8px;"><strong style="color:var(--accent);">' +
                            escapeHtml(verse.verse_key || (number + ':' + verseNumber)) + ':</strong> ' + renderPublisherText(translation || 'Translation unavailable for this verse.') + '</div>';
                    });
                    target.innerHTML = html + '</div>';
                } catch (onlineError) {
                    target.innerHTML = '<p>Translation could not be loaded. Check your connection and retry.</p>';
                }
            }
        }

        function viewTranslation(number, name) {
            if (number && surahs[number - 1]) { activeReaderSurahNumber = number; activeReaderSurahName = name || surahs[number - 1].name; }
            activeReaderSection = 'translation';
            showVersesModal(number, name, 'Translation');
        }
        function viewMeaning(number, name) {
            if (number && surahs[number - 1]) { activeReaderSurahNumber = number; activeReaderSurahName = name || surahs[number - 1].name; }
            activeReaderSection = 'meaning';
            const surah = surahs[number - 1];
            if (!surah) return;
            showModal('Meaning - Surah ' + name,
                '<div class="arabic-text" style="text-align:center;margin-bottom:18px;">' + surah.nameArabic + '</div>' +
                '<h3 style="color:var(--accent);">' + surah.name + '</h3>' +
                '<p style="font-size:1.15rem;margin:12px 0;"><strong>Name meaning:</strong> ' + surah.meaning + '</p>' +
                '<p style="color:var(--text-secondary);">' + surah.type + ' Surah · ' + surah.verses + ' verses</p>' +
                '<p style="margin-top:16px;color:var(--text-secondary);">Open the Read or Translation buttons on this Surah card to view its full text inside QuranHub.</p>');
        }

        function getReadingProgress() {
            return safeLocalJSON('quranhub_reading_progress', { lastRead: null, surahs: {} });
        }

        function recordReadingProgress(surahNumber, verseNumber) {
            const progress = getReadingProgress();
            progress.lastRead = { surah: surahNumber, verse: verseNumber, updatedAt: Date.now() };
            progress.surahs = progress.surahs || {};
            const previous = Number(progress.surahs[surahNumber]) || 0;
            progress.surahs[surahNumber] = Math.max(previous, verseNumber);
            storageSet('quranhub_reading_progress', JSON.stringify(progress));
            renderReadingProgressCard();
        }

        function continueReading() {
            const progress = getReadingProgress();
            const last = progress.lastRead;
            if (!last || !surahs[last.surah - 1]) {
                viewVisualQuran(1);
                return;
            }
            viewVisualQuran(last.surah);
            const target = document.getElementById('visContent');
            const key = last.surah + ':' + last.verse;
            const scrollToSavedAyah = () => {
                const ayah = target && target.querySelector('[data-vkey="' + key + '"]');
                if (ayah) ayah.scrollIntoView({ behavior: 'auto', block: 'center' });
            };
            window.setTimeout(scrollToSavedAyah, 500);
        }

        function renderReadingProgressCard() {
            const card = document.getElementById('readingProgressCard');
            if (!card) return;
            const progress = getReadingProgress();
            const last = progress.lastRead;
            const completedSurahs = Object.keys(progress.surahs || {}).length;
            if (!last || !surahs[last.surah - 1]) {
                card.innerHTML = '<div><strong>Continue your Quran reading</strong><p>Start reading a Surah. QuranHub will remember your last reading position on this device.</p></div><button class="action-btn" onclick="continueReading()">Start reading</button>';
                return;
            }
            const surah = surahs[last.surah - 1];
            const verseCount = surah.verses || 1;
            const percent = Math.min(100, Math.round((Number(last.verse) / verseCount) * 100));
            card.innerHTML = '<div class="reading-progress-copy"><strong>Continue reading</strong><p>Surah ' + escapeHtml(surah.name) + ' · Ayah ' + Number(last.verse) + ' of ' + verseCount + '</p><div class="reading-progress-track"><span style="width:' + percent + '%"></span></div><small>' + percent + '% of this Surah · ' + completedSurahs + ' Surahs visited</small></div><button class="action-btn" onclick="continueReading()">Continue <i class="fas fa-arrow-right"></i></button>';
        }

        let quranhubHifzMode = false;

        function bindReadingScrollTracking() {
            const page = document.getElementById('visualQuranPage');
            if (!page || page.dataset.readingTrackingBound === 'true') return;
            page.dataset.readingTrackingBound = 'true';
            page.addEventListener('scroll', function () {
                if (page._quranReadScrollFrame) return;
                page._quranReadScrollFrame = window.requestAnimationFrame(function () {
                    page._quranReadScrollFrame = 0;
                    const pageTop = page.getBoundingClientRect().top;
                    const visibleAyahs = page.querySelectorAll('#visContent .vis-ayah[data-vkey]');
                    let current = null;
                    visibleAyahs.forEach(ayah => {
                        const rect = ayah.getBoundingClientRect();
                        if (rect.top <= pageTop + 180 && rect.bottom > pageTop + 80) current = ayah;
                    });
                    if (!current) return;
                    const parts = current.getAttribute('data-vkey').split(':').map(Number);
                    if (parts.length !== 2 || !parts.every(Number.isFinite)) return;
                    const progress = getReadingProgress();
                    if (!progress.lastRead || progress.lastRead.surah !== parts[0] || progress.lastRead.verse !== parts[1]) {
                        recordReadingProgress(parts[0], parts[1]);
                    }
                });
            }, { passive: true });
        }

        function viewVisualQuran(number) {
            activeReaderSurahNumber = number;
            activeReaderSurahName = surahs[number - 1] ? surahs[number - 1].name : '';
            activeReaderSection = 'surah';
            const surah = surahs[number - 1];
            if (!surah) return;
            quranhubHifzMode = false;
            const savedProgress = getReadingProgress();
            if (!savedProgress.lastRead || savedProgress.lastRead.surah !== number) recordReadingProgress(number, 1);
            saveSurahForever(number);
            const safeName = surah.name.replace(/'/g, "\\'");
            const bookmarks = safeLocalJSON('quranhub_bookmarks', []);
            const isBookmarked = bookmarks.includes(number);
            const intro = `
                <div class="arabic-text" style="text-align:center;margin-bottom:18px;font-size:2.4rem;">${surah.nameArabic}</div>
                <p style="color:var(--text-secondary);margin-bottom:14px;text-align:center;font-size:1.05rem;"><strong>Surah ${surah.name}</strong> — ${surah.meaning} · ${surah.type} · ${surah.verses} verses</p>
                <div class="vis-actions" style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-bottom:16px;">
                    <button class="action-btn hadith" onclick="viewHadith(${number}, '${safeName}')" title="Hadith"><i class="fas fa-book"></i>Hadith</button>
                    <button class="action-btn seerah" onclick="viewSeerah(${number}, '${safeName}')" title="Seerah"><i class="fas fa-star-and-crescent"></i>Seerah</button>
                    <button class="action-btn translation" onclick="viewTranslation(${number}, '${safeName}')" title="Translation"><i class="fas fa-language"></i>Translation</button>
                    <button class="action-btn meaning" onclick="viewMeaning(${number}, '${safeName}')" title="Meaning"><i class="fas fa-info-circle"></i>Meaning</button>
                    <button class="action-btn tafsir" onclick="viewTafsir(${number}, '${safeName}')" title="Tafsir"><i class="fas fa-book-open"></i>Tafsir</button>
                    <button class="action-btn download" onclick="showDownloadOptions(${number}, '${safeName}')" title="Download"><i class="fas fa-download"></i>Download</button>
                    <button class="action-btn audio" onclick="playAllVerses(${number}, '${safeName}')" title="Play All Verses"><i class="fas fa-play-circle"></i>Play All</button>
                    <button class="action-btn audio" onclick="playSurah(${number}, '${safeName}')" title="Play Audio"><i class="fas fa-play"></i>Play</button>
                    <button class="action-btn" id="hifzModeBtn" onclick="toggleHifzMode()" aria-pressed="false" title="Start verse-by-verse memorisation practice"><i class="fas fa-brain"></i>Hifz Practice</button>
                    <button class="action-btn" id="hifzCompleteBtn" onclick="markSurahMemorized(${number})" title="Mark this Surah as memorized"><i class="fas fa-check"></i>${safeLocalJSON('quranhub_hifz_completed', []).includes(number) ? 'Memorized' : 'Mark memorized'}</button>
                    <button class="action-btn" id="bookmark-mbsave${number}" onclick="toggleBookmark(${number}, 'mbsave')" title="Save"${isBookmarked ? ' style="background:rgba(212,168,83,0.2);color:var(--accent);"' : ''}>${isBookmarked ? '<i class="fas fa-bookmark"></i>' : '<i class="far fa-bookmark"></i>'} Save</button>
                    <button class="action-btn" onclick="shareSurah(${number}, '${safeName}')" title="Share"><i class="fas fa-share"></i>Share</button>
                    <button class="action-btn" onclick="showVerseBookmarks()" title="Saved Ayahs"><i class="far fa-bookmark"></i>Saved Ayahs</button>
                </div>`;
            const page = document.getElementById('visualQuranPage');
            document.getElementById('vqTitle').textContent = `Surah ${surah.name}`;
            document.getElementById('vqBody').innerHTML = intro + '<section id="hifzSessionPanel" class="hifz-session-panel" hidden aria-live="polite"></section><div id="visContent" style="margin-top:20px;text-align:right;font-family:var(--arabic-font);"></div>';
            page.classList.add('active');
            bindReadingScrollTracking();
            page.scrollTop = 0;
            const loader = document.getElementById('visContent');
            loader.innerHTML = '<p style="color:var(--text-secondary);text-align:center;">Loading verses…</p>';

            fetchAllChapterVerses(number, 'fields=text_uthmani')
                .then(verses => {
                    if (!verses.length) {
                        loader.innerHTML = '<p style="color:var(--text-secondary);text-align:center;"><em>No verses were returned. Check your connection and retry.</em></p>';
                        return;
                    }
                    let html = '';
                    const savedVerseBookmarkKeys = new Set(getVerseBookmarks().map(item => item.surah + ':' + item.ayah));
                    verses.forEach(v => {
                        const vn = v.verse_key ? v.verse_key.split(':')[1] : v.verse_number;
                        const txt = v.text_uthmani || '';
                        const ayahSaved = savedVerseBookmarkKeys.has(number + ':' + Number(vn));
                        html += `<span class="vis-ayah" data-vkey="${v.verse_key || (number + ':' + vn)}" onclick="handleHifzAyah(this, ${number}, ${vn})" title="Tap to play, or reveal during Hifz practice"><span class="ayah-num" style="font-size:0.6em;vertical-align:super;color:var(--accent);margin-left:2px;">${vn}</span><button type="button" class="ayah-bookmark ${ayahSaved ? 'is-saved' : ''}" aria-label="${ayahSaved ? 'Remove ayah bookmark' : 'Save this ayah'}" onclick="event.stopPropagation();toggleVerseBookmark(${number},${vn},this)"><i class="${ayahSaved ? 'fas' : 'far'} fa-bookmark"></i></button> <span class="ayah-text">${txt}</span></span> `;
                    });
                    loader.innerHTML = '<div style="max-width:1000px;margin:0 auto;text-align:right;line-height:2.4;font-size:2rem;font-weight:normal;font-family:var(--arabic-font);">' + html + '</div>' +
                        '<p style="margin:18px auto;max-width:1000px;text-align:left;font-size:.82rem;color:var(--text-secondary);">Arabic Quran text: Tanzil Project, Uthmani 1.1 · verbatim copy · <a href="https://tanzil.net" target="_blank" rel="noopener">Tanzil.net</a> · <a href="https://tanzil.net/docs/Text_License" target="_blank" rel="noopener">Text licence</a></p>';
                    if (pendingHifzSession && pendingHifzSession.surah === number) activatePendingHifzSession(number);
                    else if (quranhubHifzMode) toggleHifzMode();
                })
                .catch(err => {
                    console.log('Visual Quran fetch error:', err);
                    loader.innerHTML = '<p style="color:var(--text-secondary);text-align:center;"><em>Unable to load verses inside QuranHub. Check your connection and retry.</em></p>';
                });
        }

        function closeVisualQuran() {
            const page = document.getElementById('visualQuranPage');
            if (page) page.classList.remove('active');
            activeReaderSurahNumber = null;
            activeReaderSurahName = '';
            activeReaderSection = 'surah';
            updateSurahSectionNavigation();
        }

        document.addEventListener('DOMContentLoaded', renderReadingProgressCard);


/* QuranHub Hifz system: planning, memorisation, spaced revision and recitation. */
const QURANHUB_HIFZ_PROGRESS_KEY = 'quranhub_hifz_progress_v1';
const QURANHUB_HIFZ_SETTINGS_KEY = 'quranhub_hifz_settings_v1';
const QURANHUB_HIFZ_ACTIVITY_KEY = 'quranhub_hifz_activity_v1';
let hifzRange = null;
let pendingHifzSession = null;

function getHifzProgress() {
    const saved = safeLocalJSON(QURANHUB_HIFZ_PROGRESS_KEY, {});
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
}
function getHifzSettings() {
    const saved = safeLocalJSON(QURANHUB_HIFZ_SETTINGS_KEY, {});
    const target = Number(saved && saved.dailyTarget);
    return { dailyTarget: Number.isInteger(target) ? Math.max(1, Math.min(100, target)) : 5 };
}
function getHifzActivity() {
    const saved = safeLocalJSON(QURANHUB_HIFZ_ACTIVITY_KEY, []);
    return Array.isArray(saved) ? saved.filter(value => /^\d{4}-\d{2}-\d{2}$/.test(value)) : [];
}
function hifzDateKey(date) {
    const d = date || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function hifzTodayStart() {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
}
function getHifzDueItems() {
    const progress = getHifzProgress();
    const now = Date.now();
    return Object.keys(progress).map(key => {
        const parts = key.split(':').map(Number);
        const entry = progress[key] || {};
        return { key, surah: parts[0], ayah: parts[1], status: entry.status, dueAt: Number(entry.dueAt) || Number(entry.updatedAt) || now, lastReviewedAt: Number(entry.lastReviewedAt) || 0 };
    }).filter(item => item.surah >= 1 && item.surah <= 114 && item.ayah >= 1 && item.dueAt <= now)
      .sort((a, b) => a.dueAt - b.dueAt || a.surah - b.surah || a.ayah - b.ayah);
}
function getHifzSurahStats(surahNumber) {
    const progress = getHifzProgress();
    const surah = surahs[surahNumber - 1];
    let remembered = 0, review = 0, due = 0;
    Object.keys(progress).forEach(key => {
        if (!key.startsWith(surahNumber + ':')) return;
        const entry = progress[key] || {};
        if (entry.status === 'remembered') remembered++;
        if (entry.status === 'review') review++;
        if ((Number(entry.dueAt) || Number(entry.updatedAt) || Infinity) <= Date.now()) due++;
    });
    return { total: surah ? surah.verses : 0, remembered, review, due };
}
function getHifzOverallStats() {
    const progress = getHifzProgress();
    const todayStart = hifzTodayStart();
    let remembered = 0, review = 0, reviewedToday = 0;
    Object.keys(progress).forEach(key => {
        const entry = progress[key] || {};
        if (entry.status === 'remembered') remembered++;
        if (entry.status === 'review') review++;
        if (Number(entry.lastReviewedAt) >= todayStart) reviewedToday++;
    });
    const dates = new Set(getHifzActivity());
    const today = hifzDateKey();
    let cursor = new Date();
    if (!dates.has(today)) cursor.setDate(cursor.getDate() - 1);
    let streak = 0;
    while (dates.has(hifzDateKey(cursor)) && streak < 365) {
        streak++;
        cursor.setDate(cursor.getDate() - 1);
    }
    const settings = getHifzSettings();
    return { remembered, review, reviewedToday, due: getHifzDueItems().length, streak, dailyTarget: settings.dailyTarget };
}
function saveHifzGoal() {
    const input = document.getElementById('hifzDailyTarget');
    const target = Math.max(1, Math.min(100, Math.round(Number(input && input.value) || 5)));
    storageSet(QURANHUB_HIFZ_SETTINGS_KEY, JSON.stringify({ dailyTarget: target }));
    renderHifzDashboard();
    showToast('Daily memorisation target saved.');
}
function markHifzActivity() {
    const dates = new Set(getHifzActivity());
    dates.add(hifzDateKey());
    const keep = Array.from(dates).sort().slice(-180);
    storageSet(QURANHUB_HIFZ_ACTIVITY_KEY, JSON.stringify(keep));
}
function getHifzDueMarkup() {
    const due = getHifzDueItems().slice(0, 8);
    if (!due.length) return '<p class="hifz-muted">No verses are due for revision. Keep building your memorisation.</p>';
    return '<div class="hifz-due-list">' + due.map(item => {
        const surah = surahs[item.surah - 1];
        return '<div class="hifz-due-row"><span><strong>' + escapeHtml(surah ? surah.name : 'Surah ' + item.surah) + '</strong><small>Ayah ' + item.ayah + (item.status === 'review' ? ' · Needs reinforcement' : '') + '</small></span><button type="button" class="action-btn" onclick="startHifzVerseReview(' + item.surah + ',' + item.ayah + ')">Review</button></div>';
    }).join('') + '</div>';
}
function renderHifzDashboard() {
    const grid = document.getElementById('surahGrid');
    if (!grid) return;
    let dashboard = document.getElementById('hifzDashboard');
    if (!dashboard) {
        dashboard = document.createElement('section');
        dashboard.id = 'hifzDashboard';
        dashboard.className = 'hifz-dashboard';
        dashboard.setAttribute('aria-label', 'Hifz memorisation dashboard');
        grid.parentNode.insertBefore(dashboard, grid);
    }
    const stats = getHifzOverallStats();
    const settings = getHifzSettings();
    const targetPercent = Math.min(100, Math.round(stats.reviewedToday / settings.dailyTarget * 100));
    const surahOptions = surahs.map(item => '<option value="' + item.number + '">' + item.number + '. ' + escapeHtml(item.name) + '</option>').join('');
    dashboard.innerHTML =
        '<div class="hifz-dashboard-header"><div><span class="hifz-kicker">QURANHUB HIFZ</span><h2>Memorisation workspace</h2><p>Plan new ayahs, practise recall and keep revision on schedule.</p></div><button type="button" class="action-btn" onclick="renderHifzDashboard()"><i class="fas fa-sync-alt"></i> Refresh</button></div>' +
        '<div class="hifz-overview-grid">' +
          '<div class="hifz-stat"><strong>' + stats.remembered + '</strong><span>Ayahs memorised</span></div>' +
          '<div class="hifz-stat"><strong>' + stats.due + '</strong><span>Due for revision</span></div>' +
          '<div class="hifz-stat"><strong>' + stats.streak + '</strong><span>Day streak</span></div>' +
          '<div class="hifz-stat"><strong>' + stats.reviewedToday + '/' + settings.dailyTarget + '</strong><span>Today&#39;s target</span></div>' +
        '</div>' +
        '<div class="hifz-goal-progress"><div class="hifz-goal-copy"><strong>Daily revision target</strong><span>' + targetPercent + '%</span></div><div class="hifz-progress-track"><span style="width:' + targetPercent + '%"></span></div></div>' +
        '<div class="hifz-dashboard-columns">' +
          '<div class="hifz-dashboard-panel"><h3>Start memorising</h3><p class="hifz-muted">Choose a Surah and an ayah range for a focused session.</p>' +
            '<label class="hifz-field">Surah<select id="hifzPlanSurah">' + surahOptions + '</select></label>' +
            '<div class="hifz-field-row"><label class="hifz-field">From ayah<input id="hifzPlanFrom" type="number" min="1" value="1" inputmode="numeric"></label><label class="hifz-field">To ayah<input id="hifzPlanTo" type="number" min="1" value="5" inputmode="numeric"></label></div>' +
            '<div class="hifz-field-row hifz-goal-row"><label class="hifz-field">Ayahs per day<input id="hifzDailyTarget" type="number" min="1" max="100" value="' + settings.dailyTarget + '" inputmode="numeric"></label><button type="button" class="action-btn" onclick="saveHifzGoal()">Save target</button></div>' +
            '<button type="button" class="action-btn hifz-primary-action" onclick="startHifzFromDashboard()"><i class="fas fa-brain"></i> Start Hifz session</button>' +
          '</div>' +
          '<div class="hifz-dashboard-panel"><div class="hifz-panel-heading"><h3>Revision queue</h3><span>' + stats.due + ' due</span></div><p class="hifz-muted">Verses are scheduled using your recall ratings.</p>' + getHifzDueMarkup() + '</div>' +
        '</div>';
}
function startHifzFromDashboard() {
    const surahInput = document.getElementById('hifzPlanSurah');
    const startInput = document.getElementById('hifzPlanFrom');
    const endInput = document.getElementById('hifzPlanTo');
    const number = Number(surahInput && surahInput.value);
    const surah = surahs[number - 1];
    const start = Math.max(1, Math.floor(Number(startInput && startInput.value) || 1));
    const end = Math.max(start, Math.floor(Number(endInput && endInput.value) || start));
    if (!surah || end > surah.verses) { showToast('Choose a valid ayah range for this Surah.'); return; }
    pendingHifzSession = { surah: number, start, end };
    viewVisualQuran(number);
}
function startHifzVerseReview(surahNumber, verseNumber) {
    pendingHifzSession = { surah: surahNumber, start: verseNumber, end: verseNumber };
    viewVisualQuran(surahNumber);
}
function activatePendingHifzSession(surahNumber) {
    if (!pendingHifzSession || pendingHifzSession.surah !== surahNumber) return;
    hifzRange = { surah: surahNumber, start: pendingHifzSession.start, end: pendingHifzSession.end };
    pendingHifzSession = null;
    quranhubHifzMode = false;
    toggleHifzMode();
    const start = document.getElementById('hifzRangeStart');
    const end = document.getElementById('hifzRangeEnd');
    if (start) start.value = hifzRange.start;
    if (end) end.value = hifzRange.end;
    applyHifzRange();
}
function renderHifzSessionSummary(surahNumber) {
    const panel = document.getElementById('hifzSessionPanel');
    const surah = surahs[surahNumber - 1];
    if (!panel || !surah) return;
    if (!hifzRange || hifzRange.surah !== surahNumber) hifzRange = { surah: surahNumber, start: 1, end: Math.min(5, surah.verses) };
    const stats = getHifzSurahStats(surahNumber);
    const percent = stats.total ? Math.min(100, Math.round(stats.remembered / stats.total * 100)) : 0;
    panel.innerHTML =
        '<div class="hifz-session-heading"><div><strong>Hifz practice session</strong><small>Surah ' + escapeHtml(surah.name) + ' · ' + stats.total + ' ayahs</small></div><span>' + percent + '% memorised</span></div>' +
        '<div class="hifz-progress-track" role="progressbar" aria-label="Verses marked memorised" aria-valuemin="0" aria-valuemax="' + stats.total + '" aria-valuenow="' + stats.remembered + '"><span style="width:' + percent + '%"></span></div>' +
        '<div class="hifz-session-stats"><span><strong>' + stats.remembered + '</strong> memorised</span><span><strong>' + stats.review + '</strong> learning/review</span><span><strong>' + stats.due + '</strong> due now</span></div>' +
        '<div class="hifz-session-controls"><label class="hifz-field">From ayah<input id="hifzRangeStart" type="number" min="1" max="' + stats.total + '" value="' + hifzRange.start + '" inputmode="numeric"></label>' +
        '<label class="hifz-field">To ayah<input id="hifzRangeEnd" type="number" min="1" max="' + stats.total + '" value="' + hifzRange.end + '" inputmode="numeric"></label>' +
        '<label class="hifz-field">Repeat audio<select id="hifzRepeatCount"><option value="1">Once</option><option value="3" selected>3 times</option><option value="5">5 times</option><option value="10">10 times</option></select></label>' +
        '<button type="button" class="action-btn" onclick="applyHifzRange()">Apply range</button><button type="button" class="action-btn" onclick="playHifzSelectedRange()"><i class="fas fa-headphones"></i> Listen to range</button></div>' +
        '<p class="hifz-session-help">Try reciting from memory, tap an ayah to reveal it, then rate your recall. Ratings schedule the next revision.</p>' +
        '<button type="button" class="hifz-reset-btn" onclick="resetHifzSurah(' + surahNumber + ')">Reset this Surah Hifz progress</button>';
}
function applyHifzRange() {
    if (!activeReaderSurahNumber) return;
    const surah = surahs[activeReaderSurahNumber - 1];
    const start = Math.max(1, Math.floor(Number(document.getElementById('hifzRangeStart') && document.getElementById('hifzRangeStart').value) || 1));
    const end = Math.max(start, Math.floor(Number(document.getElementById('hifzRangeEnd') && document.getElementById('hifzRangeEnd').value) || start));
    if (!surah || end > surah.verses) { showToast('The selected range is outside this Surah.'); return; }
    hifzRange = { surah: activeReaderSurahNumber, start, end };
    const content = document.getElementById('visContent');
    if (content) content.querySelectorAll('.vis-ayah[data-vkey]').forEach(ayah => {
        const verse = Number((ayah.getAttribute('data-vkey') || '').split(':')[1]);
        ayah.classList.toggle('hifz-in-range', verse >= start && verse <= end);
    });
    showToast('Hifz range set to ayahs ' + start + '–' + end + '.');
}
function toggleHifzMode() {
    const content = document.getElementById('visContent');
    const button = document.getElementById('hifzModeBtn');
    const panel = document.getElementById('hifzSessionPanel');
    if (!content) return;
    quranhubHifzMode = !quranhubHifzMode;
    if (quranhubHifzMode) {
        if (!hifzRange || hifzRange.surah !== activeReaderSurahNumber) {
            const surah = surahs[activeReaderSurahNumber - 1];
            hifzRange = { surah: activeReaderSurahNumber, start: 1, end: Math.min(5, surah ? surah.verses : 5) };
        }
        const saved = getHifzProgress();
        content.querySelectorAll('.vis-ayah[data-vkey]').forEach(ayah => {
            const entry = saved[ayah.getAttribute('data-vkey')];
            if (entry && (entry.status === 'remembered' || entry.status === 'review')) ayah.dataset.hifzStatus = entry.status;
            else delete ayah.dataset.hifzStatus;
        });
    }
    content.querySelectorAll('.ayah-text').forEach(text => {
        text.classList.toggle('hifz-concealed', quranhubHifzMode);
        text.classList.remove('hifz-revealed');
    });
    content.querySelectorAll('.hifz-ayah-actions').forEach(actions => actions.remove());
    content.querySelectorAll('.vis-ayah').forEach(ayah => {
        ayah.classList.toggle('hifz-practice-ayah', quranhubHifzMode);
        const verse = Number((ayah.getAttribute('data-vkey') || '').split(':')[1]);
        ayah.classList.toggle('hifz-in-range', quranhubHifzMode && hifzRange && verse >= hifzRange.start && verse <= hifzRange.end);
    });
    if (panel) panel.hidden = !quranhubHifzMode;
    if (button) {
        button.setAttribute('aria-pressed', String(quranhubHifzMode));
        button.innerHTML = quranhubHifzMode ? '<i class="fas fa-eye"></i> Exit Hifz Practice' : '<i class="fas fa-brain"></i> Hifz Practice';
    }
    if (quranhubHifzMode) renderHifzSessionSummary(activeReaderSurahNumber);
    showToast(quranhubHifzMode ? 'Hifz practice started. Selected ayahs are concealed.' : 'Hifz practice ended.');
}
function handleHifzAyah(element, surahNumber, verseNumber) {
    recordReadingProgress(surahNumber, verseNumber);
    if (!quranhubHifzMode) { playVerse(surahNumber, verseNumber); return; }
    if (!hifzRange || hifzRange.surah !== surahNumber || verseNumber < hifzRange.start || verseNumber > hifzRange.end) {
        showToast('That ayah is outside the selected Hifz range.');
        return;
    }
    const text = element.querySelector('.ayah-text');
    if (!text) return;
    if (text.classList.contains('hifz-revealed')) {
        text.classList.remove('hifz-revealed');
        const existing = element.querySelector('.hifz-rating-actions');
        if (existing) existing.remove();
        return;
    }
    text.classList.add('hifz-revealed');
    if (element.querySelector('.hifz-rating-actions')) return;
    const actions = document.createElement('span');
    actions.className = 'hifz-rating-actions';
    actions.setAttribute('role', 'group');
    actions.setAttribute('aria-label', 'Rate memorisation recall');
    [['again','Again'],['hard','Hard'],['good','Good'],['easy','Easy']].forEach(option => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'hifz-rating-btn hifz-rating-' + option[0];
        button.textContent = option[1];
        button.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
            markHifzAyah(element, surahNumber, verseNumber, option[0]);
        });
        actions.appendChild(button);
    });
    element.appendChild(actions);
}
function markHifzAyah(element, surahNumber, verseNumber, rating) {
    if (!['again','hard','good','easy'].includes(rating)) return;
    const progress = getHifzProgress();
    const key = surahNumber + ':' + verseNumber;
    const previous = progress[key] || {};
    const oldInterval = Math.max(0, Number(previous.intervalDays) || 0);
    let intervalDays;
    if (rating === 'again') intervalDays = 10 / 1440;
    else if (rating === 'hard') intervalDays = Math.max(1, oldInterval * 1.2);
    else if (rating === 'good') intervalDays = oldInterval > 0 ? Math.max(2, oldInterval * 2) : 1;
    else intervalDays = oldInterval > 0 ? Math.max(4, oldInterval * 3) : 4;
    const now = Date.now();
    progress[key] = {
        status: (rating === 'again' || rating === 'hard') ? 'review' : 'remembered',
        rating,
        intervalDays,
        dueAt: now + intervalDays * 86400000,
        repetitions: (Number(previous.repetitions) || 0) + (rating === 'again' ? 0 : 1),
        lastReviewedAt: now,
        updatedAt: now
    };
    storageSet(QURANHUB_HIFZ_PROGRESS_KEY, JSON.stringify(progress));
    markHifzActivity();
    if (element) {
        const text = element.querySelector('.ayah-text');
        if (text) text.classList.remove('hifz-revealed');
        const actions = element.querySelector('.hifz-rating-actions');
        if (actions) actions.remove();
        element.dataset.hifzStatus = progress[key].status;
    }
    renderHifzSessionSummary(surahNumber);
    renderHifzDashboard();
    const dueText = rating === 'again' ? 'about 10 minutes' : Math.round(intervalDays) + ' day(s)';
    showToast('Recall saved. Next revision in ' + dueText + '.');
}
function playHifzSelectedRange() {
    if (!hifzRange || hifzRange.surah !== activeReaderSurahNumber) { showToast('Choose a valid Hifz range first.'); return; }
    const repeat = Number(document.getElementById('hifzRepeatCount') && document.getElementById('hifzRepeatCount').value) || 1;
    if (typeof playHifzRange !== 'function') { showToast('Hifz audio controls are not ready.'); return; }
    playHifzRange(hifzRange.surah, hifzRange.start, hifzRange.end, repeat);
}
function resetHifzSurah(surahNumber) {
    const progress = getHifzProgress();
    Object.keys(progress).forEach(key => { if (key.startsWith(surahNumber + ':')) delete progress[key]; });
    storageSet(QURANHUB_HIFZ_PROGRESS_KEY, JSON.stringify(progress));
    const completed = safeLocalJSON('quranhub_hifz_completed', []).filter(number => number !== surahNumber);
    storageSet('quranhub_hifz_completed', JSON.stringify(completed));
    const content = document.getElementById('visContent');
    if (content) content.querySelectorAll('.vis-ayah[data-hifz-status]').forEach(ayah => { delete ayah.dataset.hifzStatus; });
    renderHifzSessionSummary(surahNumber);
    renderHifzDashboard();
    showToast('Hifz progress for this Surah was reset.');
}
function markSurahMemorized(number) {
    const surah = surahs[number - 1];
    if (!surah) return;
    const progress = getHifzProgress();
    const now = Date.now();
    for (let verse = 1; verse <= surah.verses; verse++) {
        const key = number + ':' + verse;
        const old = progress[key] || {};
        progress[key] = { status: 'remembered', rating: 'easy', intervalDays: 30, dueAt: now + 30 * 86400000, repetitions: (Number(old.repetitions) || 0) + 1, lastReviewedAt: now, updatedAt: now };
    }
    storageSet(QURANHUB_HIFZ_PROGRESS_KEY, JSON.stringify(progress));
    const completed = safeLocalJSON('quranhub_hifz_completed', []);
    if (!completed.includes(number)) completed.push(number);
    storageSet('quranhub_hifz_completed', JSON.stringify(completed));
    markHifzActivity();
    const button = document.getElementById('hifzCompleteBtn');
    if (button) button.innerHTML = '<i class="fas fa-check-circle"></i> Memorized';
    renderHifzSessionSummary(number);
    renderHifzDashboard();
    showToast('All ayahs in this Surah were marked memorised. Keep revising them.');
}
document.addEventListener('DOMContentLoaded', renderHifzDashboard);

