        function generateHadithExplanation(hadith, text, narrator, surahName) {
            const explanations = [];
            const lowerText = text.toLowerCase();
            
            if (lowerText.includes('prayer') || lowerText.includes('salah') || lowerText.includes('pray')) {
                explanations.push('This hadith emphasizes the importance of establishing regular prayer (Salah), which is one of the five pillars of Islam. Prayer is the direct connection between a believer and Allah, and it serves as a means of seeking guidance, forgiveness, and spiritual nourishment throughout the day.');
            }
            if (lowerText.includes('charity') || lowerText.includes('sadaqah') || lowerText.includes('give')) {
                explanations.push('Charity (Sadaqah) is a fundamental principle in Islam that purifies wealth and helps those in need. This hadith reminds us of the social responsibility Muslims have toward the less fortunate and the spiritual reward that comes from giving willingly for the sake of Allah.');
            }
            if (lowerText.includes('patience') || lowerText.includes('sabr')) {
                explanations.push('Patience (Sabr) is a highly valued virtue in Islam. This hadith teaches that believers should remain steadfast during times of hardship, trusting in Allah\'s wisdom and promise that ease follows difficulty. Patience is not passive endurance but active perseverance with a positive mindset.');
            }
            if (lowerText.includes('knowledge') || lowerText.includes('learn') || lowerText.includes('seek')) {
                explanations.push('The pursuit of knowledge is highly encouraged in Islam. This hadith highlights the importance of seeking knowledge throughout one\'s life, as it brings believers closer to understanding Allah\'s creation and commandments. Knowledge should be sought with humility and applied with wisdom.');
            }
            if (lowerText.includes('good') || lowerText.includes('righteous') || lowerText.includes('deed')) {
                explanations.push('Good deeds and righteous actions are the essence of a believer\'s life. This hadith reminds us that every good action, no matter how small, is counted and rewarded by Allah when done with sincere intention. It encourages Muslims to consistently engage in acts of worship and kindness.');
            }
            if (lowerText.includes('mercy') || lowerText.includes('compassion') || lowerText.includes('kindness')) {
                explanations.push('Mercy and compassion are central to the Islamic faith. This hadith reflects Allah\'s mercy toward His creation and the importance of showing kindness to others. The Prophet Muhammad (PBUH) was known as the "Merciful" and taught that mercy is reciprocated by Allah\'s mercy.');
            }
            if (lowerText.includes('forgive') || lowerText.includes('forgiveness')) {
                explanations.push('Forgiveness is a noble quality that brings peace to the heart. This hadith encourages believers to forgive others as they seek Allah\'s forgiveness. It teaches that holding grudges harms the soul, while forgiveness liberates both the giver and receiver.');
            }
            if (lowerText.includes('intention') || lowerText.includes('niyyah') || lowerText.includes('heart')) {
                explanations.push('Intentions (Niyyah) are the foundation of all actions in Islam. This hadith emphasizes that the value of any deed depends on the purity of intention behind it. Actions done solely for Allah\'s pleasure are rewarded, while those done for show or worldly gain are not.');
            }
            if (lowerText.includes('parents') || lowerText.includes('mother') || lowerText.includes('father')) {
                explanations.push('Respecting and serving our parents is one of the most beloved deeds to Allah. This teaches us to be patient with them, honor them, and recognize their immense sacrifice for us.');
            }
            if (lowerText.includes('smile') || lowerText.includes('greet') || lowerText.includes('peace') || lowerText.includes('salam')) {
                explanations.push('Simple acts of kindness like smiling and greeting others with peace are highly valued in Islam. This reminds us to spread positivity, build bridges of friendship, and create harmony in our communities.');
            }
            if (lowerText.includes('truth') || lowerText.includes('honest') || lowerText.includes('lie')) {
                explanations.push('Honesty and truthfulness are core Islamic values. This reminds us to always speak the truth, keep our promises, and maintain integrity in all our dealings, even when it is difficult.');
            }
            if (lowerText.includes('gratitude') || lowerText.includes('thankful') || lowerText.includes('shukr')) {
                explanations.push('Gratitude is the key to a contented life. This teaches us to appreciate Allah\'s blessings, thank Him regularly, and express gratitude to people who help us.');
            }
            if (lowerText.includes('prostration') || lowerText.includes('quran') || lowerText.includes('read') || lowerText.includes('recite')) {
                explanations.push('The Quran is Allah\'s guidance for humanity. This reminds us to read, reflect upon, and implement the Quran in our daily lives, as it contains wisdom, healing, and guidance for all aspects of life.');
            }
            if (lowerText.includes('hell') || lowerText.includes('fire') || lowerText.includes('punishment')) {
                explanations.push('This hadith serves as a reminder of the Hereafter and accountability. It motivates us to avoid sin, seek Allah\'s forgiveness, and prepare for the eternal life through righteous actions.');
            }
            if (lowerText.includes('paradise') || lowerText.includes('heaven') || lowerText.includes('jannah')) {
                explanations.push('The promise of Paradise inspires us to do good deeds. This teaches us to strive for Allah\'s pleasure, perform righteous actions, and maintain hope in Allah\'s infinite mercy.');
            }
            if (lowerText.includes('allah') && lowerText.includes('love')) {
                explanations.push('Allah loves those who do good. This reminds us to do righteous deeds sincerely, knowing that Allah\'s love and mercy are greater than any worldly pleasure.');
            }

            if (explanations.length === 0) {
                explanations.push(`This hadith provides guidance related to Surah ${surahName} and offers timeless wisdom for believers. It highlights an important aspect of Islamic teachings that, when understood and applied, can bring a Muslim closer to Allah and help them live a righteous life according to the Quran and Sunnah.`);
                explanations.push('The context of this hadith reminds us of the Prophet Muhammad\'s (PBUH) exemplary character and his dedication to conveying Allah\'s message with wisdom and compassion. Understanding such hadiths strengthens our faith and helps us navigate life\'s challenges with Islamic principles.');
            }
            
            return explanations.join(' ');
        }

        let offlineHadithPromise = null;
        async function loadOfflineHadith() {
            if (!offlineHadithPromise) {
                offlineHadithPromise = Promise.all([
                    fetch('/offline/hadeethenc-narrations.json').then(r => { if (!r.ok) throw new Error('Bundled Hadith library is missing'); return r.json(); }),
                    fetch('/offline/hadeethenc-categories.json').then(r => { if (!r.ok) throw new Error('Bundled Hadith categories are missing'); return r.json(); })
                ]).then(([hadithData, categoryData]) => {
                    if (!Array.isArray(hadithData.narrations) || hadithData.narrations.length !== 2328) throw new Error('Hadith library failed its completeness check');
                    return { narrations: hadithData.narrations, categories: categoryData.tree || [] };
                }).catch(error => { offlineHadithPromise = null; throw error; });
            }
            return offlineHadithPromise;
        }
        let hadithPageState = { category: 'all', query: '', page: 0 };
        function hadithDescendantIds(categories, rootId) {
            const ids = new Set([String(rootId)]);
            let changed = true;
            while (changed) {
                changed = false;
                categories.forEach(item => {
                    if (item.parent != null && ids.has(String(item.parent)) && !ids.has(String(item.id))) {
                        ids.add(String(item.id)); changed = true;
                    }
                });
            }
            return ids;
        }
        async function renderOfflineHadithPage() {
            const target = document.getElementById('hadithContent');
            if (!target) return;
            target.innerHTML = '<p>Loading offline Hadith…</p>';
            try {
                const data = await loadOfflineHadith();
                const allowed = hadithPageState.category === 'all' ? null : hadithDescendantIds(data.categories, hadithPageState.category);
                const query = hadithPageState.query.trim().toLocaleLowerCase();
                const matches = data.narrations.filter(item => {
                    if (allowed && !(item.categories || []).some(id => allowed.has(String(id)))) return false;
                    if (!query) return true;
                    const en = item.english || {}, ar = item.arabic || {};
                    return [en.title,en.body,en.explanation,ar.title,ar.body,ar.explanation].some(value => String(value || '').toLocaleLowerCase().includes(query));
                });
                const pageSize = 20;
                const pages = Math.max(1, Math.ceil(matches.length / pageSize));
                hadithPageState.page = Math.min(hadithPageState.page, pages - 1);
                const pageItems = matches.slice(hadithPageState.page * pageSize, (hadithPageState.page + 1) * pageSize);
                let html = '<p style="color:var(--text-secondary);margin-bottom:12px;">' + matches.length.toLocaleString() + ' narrations · page ' + (hadithPageState.page + 1) + ' of ' + pages + '</p>';
                html += pageItems.map(item => {
                    const en = item.english || {}, ar = item.arabic || {};
                    return '<article style="padding:16px 0;border-bottom:1px solid var(--border-color);">' +
                        '<h4 style="color:var(--accent);margin-bottom:8px;">' + offlineEscape(en.title || 'Hadith ' + item.id) + '</h4>' +
                        '<p class="arabic-text" dir="rtl" style="font-size:1.2rem;line-height:2;margin:10px 0;white-space:pre-wrap;">' + offlineEscape(ar.body || '') + '</p>' +
                        '<p style="line-height:1.8;white-space:pre-wrap;">' + offlineEscape(en.body || '') + '</p>' +
                        (en.explanation ? '<details style="margin-top:10px;"><summary style="cursor:pointer;color:var(--accent);">Explanation</summary><p style="line-height:1.7;margin-top:8px;white-space:pre-wrap;">' + offlineEscape(en.explanation) + '</p></details>' : '') +
                        (Array.isArray(en.benefits) && en.benefits.length ? '<details style="margin-top:8px;"><summary style="cursor:pointer;color:var(--accent);">Benefits</summary><ul style="padding-left:20px;margin-top:8px;">' + en.benefits.map(x => '<li style="margin:6px 0;">' + offlineEscape(x) + '</li>').join('') + '</ul></details>' : '') +
                        '<p style="margin-top:10px;color:var(--text-secondary);font-size:.82rem;">' + offlineEscape(en.attribution || ar.attribution || '') + ' · ' + offlineEscape(en.grade || ar.grade || '') + '</p>' +
                        '<p style="margin-top:6px;color:var(--text-secondary);font-size:.75rem;">Source: HadeethEnc.com · Reference: ' + offlineEscape(ar.reference || ('HadeethEnc #' + item.id)) + '</p>' +
                        '</article>';
                }).join('');
                if (!pageItems.length) html += '<p>No matching narrations. Try another search or category.</p>';
                html += '<div style="display:flex;justify-content:space-between;gap:10px;margin-top:14px;"><button class="action-btn" onclick="changeHadithPage(-1)" ' + (hadithPageState.page === 0 ? 'disabled' : '') + '>Previous</button><button class="action-btn" onclick="changeHadithPage(1)" ' + (hadithPageState.page >= pages - 1 ? 'disabled' : '') + '>Next</button></div>';
                target.innerHTML = html;
            } catch (error) {
                target.innerHTML = '<p>Offline Hadith library unavailable: ' + offlineEscape(error.message) + '</p>';
            }
        }
        function changeHadithPage(delta) {
            hadithPageState.page = Math.max(0, hadithPageState.page + delta);
            renderOfflineHadithPage();
        }
        function filterOfflineHadith() {
            const category = document.getElementById('hadithCategory');
            const query = document.getElementById('hadithSearch');
            hadithPageState.category = category ? category.value : 'all';
            hadithPageState.query = query ? query.value : '';
            hadithPageState.page = 0;
            renderOfflineHadithPage();
        }
        async function viewHadithTopic(categoryId, title) {
            showModal(title + ' · Offline', '<p style="color:var(--text-secondary);margin-bottom:12px;">HadeethEnc topic collection. Source credit is shown with every narration.</p><div id="hadithContent"><p>Loading…</p></div>');
            try {
                const data = await loadOfflineHadith();
                hadithPageState = { category: String(categoryId), query: '', page: 0 };
                await renderOfflineHadithPage();
            } catch (error) {
                const target = document.getElementById('hadithContent');
                if (target) target.innerHTML = '<p>' + offlineEscape(error.message) + '</p>';
            }
        }
        async function viewHadith(number, name) {
            const surah = surahs[number - 1];
            const categoriesPromise = loadOfflineHadith();
            showModal('Hadith Library · Offline', '<p style="color:var(--text-secondary);margin-bottom:12px;">Browse the bundled HadeethEnc encyclopedia. This is a curated reference collection, not the complete text of every Hadith book.</p>' +
                '<input id="hadithSearch" type="search" placeholder="Search Arabic or English Hadith…" oninput="filterOfflineHadith()" style="width:100%;padding:11px;margin-bottom:10px;border-radius:8px;border:1px solid var(--border-color);background:var(--card-bg);color:var(--text-primary);">' +
                '<select id="hadithCategory" onchange="filterOfflineHadith()" style="width:100%;padding:10px;margin-bottom:14px;border-radius:8px;border:1px solid var(--border-color);background:var(--card-bg);color:var(--text-primary);"><option value="all">All topics</option></select>' +
                '<div id="hadithContent"><p>Opening the offline Hadith library…</p></div>');
            try {
                const data = await categoriesPromise;
                const roots = data.categories.filter(item => item.parent == null);
                const select = document.getElementById('hadithCategory');
                if (select) select.innerHTML = '<option value="all">All topics</option>' + roots.map(item => '<option value="' + offlineEscape(item.id) + '">' + offlineEscape(item.labels && item.labels.en || item.id) + '</option>').join('');
                hadithPageState = { category: 'all', query: '', page: 0 };
                await renderOfflineHadithPage();
            } catch (error) {
                const target = document.getElementById('hadithContent');
                if (target) target.innerHTML = '<p>' + offlineEscape(error.message) + '</p>';
            }
        }

        function viewSeerah(number, name) {
            const surah = surahs[number - 1];
            if (!surah) return;
            const sections = [
                ['Early life in Makkah', 'Prophet Muhammad ﷺ was born in Makkah and became known among his people for honesty and trustworthiness.'],
                ['The first revelation', 'The first revelation came in the Cave of Hira through Angel Jibril, beginning the Prophetic mission.'],
                ['The Makkan message', 'The early message called people to worship Allah alone, uphold justice, care for the vulnerable and prepare for accountability.'],
                ['The Hijrah', 'The migration to Madinah marked a new stage in the Muslim community and the establishment of a society built around faith and mutual responsibility.'],
                ['The Madinan community', 'In Madinah, the Prophet ﷺ taught, led the community, resolved disputes and conveyed the message through changing circumstances.'],
                ['The final years', 'The Prophet ﷺ completed his mission, delivered his final public guidance and passed away in Madinah.']
            ];
            let content = '<p style="color:var(--text-secondary);margin-bottom:16px;">An in-app overview of the life of Prophet Muhammad ﷺ. This is a short introduction, not a detailed scholarly biography.</p>';
            sections.forEach((item, index) => {
                content += '<section style="margin:0 0 16px;padding:14px;border-left:3px solid var(--accent);background:rgba(26,71,42,0.22);border-radius:8px;"><h4 style="color:var(--accent);margin-bottom:6px;">' + (index + 1) + '. ' + item[0] + '</h4><p style="line-height:1.7;">' + item[1] + '</p></section>';
            });
            content += '<button class="action-btn" onclick="viewHadithTopic(\'7\', \'Seerah and History\')">Browse 229 Seerah & History narrations</button><p style="margin-top:10px;font-size:.78rem;color:var(--text-secondary);">The overview above is introductory. The linked HadeethEnc collection is a separate sourced Hadith reference, not a full chronological Seerah biography.</p>';
            showModal('Prophetic Seerah · In-app overview', content);
        }

        function showFullQuranOptions() {
            const content = `
                <div style="text-align:center;">
                    <i class="fas fa-book-quran" style="font-size:3rem;color:var(--accent);margin-bottom:20px;"></i>
                    <h3 style="color:var(--text-primary);margin-bottom:10px;">Quran Resources</h3>
                    <p style="color:var(--text-secondary);margin-bottom:25px;">Choose your preferred format:</p>
                    <div class="full-download-options">
                        <div class="download-option" onclick="downloadFullQuranPdf()">
                            <i class="fas fa-file-pdf"></i>
                            <h4>Open Quran Reader</h4>
                            <p>Start reading inside QuranHub</p>
                        </div>
                        <div class="download-option" onclick="downloadFullQuranAudio()">
                            <i class="fas fa-headphones"></i>
                            <h4>Listen to Quran</h4>
                            <p>Choose a reciter in the bottom player</p>
                        </div>
                        <div class="download-option" onclick="downloadFullQuranText()">
                            <i class="fas fa-file-alt"></i>
                            <h4>Full Quran Text</h4>
                            <p>Download complete Arabic Quran with English meanings</p>
                        </div>
                    </div>
                </div>`;
            showModal('Download Full Quran', content);
        }

        function downloadFullQuranPdf() {
            closeModal();
            viewVisualQuran(1);
        }

        function downloadFullQuranAudio() {
            closeModal();
            playSurah(1, surahs[0].name);
        }

        async function loadDailyHadith() {
            const target = document.getElementById('dailyHadithContent');
            if (!target) return;
            try {
                const data = await loadOfflineHadith();
                const day = Math.floor(Date.now() / 86400000);
                const hadith = data.narrations[day % data.narrations.length];
                const en = hadith.english || {}, ar = hadith.arabic || {};
                target.innerHTML = '<p style="color:var(--text-secondary);font-size:.85rem;margin-bottom:8px;">' + offlineEscape(en.attribution || ar.attribution || '') + ' · ' + offlineEscape(en.grade || ar.grade || '') + '</p>' +
                    '<div class="arabic-text" dir="rtl" style="font-size:1.25rem;line-height:2;margin-bottom:12px;white-space:pre-wrap;">' + offlineEscape(ar.body || '') + '</div>' +
                    '<p style="line-height:1.75;white-space:pre-wrap;">' + offlineEscape(en.body || '') + '</p>' +
                    '<p style="margin-top:10px;color:var(--text-secondary);font-size:.75rem;">Source: HadeethEnc.com · Reference: ' + offlineEscape(ar.reference || ('HadeethEnc #' + hadith.id)) + '</p>' +
                    '<button class="action-btn" style="margin-top:12px;" onclick="viewHadith(1, \'Al-Fatiha\')">Browse offline Hadith library</button>';
            } catch (error) {
                target.innerHTML = '<p style="color:var(--text-secondary);">Offline Hadith library is not available in this installation: ' + offlineEscape(error.message) + '</p>';
            }
        }

        async function downloadFullQuranText() {
            closeModal();
            try {
                const [quran, translation] = await Promise.all([
                    loadOfflineQuran(),
                    loadOfflineEdition('en_qe_english_saheeh')
                ]);
                let content = 'THE NOBLE QURAN · ARABIC TEXT AND ENGLISH MEANINGS\\n';
                content += 'Arabic text: Tanzil Quran Text · Translation: QuranEnc / Noor International\\n';
                content += '114 Surahs · 6,236 Ayahs\\n\\n';
                for (const chapter of quran.surahs) {
                    const translated = translation.verses && translation.verses[String(chapter.number)] || {};
                    content += '\\n' + '='.repeat(58) + '\\n';
                    content += 'SURAH ' + chapter.number + ' · ' + chapter.name_transliteration + ' · ' + chapter.name_english + '\\n';
                    content += chapter.name_arabic + '\\n';
                    content += '='.repeat(58) + '\\n\\n';
                    for (const ayah of chapter.ayahs) {
                        const en = translated[String(ayah.number)] && translated[String(ayah.number)].text || '';
                        content += '[' + chapter.number + ':' + ayah.number + ']\\n';
                        content += ayah.text + '\\n';
                        if (en) content += en + '\\n';
                        content += '\\n';
                    }
                }
                const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = 'QuranHub_Full_Quran_Arabic_English.txt';
                document.body.appendChild(link);
                link.click();
                link.remove();
                setTimeout(() => URL.revokeObjectURL(url), 30000);
                showToast('Complete Quran text downloaded.');
            } catch (error) {
                console.error('Full Quran text export failed:', error);
                showToast('The complete Quran text is not available in this installation.');
            }
        }

