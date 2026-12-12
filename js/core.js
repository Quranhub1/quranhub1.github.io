
        // The Android package ships these validated datasets in assets/offline.
        // They are loaded from the local app origin and never require a network API.
        let offlineQuranPromise = null;
        const offlineEditionPromises = Object.create(null);
        async function loadOfflineQuran() {
            if (!offlineQuranPromise) {
                offlineQuranPromise = fetch('/offline/quran-core.json').then(response => {
                    if (!response.ok) throw new Error('Bundled Quran text is not present in this installation');
                    return response.json();
                }).then(data => {
                    const count = (data.surahs || []).reduce((n, chapter) => n + (chapter.ayahs || []).length, 0);
                    if ((data.surahs || []).length !== 114 || count !== 6236) throw new Error('Bundled Quran text failed completeness validation');
                    return data;
                }).catch(error => { offlineQuranPromise = null; throw error; });
            }
            return offlineQuranPromise;
        }
        async function loadOfflineEdition(id) {
            if (!offlineEditionPromises[id]) {
                offlineEditionPromises[id] = fetch('/offline/editions/' + encodeURIComponent(id) + '.json')
                    .then(response => {
                        if (!response.ok) throw new Error('This offline edition is not bundled in this installation');
                        return response.json();
                    }).catch(error => { delete offlineEditionPromises[id]; throw error; });
            }
            return offlineEditionPromises[id];
        }
        function offlineEscape(value) {
            return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
                '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
            }[ch]));
        }
        function getOfflineAyahs(quran, number) {
            const chapter = quran.surahs[number - 1];
            if (!chapter || !Array.isArray(chapter.ayahs)) throw new Error('Surah text is missing from the bundled Quran');
            return chapter.ayahs;
        }
        const nativeAudioRequests = Object.create(null);
        window.onNativeAudioProgress = function(key, loaded, total) {
            const subtitle = document.getElementById('audioPlayerSubtitle');
            if (!subtitle) return;
            const mb = (loaded / 1048576).toFixed(1);
            subtitle.textContent = 'Downloading audio · ' + mb + ' MB' + (total > 0 ? ' / ' + (total / 1048576).toFixed(1) + ' MB' : '');
        };
        window.onNativeAudioSaved = function(key, localUrl) {
            const pending = nativeAudioRequests[key];
            if (pending) { delete nativeAudioRequests[key]; pending.resolve(localUrl); }
        };
        window.onNativeAudioFailed = function(key, message) {
            const pending = nativeAudioRequests[key];
            if (pending) { delete nativeAudioRequests[key]; pending.reject(new Error(message || 'Native audio download failed')); }
        };
        function downloadAudioWithAndroid(url, key) {
            return new Promise((resolve, reject) => {
                nativeAudioRequests[key] = { resolve, reject };
                try { window.QuranHubNative.downloadAudio(url, key); }
                catch (error) { delete nativeAudioRequests[key]; reject(error); }
                setTimeout(() => {
                    if (nativeAudioRequests[key]) {
                        delete nativeAudioRequests[key];
                        reject(new Error('Audio download timed out'));
                    }
                }, 180000);
            });
        }
        async function fetchAudioBlobWithProgress(url) {
            const response = await fetch(url, { method: 'GET', cache: 'no-store' });
            if (!response.ok) throw new Error('Audio download failed: HTTP ' + response.status);
            if (!response.body || !response.body.getReader) {
                const blob = await response.blob();
                if (!blob.size) throw new Error('Audio file is empty');
                return blob;
            }
            const reader = response.body.getReader();
            const chunks = [];
            const total = Number(response.headers.get('content-length')) || 0;
            let loaded = 0;
            while (true) {
                const part = await reader.read();
                if (part.done) break;
                chunks.push(part.value);
                loaded += part.value.byteLength;
                const subtitle = document.getElementById('audioPlayerSubtitle');
                if (subtitle) subtitle.textContent = 'Downloading audio · ' + (loaded / 1048576).toFixed(1) + ' MB' +
                    (total ? ' / ' + (total / 1048576).toFixed(1) + ' MB' : '');
            }
            const blob = new Blob(chunks, { type: response.headers.get('content-type') || 'audio/mpeg' });
            if (!blob.size) throw new Error('Audio file is empty');
            return blob;
        }

        const surahs = [
            { number: 1, name: "Al-Fatiha", nameArabic: "الفاتحة", meaning: "The Opening", type: "Meccan", verses: 7 },
            { number: 2, name: "Al-Baqarah", nameArabic: "البقرة", meaning: "The Cow", type: "Medinan", verses: 286 },
            { number: 3, name: "Ali 'Imran", nameArabic: "آل عمران", meaning: "Family of Imran", type: "Medinan", verses: 200 },
            { number: 4, name: "An-Nisa", nameArabic: "النساء", meaning: "The Women", type: "Medinan", verses: 176 },
            { number: 5, name: "Al-Ma'idah", nameArabic: "المائدة", meaning: "The Table Spread", type: "Medinan", verses: 120 },
            { number: 6, name: "Al-An'am", nameArabic: "الأنعام", meaning: "The Cattle", type: "Meccan", verses: 165 },
            { number: 7, name: "Al-A'raf", nameArabic: "الأعراف", meaning: "The Heights", type: "Meccan", verses: 206 },
            { number: 8, name: "Al-Anfal", nameArabic: "الأنفال", meaning: "The Spoils of War", type: "Medinan", verses: 75 },
            { number: 9, name: "At-Tawbah", nameArabic: "التوبة", meaning: "The Repentance", type: "Medinan", verses: 129 },
            { number: 10, name: "Yunus", nameArabic: "يونس", meaning: "Jonah", type: "Meccan", verses: 109 },
            { number: 11, name: "Hud", nameArabic: "هود", meaning: "Hud", type: "Meccan", verses: 123 },
            { number: 12, name: "Yusuf", nameArabic: "يوسف", meaning: "Joseph", type: "Meccan", verses: 111 },
            { number: 13, name: "Ar-Ra'd", nameArabic: "الرعد", meaning: "The Thunder", type: "Medinan", verses: 43 },
            { number: 14, name: "Ibrahim", nameArabic: "إبراهيم", meaning: "Abraham", type: "Meccan", verses: 52 },
            { number: 15, name: "Al-Hijr", nameArabic: "الحجر", meaning: "The Rocky Tract", type: "Meccan", verses: 99 },
            { number: 16, name: "An-Nahl", nameArabic: "النحل", meaning: "The Bee", type: "Meccan", verses: 128 },
            { number: 17, name: "Al-Isra", nameArabic: "الإسراء", meaning: "The Night Journey", type: "Meccan", verses: 111 },
            { number: 18, name: "Al-Kahf", nameArabic: "الكهف", meaning: "The Cave", type: "Meccan", verses: 110 },
            { number: 19, name: "Maryam", nameArabic: "مريم", meaning: "Mary", type: "Meccan", verses: 98 },
            { number: 20, name: "Ta-Ha", nameArabic: "طه", meaning: "Ta-Ha", type: "Meccan", verses: 135 },
            { number: 21, name: "Al-Anbiya", nameArabic: "الأنبياء", meaning: "The Prophets", type: "Meccan", verses: 112 },
            { number: 22, name: "Al-Hajj", nameArabic: "الحج", meaning: "The Pilgrimage", type: "Medinan", verses: 78 },
            { number: 23, name: "Al-Mu'minun", nameArabic: "المؤمنون", meaning: "The Believers", type: "Meccan", verses: 118 },
            { number: 24, name: "An-Nur", nameArabic: "النور", meaning: "The Light", type: "Medinan", verses: 64 },
            { number: 25, name: "Al-Furqan", nameArabic: "الفرقان", meaning: "The Criterion", type: "Meccan", verses: 77 },
            { number: 26, name: "Ash-Shu'ara", nameArabic: "الشعراء", meaning: "The Poets", type: "Meccan", verses: 227 },
            { number: 27, name: "An-Naml", nameArabic: "النمل", meaning: "The Ants", type: "Meccan", verses: 93 },
            { number: 28, name: "Al-Qasas", nameArabic: "القصص", meaning: "The Stories", type: "Meccan", verses: 88 },
            { number: 29, name: "Al-'Ankabut", nameArabic: "العنكبوت", meaning: "The Spider", type: "Meccan", verses: 69 },
            { number: 30, name: "Ar-Rum", nameArabic: "الروم", meaning: "The Romans", type: "Meccan", verses: 60 },
            { number: 31, name: "Luqman", nameArabic: "لقمان", meaning: "Luqman", type: "Meccan", verses: 34 },
            { number: 32, name: "As-Sajdah", nameArabic: "السجدة", meaning: "The Prostration", type: "Meccan", verses: 30 },
            { number: 33, name: "Al-Ahzab", nameArabic: "الأحزاب", meaning: "The Combined Forces", type: "Medinan", verses: 73 },
            { number: 34, name: "Saba", nameArabic: "سبأ", meaning: "Sheba", type: "Meccan", verses: 54 },
            { number: 35, name: "Fatir", nameArabic: "فاطر", meaning: "Originator", type: "Meccan", verses: 45 },
            { number: 36, name: "Ya-Sin", nameArabic: "يس", meaning: "Ya-Sin", type: "Meccan", verses: 83 },
            { number: 37, name: "As-Saffat", nameArabic: "الصافات", meaning: "Those Who Set the Ranks", type: "Meccan", verses: 182 },
            { number: 38, name: "Sad", nameArabic: "ص", meaning: "Sad", type: "Meccan", verses: 88 },
            { number: 39, name: "Az-Zumar", nameArabic: "الزمر", meaning: "The Groups", type: "Meccan", verses: 75 },
            { number: 40, name: "Ghafir", nameArabic: "غافر", meaning: "The Forgiver", type: "Meccan", verses: 85 },
            { number: 41, name: "Fussilat", nameArabic: "فصلت", meaning: "Explained", type: "Meccan", verses: 54 },
            { number: 42, name: "Ash-Shura", nameArabic: "الشورى", meaning: "The Consultation", type: "Meccan", verses: 53 },
            { number: 43, name: "Az-Zukhruf", nameArabic: "الزخرف", meaning: "The Ornaments of Gold", type: "Meccan", verses: 89 },
            { number: 44, name: "Ad-Dukhan", nameArabic: "الدخان", meaning: "The Smoke", type: "Meccan", verses: 59 },
            { number: 45, name: "Al-Jathiyah", nameArabic: "الجاثية", meaning: "The Crouching", type: "Meccan", verses: 37 },
            { number: 46, name: "Al-Ahqaf", nameArabic: "الأحقاف", meaning: "The Wind-Curved Sandhills", type: "Meccan", verses: 35 },
            { number: 47, name: "Muhammad", nameArabic: "محمد", meaning: "Muhammad", type: "Medinan", verses: 38 },
            { number: 48, name: "Al-Fath", nameArabic: "الفتح", meaning: "The Victory", type: "Medinan", verses: 29 },
            { number: 49, name: "Al-Hujurat", nameArabic: "الحجرات", meaning: "The Rooms", type: "Medinan", verses: 18 },
            { number: 50, name: "Qaf", nameArabic: "ق", meaning: "Qaf", type: "Meccan", verses: 45 },
            { number: 51, name: "Ad-Dariyat", nameArabic: "الذاريات", meaning: "The Winnowing Winds", type: "Meccan", verses: 60 },
            { number: 52, name: "At-Tur", nameArabic: "الطور", meaning: "The Mount", type: "Meccan", verses: 49 },
            { number: 53, name: "An-Najm", nameArabic: "النجم", meaning: "The Star", type: "Meccan", verses: 62 },
            { number: 54, name: "Al-Qamar", nameArabic: "القمر", meaning: "The Moon", type: "Meccan", verses: 55 },
            { number: 55, name: "Ar-Rahman", nameArabic: "الرحمن", meaning: "The Most Merciful", type: "Medinan", verses: 78 },
            { number: 56, name: "Al-Waqi'ah", nameArabic: "الواقعة", meaning: "The Inevitable", type: "Meccan", verses: 96 },
            { number: 57, name: "Al-Hadid", nameArabic: "الحديد", meaning: "The Iron", type: "Medinan", verses: 29 },
            { number: 58, name: "Al-Mujadila", nameArabic: "المجادلة", meaning: "The Pleading Woman", type: "Medinan", verses: 22 },
            { number: 59, name: "Al-Hashr", nameArabic: "الحشر", meaning: "The Exile", type: "Medinan", verses: 24 },
            { number: 60, name: "Al-Mumtahanah", nameArabic: "الممتحنة", meaning: "The Tested Woman", type: "Medinan", verses: 13 },
            { number: 61, name: "As-Saf", nameArabic: "الصف", meaning: "The Ranks", type: "Medinan", verses: 14 },
            { number: 62, name: "Al-Jumu'ah", nameArabic: "الجمعة", meaning: "The Friday", type: "Medinan", verses: 11 },
            { number: 63, name: "Al-Munafiqun", nameArabic: "المنافقون", meaning: "The Hypocrites", type: "Medinan", verses: 11 },
            { number: 64, name: "At-Taghabun", nameArabic: "التغابن", meaning: "The Mutual Disappointment", type: "Medinan", verses: 18 },
            { number: 65, name: "At-Talaq", nameArabic: "الطلاق", meaning: "The Divorce", type: "Medinan", verses: 12 },
            { number: 66, name: "At-Tahrim", nameArabic: "التحريم", meaning: "The Prohibition", type: "Medinan", verses: 12 },
            { number: 67, name: "Al-Mulk", nameArabic: "الملك", meaning: "The Sovereignty", type: "Meccan", verses: 30 },
            { number: 68, name: "Al-Qalam", nameArabic: "القلم", meaning: "The Pen", type: "Meccan", verses: 52 },
            { number: 69, name: "Al-Haqqah", nameArabic: "الحاقة", meaning: "The Reality", type: "Meccan", verses: 52 },
            { number: 70, name: "Al-Ma'arij", nameArabic: "المعارج", meaning: "The Ascending Stairways", type: "Meccan", verses: 44 },
            { number: 71, name: "Nuh", nameArabic: "نوح", meaning: "Noah", type: "Meccan", verses: 28 },
            { number: 72, name: "Al-Jinn", nameArabic: "الجن", meaning: "The Jinn", type: "Meccan", verses: 28 },
            { number: 73, name: "Al-Muzzammil", nameArabic: "المزمل", meaning: "The Enshrouded One", type: "Meccan", verses: 20 },
            { number: 74, name: "Al-Muddaththir", nameArabic: "المدثر", meaning: "The Cloaked One", type: "Meccan", verses: 56 },
            { number: 75, name: "Al-Qiyamah", nameArabic: "القيامة", meaning: "The Resurrection", type: "Meccan", verses: 40 },
            { number: 76, name: "Al-Insan", nameArabic: "الإنسان", meaning: "Man", type: "Medinan", verses: 31 },
            { number: 77, name: "Al-Mursalat", nameArabic: "المرسلات", meaning: "The Emissaries", type: "Meccan", verses: 50 },
            { number: 78, name: "An-Naba", nameArabic: "النبأ", meaning: "The Tidings", type: "Meccan", verses: 40 },
            { number: 79, name: "An-Nazi'at", nameArabic: "النازعات", meaning: "Those Who Pull Out", type: "Meccan", verses: 46 },
            { number: 80, name: "'Abasa", nameArabic: "عبس", meaning: "He Frowned", type: "Meccan", verses: 42 },
            { number: 81, name: "At-Takwir", nameArabic: "التكوير", meaning: "The Overthrowing", type: "Meccan", verses: 29 },
            { number: 82, name: "Al-Infitar", nameArabic: "الانفطار", meaning: "The Cleaving", type: "Meccan", verses: 19 },
            { number: 83, name: "Al-Mutaffifin", nameArabic: "المطففين", meaning: "The Defrauding", type: "Meccan", verses: 36 },
            { number: 84, name: "Al-Inshiqaq", nameArabic: "الانشقاق", meaning: "The Splitting", type: "Meccan", verses: 25 },
            { number: 85, name: "Al-Buruj", nameArabic: "البروج", meaning: "The Constellations", type: "Meccan", verses: 22 },
            { number: 86, name: "At-Tariq", nameArabic: "الطارق", meaning: "The Morning Star", type: "Meccan", verses: 17 },
            { number: 87, name: "Al-A'la", nameArabic: "الأعلى", meaning: "The Most High", type: "Meccan", verses: 19 },
            { number: 88, name: "Al-Ghashiyah", nameArabic: "الغاشية", meaning: "The Overwhelming", type: "Meccan", verses: 26 },
            { number: 89, name: "Al-Fajr", nameArabic: "الفجر", meaning: "The Dawn", type: "Meccan", verses: 30 },
            { number: 90, name: "Al-Balad", nameArabic: "البلد", meaning: "The City", type: "Meccan", verses: 20 },
            { number: 91, name: "Ash-Shams", nameArabic: "الشمس", meaning: "The Sun", type: "Meccan", verses: 15 },
            { number: 92, name: "Al-Layl", nameArabic: "الليل", meaning: "The Night", type: "Meccan", verses: 21 },
            { number: 93, name: "Ad-Duha", nameArabic: "الضحى", meaning: "The Morning Hours", type: "Meccan", verses: 11 },
            { number: 94, name: "Ash-Sharh", nameArabic: "الشرح", meaning: "The Relief", type: "Meccan", verses: 8 },
            { number: 95, name: "At-Tin", nameArabic: "التين", meaning: "The Fig", type: "Meccan", verses: 8 },
            { number: 96, name: "Al-'Alaq", nameArabic: "العلق", meaning: "The Clot", type: "Meccan", verses: 19 },
            { number: 97, name: "Al-Qadr", nameArabic: "القدر", meaning: "The Night of Decree", type: "Meccan", verses: 5 },
            { number: 98, name: "Al-Bayyinah", nameArabic: "البينة", meaning: "The Clear Proof", type: "Medinan", verses: 8 },
            { number: 99, name: "Az-Zalzalah", nameArabic: "الزلزلة", meaning: "The Earthquake", type: "Medinan", verses: 8 },
            { number: 100, name: "Al-'Adiyat", nameArabic: "العاديات", meaning: "The Chargers", type: "Meccan", verses: 11 },
            { number: 101, name: "Al-Qari'ah", nameArabic: "القارعة", meaning: "The Calamity", type: "Meccan", verses: 11 },
            { number: 102, name: "At-Takathur", nameArabic: "التكاثر", meaning: "The Competition", type: "Meccan", verses: 8 },
            { number: 103, name: "Al-'Asr", nameArabic: "العصر", meaning: "The Time", type: "Meccan", verses: 3 },
            { number: 104, name: "Al-Humazah", nameArabic: "همزة", meaning: "The Slanderer", type: "Meccan", verses: 9 },
            { number: 105, name: "Al-Fil", nameArabic: "الفيل", meaning: "The Elephant", type: "Meccan", verses: 5 },
            { number: 106, name: "Quraysh", nameArabic: "قريش", meaning: "Quraysh", type: "Meccan", verses: 4 },
            { number: 107, name: "Al-Ma'un", nameArabic: "الماعون", meaning: "Small Kindnesses", type: "Meccan", verses: 7 },
            { number: 108, name: "Al-Kawthar", nameArabic: "الكوثر", meaning: "The Abundance", type: "Meccan", verses: 3 },
            { number: 109, name: "Al-Kafirun", nameArabic: "الكافرون", meaning: "The Disbelievers", type: "Meccan", verses: 6 },
            { number: 110, name: "An-Nasr", nameArabic: "النصر", meaning: "The Victory", type: "Medinan", verses: 3 },
            { number: 111, name: "Al-Masad", nameArabic: "المسد", meaning: "The Palm Fiber", type: "Meccan", verses: 5 },
            { number: 112, name: "Al-Ikhlas", nameArabic: "الإخلاص", meaning: "The Sincerity", type: "Meccan", verses: 4 },
            { number: 113, name: "Al-Falaq", nameArabic: "الفلق", meaning: "The Dawn", type: "Meccan", verses: 5 },
            { number: 114, name: "An-Nas", nameArabic: "الناس", meaning: "Mankind", type: "Meccan", verses: 6 }
        ];

        const AUDIO_BASE = 'https://download.quranicaudio.com/quran/abdurrahmaan_as-sudays';

        const AUDIO_API = 'https://api.quran.com/api/v4/chapter_recitations';
        const VERSE_AUDIO_API = 'https://api.quran.com/api/v4/recitations';
        const VERSE_AUDIO_BASE = 'https://audio.qurancdn.com/';

        const RECITERS = [
            { id: 3, name: 'Al-Sudais' },
            { id: 7, name: 'Al-Afasy' },
            { id: 6, name: 'Al-Husary (Murattal)' },
            { id: 12, name: 'Al-Husary (Muallim)' },
            { id: 9, name: 'Al-Minshawi (Murattal)' },
            { id: 8, name: 'Al-Minshawi (Mujawwad)' },
            { id: 1, name: 'Abdul Basit (Mujawwad)' },
            { id: 2, name: 'Abdul Basit (Murattal)' },
            { id: 4, name: 'Abu Bakr al-Shatri' },
            { id: 10, name: 'Sa`ud ash-Shuraym' },
            { id: 5, name: 'Hani ar-Rifai' }
        ];

        // Storage can be unavailable in older Android WebViews or restricted browsing modes.
        function storageGet(key) {
            try { return window.localStorage ? window.localStorage.getItem(key) : null; }
            catch (error) { console.warn('QuranHub storage read failed:', error); return null; }
        }
        function storageSet(key, value) {
            try { if (window.localStorage) window.localStorage.setItem(key, value); return true; }
            catch (error) { console.warn('QuranHub storage write failed:', error); return false; }
        }
        function storageRemove(key) {
            try { if (window.localStorage) window.localStorage.removeItem(key); return true; }
            catch (error) { console.warn('QuranHub storage remove failed:', error); return false; }
        }

        let currentReciterId = parseInt(storageGet('quranhub_reciter'), 10) || 3;
        let currentReciterName = (RECITERS.find(r => r.id === currentReciterId) || RECITERS[0]).name;

        function safeLocalJSON(key, fallback) {
            const raw = storageGet(key);
            if (raw === null) return fallback;
            try { return JSON.parse(raw); } catch { return fallback; }
        }

        const PDF_BASE = 'https://surahquran.com/surah-pdf/pdf';
        const TRANSLATION_API = 'https://api.quran.com/api/v4/verses/by_chapter';
        const TAFSIR_API = 'https://api.islamic.app/v1/verses/by_chapter';
        const HADITH_API = 'https://ummahapi.com/api/hadith';
        const SEERAH_API = 'https://public.api.ihsandeen.com/api/events';

        function createSurahCard(surah, prefix) {