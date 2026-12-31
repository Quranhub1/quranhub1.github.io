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

        function viewHadithOnlineFallback(number, name) {
            showModal('Hadith - Surah ' + name, '<p>Hadith search is available when online. The Android APK includes the offline HadeethEnc encyclopedia.</p>');
            const collections = ['bukhari', 'muslim', 'abudawud', 'tirmidhi', 'ibnmajah'];
            Promise.all(collections.map(col =>
                fetch(HADITH_API + '/search?q=' + encodeURIComponent(name) + '&collection=' + col)
                    .then(response => response.json()).catch(() => ({ success: false, data: { hadiths: [] } }))
            )).then(results => {
                const target = document.getElementById('modalBody');
                if (!target) return;
                let rows = [];
                results.forEach(result => {
                    if (result.success && result.data && Array.isArray(result.data.hadiths)) rows.push(...result.data.hadiths);
                });
                if (!rows.length) {
                    target.innerHTML = '<p>No online search results were returned. Use the Android app for the bundled offline encyclopedia.</p>';
                    return;
                }
                target.innerHTML = rows.slice(0, 30).map(item =>
                    '<div style="padding:12px;border-bottom:1px solid var(--border-color);"><strong>' +
                    escapeHtml(item.english || item.title || '') + '</strong><p style="font-size:.8rem;color:var(--text-secondary);">Online source</p></div>'
                ).join('');
            }).catch(() => {});
        }

        function viewHadith(number, name) {
            if (number && surahs[number - 1]) { activeReaderSurahNumber = number; activeReaderSurahName = name || surahs[number - 1].name; }
            activeReaderSection = 'hadith';
            showOfflineHadithLibrary('', 'Hadith Encyclopedia · 2,328 narrations');
            loadOfflineHadithLibrary().catch(() => viewHadithOnlineFallback(number, name));
        }

        function viewSeerah(number, name) {
            if (number && surahs[number - 1]) { activeReaderSurahNumber = number; activeReaderSurahName = name || surahs[number - 1].name; }
            activeReaderSection = 'seerah';
            showOfflineHadithLibrary('7', 'Seerah & History · Offline narrations');
            loadOfflineHadithLibrary().catch(() => {
                showModal('Prophetic Seerah · In-app overview',
                    '<p style="color:var(--text-secondary);margin-bottom:16px;">A short introductory overview. The full HadeethEnc Seerah and History topic is available in the Android offline package.</p>' +
                    '<p>Prophet Muhammad ﷺ was born in Makkah and became known for honesty and trustworthiness. The first revelation came in the Cave of Hira through Angel Jibril, beginning the Prophetic mission. The early message called people to worship Allah alone, uphold justice and care for the vulnerable. The Hijrah to Madinah marked a new stage in the Muslim community. In Madinah, the Prophet ﷺ taught, led the community and conveyed the message. He completed his mission and passed away in Madinah.</p>');
            });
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
                            <h4>Surah Index</h4>
                            <p>Download Surah names and verse counts</p>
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

        function loadDailyHadith() {
            const target = document.getElementById('dailyHadithContent');
            if (!target) return;
            loadOfflineHadithLibrary().then(library => {
                const dayIndex = Math.floor(Date.now() / 86400000) % library.narrations.length;
                const hadith = library.narrations[dayIndex];
                target.innerHTML = '<div style="margin-bottom:10px;color:var(--text-secondary);font-size:.9rem;"><strong>Daily narration</strong> · ' +
                    escapeHtml(hadith.english.grade) + '</div>' +
                    '<div class="arabic-text" dir="rtl" style="text-align:right;margin-bottom:10px;font-size:1.1rem;">' + escapeHtml(hadith.arabic.body) + '</div>' +
                    '<div style="color:var(--text-primary);line-height:1.7;margin-bottom:10px;">' + escapeHtml(hadith.english.body) + '</div>' +
                    '<p style="color:var(--text-secondary);font-size:.85rem;line-height:1.6;">' + escapeHtml(hadith.english.explanation) + '</p>' +
                    '<p style="margin-top:10px;color:var(--text-secondary);font-size:.82rem;">Source: HadeethEnc.com · <a href="https://hadeethenc.com" target="_blank" rel="noopener">HadeethEnc.com</a></p>';
            }).catch(error => {
                console.info('Offline daily hadith is unavailable in this website deployment; using its online fallback.', error);
                loadDailyHadithOnlineFallback();
            });
        }

        function loadDailyHadithOnlineFallback() {
            const target = document.getElementById('dailyHadithContent');
            if (!target) return;
            const errorMsg = '<p style="color:var(--text-secondary);">Daily hadith is temporarily unavailable. Check your internet connection and try again.</p>';

            function render(raw) {
                // UmmahAPI currently returns hadith_english / hadith_arabic;
                // older responses used english / arabic. Normalize both formats.
                const hadith = {
                    ...raw,
                    english: raw.english || raw.hadith_english || raw.text_english || raw.translation || '',
                    arabic: raw.arabic || raw.hadith_arabic || raw.text_arabic || '',
                    hadithnumber: raw.hadithnumber || raw.hadith_number || raw.number || '',
                    collection_name: raw.collection_name || raw.collection || raw.book || 'Hadith',
                    grade: raw.grade || raw.grading || ''
                };
                const narratorMatch = hadith.english.match(/Narrated ([^:]+):/);
                const narrator = narratorMatch ? narratorMatch[1].trim() : (raw.narrator || 'Not specified');
                const text = hadith.english ? hadith.english.replace(/Narrated [^:]+: /, '') : hadith.arabic;
                if (!text && !hadith.arabic) throw new Error('Hadith text missing');
                const gradeColor = hadith.grade === 'Sahih' ? '#2e7d32' : hadith.grade === 'Hasan' ? '#f9a825' : '#68736b';
                target.innerHTML = `
                    <div style="margin-bottom:10px;color:var(--text-secondary);font-size:0.9rem;"><strong>Narrator:</strong> ${narrator}</div>
                    <div class="arabic-text" style="text-align:right;margin-bottom:10px;font-size:1.1rem;">${hadith.arabic}</div>
                    <div style="color:var(--text-primary);line-height:1.7;margin-bottom:10px;">${text}</div>
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:5px;">
                        <span style="color:var(--accent);font-size:0.85rem;">${hadith.collection_name} ${hadith.hadithnumber ? '#' + hadith.hadithnumber : ''}</span>
                        <span style="background:${gradeColor};color:#fff;padding:2px 10px;border-radius:12px;font-size:0.8rem;font-weight:600;">${hadith.grade}</span>
                    </div>
                    <p style="margin-top:10px;color:var(--text-secondary);font-size:0.85rem;"><em>Tap "Hadith" on any surah to explore more</em></p>`;
            }

            const collections = ['bukhari', 'muslim', 'abudawud'];
            const collection = collections[Math.floor(Math.random() * collections.length)];
            const number = Math.floor(Math.random() * 100) + 1;
            fetch(`https://ummahapi.com/api/hadith/${collection}/${number}`)
                .then(response => {
                    if (!response.ok) throw new Error('Hadith API returned ' + response.status);
                    return response.json();
                })
                .then(response => {
                    const payload = response && response.data ? response.data : response;
                    if (response && response.success === false) throw new Error('Hadith API request failed');
                    render(payload);
                })
                .catch(error => {
                    console.warn('Daily hadith load failed:', error);
                    // A random endpoint avoids gaps in collection numbering.
                    fetch('https://ummahapi.com/api/hadith/random')
                        .then(response => {
                            if (!response.ok) throw new Error('Random hadith API returned ' + response.status);
                            return response.json();
                        })
                        .then(response => {
                            const payload = response && response.data ? response.data : response;
                            if (response && response.success === false) throw new Error('Random hadith request failed');
                            render(payload);
                        })
                        .catch(fallbackError => {
                            console.warn('Random daily hadith fallback failed:', fallbackError);
                            target.innerHTML = errorMsg;
                        });
                });
        }

        function downloadFullQuranText() {
            closeModal();
            let content = `THE HOLY QURAN - COMPLETE\n========================\n\n`;
            surahs.forEach(surah => {
                content += `\n${'='.repeat(50)}\n`;
                content += `SURAH ${surah.name.toUpperCase()} (${surah.number})\n`;
                content += `${surah.nameArabic} - ${surah.meaning}\n`;
                content += `${surah.type} - ${surah.verses} verses\n`;
                content += `${'='.repeat(50)}\n\n`;
            });
            const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'Quran_Surah_Index.txt';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            alert('Quran Surah index downloaded. This file contains Surah details, not the full Arabic Quran text.');
        }

        