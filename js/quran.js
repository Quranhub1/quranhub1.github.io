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
        }

        function showModal(title, content) { 
            document.getElementById('modalTitle').textContent = title; 
            document.getElementById('modalBody').innerHTML = content; 
            document.getElementById('modalOverlay').classList.add('active'); 
            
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
                            <h4>Download all reciters</h4>
                            <p>Save this Surah from every available reciter for offline playback</p>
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
            showModal('Download all reciters · ' + name,
                '<p id="surah-audio-batch-status">Preparing downloads for all available reciters…</p>' +
                '<div style="height:8px;background:var(--border-color);border-radius:8px;overflow:hidden;margin:12px 0;">' +
                '<div id="surah-audio-batch-progress" style="height:100%;width:0%;background:var(--accent);transition:width .2s;"></div></div>' +
                '<p id="surah-audio-batch-detail" style="font-size:.9em;color:var(--text-secondary);">Downloads run one at a time to reduce device load.</p>');
            downloadSurahInBackground(number, name);
        }

        function viewTafsir(number, name) {
            const surah = surahs[number - 1];
            if (!surah) return;
            const editions = [
                ['ar_qe_arabic_moyassar', 'Tafsir Al-Muyassar (Arabic)'],
                ['ar_qe_arabic_mokhtasar', 'Al-Mukhtasar (Arabic)'],
                ['ar_qe_arabic_yaseer', 'Al-Yaseer (Arabic)'],
                ['ar_qe_arabic_nafahat', 'An-Nafahat (Arabic)'],
                ['en_qe_english_saheeh', 'English translation (Noor / Saheeh)']
            ];
            const options = editions.map(item => '<option value="' + item[0] + '">' + item[1] + '</option>').join('');
            const content = '<div class="arabic-text" style="text-align:center;margin-bottom:20px;">' + surah.nameArabic + '</div>' +
                '<h3 style="color:var(--accent);margin-bottom:12px;">' + surah.name + '</h3>' +
                '<label for="offlineTafsirEdition">Offline Tafsir edition</label><select id="offlineTafsirEdition" style="display:block;width:100%;padding:10px;margin:8px 0 16px;background:var(--card-bg);color:var(--text-primary);border:1px solid var(--border-color);border-radius:8px;" onchange="renderOfflineTafsir(' + number + ')">' + options + '</select>' +
                '<div id="tafsirContent" style="margin-top:10px;padding:16px;background:rgba(26,71,42,0.3);border-radius:12px;"><p>Loading bundled Tafsir…</p></div>';
            showModal('Tafsir - Surah ' + name, content);
            renderOfflineTafsir(number);
        }

        async function renderOfflineTafsir(number) {
            const target = document.getElementById('tafsirContent');
            const select = document.getElementById('offlineTafsirEdition');
            if (!target || !select) return;
            target.innerHTML = '<p>Loading offline edition…</p>';
            try {
                const id = select.value;
                const edition = await loadOfflineEdition(id);
                const chapter = edition.verses && edition.verses[String(number)];
                if (!chapter) throw new Error('This chapter is missing from the edition');
                const items = Object.keys(chapter).sort((a,b) => Number(a)-Number(b));
                target.innerHTML = '<div style="max-height:55vh;overflow:auto;">' + items.map(verse => {
                    const entry = chapter[verse] || {};
                    const text = entry.text || '';
                    const footnotes = entry.footnotes || '';
                    return '<article style="padding:12px 0;border-bottom:1px solid var(--border-color);">' +
                        '<strong style="color:var(--accent);">' + number + ':' + verse + '</strong>' +
                        '<p style="margin-top:7px;line-height:1.85;white-space:pre-wrap;">' + offlineEscape(text) + '</p>' +
                        (footnotes ? '<p style="margin-top:6px;color:var(--text-secondary);font-size:.9rem;white-space:pre-wrap;">' + offlineEscape(footnotes) + '</p>' : '') +
                        '</article>';
                }).join('') + '</div><p style="margin-top:12px;font-size:.78rem;color:var(--text-secondary);">Source: QuranEnc.com · ' + offlineEscape(edition.edition && edition.edition.version || id) + '</p>';
            } catch (error) {
                console.error('Offline Tafsir load failed:', error);
                if (!window.QuranHubNative) {
                    try {
                        const response = await fetch(TAFSIR_API + '/' + number + '?tafsirs=en-tafsir-ibn-kathir');
                        if (!response.ok) throw new Error('Online Tafsir request failed');
                        const data = await response.json();
                        const verses = data && data.data && Array.isArray(data.data.verses) ? data.data.verses : (data.verses || []);
                        target.innerHTML = '<div style="max-height:55vh;overflow:auto;">' + verses.map(v => {
                            const text = v.tafsirs && v.tafsirs.length ? v.tafsirs[0].text : '';
                            return text ? '<article style="padding:12px 0;border-bottom:1px solid var(--border-color);"><strong>' + offlineEscape(v.verse_key || '') + '</strong><p style="margin-top:7px;line-height:1.7;">' + offlineEscape(text) + '</p></article>' : '';
                        }).join('') + '</div><p style="font-size:.78rem;color:var(--text-secondary);">Online fallback · Tafsir Ibn Kathir</p>';
                        return;
                    } catch (onlineError) { console.warn('Online Tafsir fallback failed:', onlineError); }
                }
                target.innerHTML = '<p>Bundled Tafsir could not be opened: ' + offlineEscape(error.message) + '</p>';
            }
        }

        async function fetchAllChapterVerses(number, query) {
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

        function showVersesModal(number, name, titlePrefix) {
            const surah = surahs[number - 1];
            if (!surah) return;
            const intro = '<div class="arabic-text" style="text-align:center;margin-bottom:20px;">' + surah.nameArabic + '</div>' +
                '<p style="color:var(--text-secondary);margin-bottom:14px;"><strong>Surah ' + name + '</strong> — ' + surah.meaning + '</p>' +
                '<div id="verseContent" style="padding:12px;background:rgba(26,71,42,0.3);border-radius:8px;"><p>Loading bundled Quran and translation…</p></div>';
            showModal(titlePrefix + ' - Surah ' + name, intro);
            Promise.all([loadOfflineQuran(), loadOfflineEdition('en_qe_english_saheeh')]).then(([quran, translation]) => {
                const target = document.getElementById('verseContent');
                if (!target) return;
                const ayahs = getOfflineAyahs(quran, number);
                const translated = translation.verses && translation.verses[String(number)] || {};
                target.innerHTML = '<div style="max-height:55vh;overflow:auto;">' + ayahs.map(ayah => {
                    const vn = ayah.number;
                    const text = translated[String(vn)] && translated[String(vn)].text || '';
                    return '<article style="padding:12px 0;border-bottom:1px solid var(--border-color);">' +
                        '<strong style="color:var(--accent);">' + number + ':' + vn + '</strong>' +
                        '<p class="arabic-text" dir="rtl" style="font-size:1.45rem;line-height:2;margin:8px 0;">' + offlineEscape(ayah.text) + '</p>' +
                        '<p style="line-height:1.7;">' + offlineEscape(text) + '</p>' +
                        '<button class="verse-play-btn" onclick="playVerse(' + number + ', ' + vn + ')" title="Play verse"><i class="fas fa-play"></i></button>' +
                        '</article>';
                }).join('') + '</div><p style="font-size:.78rem;color:var(--text-secondary);margin-top:10px;">Arabic text: Tanzil · Translation: QuranEnc / Noor International</p>';
            }).catch(async error => {
                const target = document.getElementById('verseContent');
                if (!target) return;
                if (!window.QuranHubNative) {
                    try {
                        const verses = await fetchAllChapterVerses(number, 'translations=20');
                        target.innerHTML = '<div style="max-height:55vh;overflow:auto;">' + verses.map(v => {
                            const vn = v.verse_key ? v.verse_key.split(':')[1] : v.verse_number;
                            const translationText = v.translations && v.translations.length ? v.translations[0].text : '';
                            return '<article style="padding:12px 0;border-bottom:1px solid var(--border-color);"><strong>' + offlineEscape(v.verse_key || '') + '</strong><p style="line-height:1.7;margin-top:6px;">' + offlineEscape(translationText) + '</p><button class="verse-play-btn" onclick="playVerse(' + number + ', ' + vn + ')"><i class="fas fa-play"></i></button></article>';
                        }).join('') + '</div>';
                        return;
                    } catch (onlineError) { console.warn('Online translation fallback failed:', onlineError); }
                }
                target.innerHTML = '<p>Offline Quran text could not be loaded: ' + offlineEscape(error.message) + '</p>';
            });
        }

        function viewTranslation(number, name) { showVersesModal(number, name, 'Translation'); }
        function viewMeaning(number, name) {
            const surah = surahs[number - 1];
            if (!surah) return;
            showModal('Meaning - Surah ' + name,
                '<div class="arabic-text" style="text-align:center;margin-bottom:18px;">' + surah.nameArabic + '</div>' +
                '<h3 style="color:var(--accent);">' + surah.name + '</h3>' +
                '<p style="font-size:1.15rem;margin:12px 0;"><strong>Name meaning:</strong> ' + surah.meaning + '</p>' +
                '<p style="color:var(--text-secondary);">' + surah.type + ' Surah · ' + surah.verses + ' verses</p>' +
                '<p style="margin-top:16px;color:var(--text-secondary);">Open the Read or Translation buttons on this Surah card to view its full text inside QuranHub.</p>');
        }

        function viewVisualQuran(number) {
            const surah = surahs[number - 1];
            if (!surah) return;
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
                    <button class="action-btn" id="bookmark-mbsave${number}" onclick="toggleBookmark(${number}, 'mbsave')" title="Save"${isBookmarked ? ' style="background:rgba(212,168,83,0.2);color:var(--accent);"' : ''}>${isBookmarked ? '<i class="fas fa-bookmark"></i>' : '<i class="far fa-bookmark"></i>'} Save</button>
                    <button class="action-btn" onclick="shareSurah(${number}, '${safeName}')" title="Share"><i class="fas fa-share"></i>Share</button>
                </div>`;
            const page = document.getElementById('visualQuranPage');
            document.getElementById('vqTitle').textContent = `Surah ${surah.name}`;
            document.getElementById('vqBody').innerHTML = intro + '<div id="visContent" style="margin-top:20px;text-align:right;font-family:var(--arabic-font);"></div>';
            page.classList.add('active');
            page.scrollTop = 0;
            const loader = document.getElementById('visContent');
            loader.innerHTML = '<p style="color:var(--text-secondary);text-align:center;">Loading verses…</p>';

            loadOfflineQuran().then(quran => {
                const ayahs = getOfflineAyahs(quran, number);
                let html = '';
                ayahs.forEach(ayah => {
                    const vn = ayah.number;
                    const txt = (ayah.text || '').trim();
                    html += `<span class="vis-ayah" data-vkey="${number}:${vn}" onclick="playVerse(${number}, ${vn})" title="Tap to play this verse"><span class="ayah-num" style="font-size:0.6em;vertical-align:super;color:var(--accent);margin-left:2px;">${vn}</span> ${offlineEscape(txt)}</span> `;
                });
                loader.innerHTML = '<div style="max-width:1000px;margin:0 auto;text-align:right;line-height:2.4;font-size:2rem;font-weight:normal;font-family:var(--arabic-font);">' + html + '</div>';
            }).catch(async error => {
                if (!window.QuranHubNative) {
                    try {
                        const verses = await fetchAllChapterVerses(number, 'fields=text_uthmani');
                        loader.innerHTML = '<div style="max-width:1000px;margin:0 auto;text-align:right;line-height:2.4;font-size:2rem;font-family:var(--arabic-font);">' + verses.map(v => {
                            const vn = v.verse_key ? v.verse_key.split(':')[1] : v.verse_number;
                            return '<span class="vis-ayah" onclick="playVerse(' + number + ', ' + vn + ')"><span class="ayah-num" style="font-size:.6em;vertical-align:super;color:var(--accent);">' + vn + '</span> ' + offlineEscape(v.text_uthmani || '') + '</span> ';
                        }).join('') + '</div>';
                        return;
                    } catch (onlineError) { console.warn('Online Quran fallback failed:', onlineError); }
                }
                loader.innerHTML = '<p style="color:var(--text-secondary);text-align:center;"><em>Bundled Quran text unavailable: ' + offlineEscape(error.message) + '</em></p>';
            });
        }

        function closeVisualQuran() {
            const page = document.getElementById('visualQuranPage');
            if (page) page.classList.remove('active');
        }

        function generateHadithExplanation(hadith, text, narrator, surahName) {