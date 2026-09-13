(function () {
    'use strict';

    var originalChangeReciter = window.changeReciter;
    var originalPlaySurah = window.playSurah;
    var originalCloseAudioPlayer = window.closeAudioPlayer;
    var originalSetVolume = window.setVolume;
    var originalToggleSpeed = window.toggleSpeed;
    var preserveTime = null;
    var preservePaused = false;
    var playGeneration = 0;
    var activeObjectUrl = null;
    var AUDIO_API_COMPAT = 'https://api.quran.com/api/v4/chapter_recitations';

    function byId(id) { return document.getElementById(id); }

    window.changeReciter = function (id) {
        var player = byId('audioPlayer');
        preserveTime = player && isFinite(player.currentTime) ? player.currentTime : 0;
        preservePaused = !!(player && player.paused);
        playGeneration++;
        if (typeof originalChangeReciter === 'function') originalChangeReciter(id);
    };

    window.playSurah = function (number, name, startTime) {
        var time = startTime;
        if (preserveTime !== null && (typeof startTime !== 'number' || startTime === 0)) {
            time = preserveTime;
            preserveTime = null;
        }
        playGeneration++;
        if (typeof originalPlaySurah === 'function') originalPlaySurah(number, name, time);

        if (preservePaused) {
            preservePaused = false;
            var player = byId('audioPlayer');
            if (player) {
                var pauseWhenReady = function () {
                    player.removeEventListener('canplay', pauseWhenReady);
                    if (!player.paused) player.pause();
                };
                player.addEventListener('canplay', pauseWhenReady);
            }
        }
    };

    window.loadReciterAudio = function (reciterId, number, name) {
        var myGeneration = playGeneration;
        var key = reciterId + ':' + number;

        function stillCurrent() { return myGeneration === playGeneration; }

        function fallback() {
            if (!stillCurrent()) return;
            var padded = String(number);
            while (padded.length < 3) padded = '0' + padded;
            var subtitle = byId('audioPlayerSubtitle');
            if (subtitle) subtitle.textContent = 'Al-Sudais (fallback)';
            if (typeof window.loadAndPlay === 'function') {
                window.loadAndPlay('https://download.quranicaudio.com/quran/abdurrahmaan_as-sudays/' + padded + '.mp3', function () {
                    if (stillCurrent() && typeof window.showAudioError === 'function') window.showAudioError('Unable to load audio. Try again later.');
                });
            }
        }

        function playUrl(url) {
            if (!stillCurrent() || !url) return;
            if (activeObjectUrl && activeObjectUrl !== url) {
                try { URL.revokeObjectURL(activeObjectUrl); } catch (e) {}
                activeObjectUrl = null;
            }
            if (url.indexOf('blob:') === 0) activeObjectUrl = url;
            if (typeof window.loadAndPlay === 'function') window.loadAndPlay(url, fallback);
        }

        if (typeof window.getAudioBlob === 'function') {
            window.getAudioBlob(key).then(function (blob) {
                if (!stillCurrent()) return;
                if (blob) {
                    playUrl(URL.createObjectURL(blob));
                    return;
                }
                return fetch(AUDIO_API_COMPAT + '/' + reciterId + '/' + number + '?language=en')
                    .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
                    .then(function (data) {
                        if (!stillCurrent()) return;
                        var url = data && data.audio_file && data.audio_file.audio_url;
                        if (!url) { fallback(); return; }
                        playUrl(url);
                        fetch(url).then(function (r) { return r.blob(); })
                            .then(function (b) { if (stillCurrent() && typeof window.saveAudioBlob === 'function') window.saveAudioBlob(key, b); })
                            .catch(function () {});
                    })
                    .catch(function () { fallback(); });
            }).catch(function () { if (stillCurrent()) fallback(); });
        } else {
            fetch(AUDIO_API_COMPAT + '/' + reciterId + '/' + number + '?language=en')
                .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
                .then(function (data) {
                    if (!stillCurrent()) return;
                    var url = data && data.audio_file && data.audio_file.audio_url;
                    if (url) playUrl(url); else fallback();
                })
                .catch(fallback);
        }
    };

    var savedVolume = null;
    try { savedVolume = parseFloat(localStorage.getItem('quranhub_volume')); } catch (e) {}
    var player = byId('audioPlayer');
    if (player && isFinite(savedVolume) && savedVolume >= 0 && savedVolume <= 1) player.volume = savedVolume;

    window.setVolume = function (value) {
        if (typeof originalSetVolume === 'function') originalSetVolume(value);
        try { localStorage.setItem('quranhub_volume', String((parseInt(value, 10) || 0) / 100)); } catch (e) {}
    };

    var storedSpeed = null;
    try { storedSpeed = parseFloat(localStorage.getItem('quranhub_speed')); } catch (e) {}
    if (player && isFinite(storedSpeed) && storedSpeed > 0) {
        player.playbackRate = storedSpeed;
        var speedBtn = byId('speedBtn');
        if (speedBtn) speedBtn.textContent = storedSpeed + 'x';
    }
    window.toggleSpeed = function () {
        if (typeof originalToggleSpeed === 'function') originalToggleSpeed();
        try {
            var btn = byId('speedBtn');
            localStorage.setItem('quranhub_speed', btn ? btn.textContent.replace('x', '') : '1');
        } catch (e) {}
    };

    window.closeAudioPlayer = function () {
        playGeneration++;
        preserveTime = null;
        preservePaused = false;
        if (activeObjectUrl) {
            try { URL.revokeObjectURL(activeObjectUrl); } catch (e) {}
            activeObjectUrl = null;
        }
        if (typeof originalCloseAudioPlayer === 'function') originalCloseAudioPlayer();
    };

    var style = document.createElement('style');
    style.textContent = '@media (max-width:600px){' +
        '.audio-player-controls{gap:8px;flex-wrap:wrap;justify-content:center;}' +
        '.audio-player-controls button,.audio-player-controls select{min-width:42px;min-height:42px;touch-action:manipulation;}' +
        '.audio-player-bar{padding:10px 8px;}' +
        '.audio-player-info{min-width:0;}' +
        '.audio-player-title,.audio-player-subtitle{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
        '.progress-bar{min-height:8px;touch-action:none;}' +
        '.mode-btn,.speed-btn{min-height:40px;}' +
        '.header-actions{gap:6px;}' +
        '.nav-links{gap:6px;flex-wrap:wrap;}' +
        '.nav-links a,.nav-links button{min-height:40px;display:inline-flex;align-items:center;justify-content:center;}' +
        '}' +
        '@media (display-mode:standalone){body{padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);}}';
    document.head.appendChild(style);

    window.addEventListener('beforeunload', function () {
        var p = byId('audioPlayer');
        if (p && p.duration && p.currentTime > 0) {
            try {
                var last = localStorage.getItem('quranhub_last');
                var data = last ? JSON.parse(last) : null;
                if (data) {
                    data.time = p.currentTime;
                    data.duration = p.duration;
                    localStorage.setItem('quranhub_last', JSON.stringify(data));
                }
            } catch (e) {}
        }
    });
}());
