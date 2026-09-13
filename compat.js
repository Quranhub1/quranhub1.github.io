(function () {
    'use strict';

    var loadGeneration = 0;
    var originalCloseAudioPlayer = window.closeAudioPlayer;

    function byId(id) { return document.getElementById(id); }

    function setSubtitle(text, error) {
        var el = byId('audioPlayerSubtitle');
        if (!el) return;
        el.textContent = text || '';
        el.style.color = error ? '#ff6b6b' : '';
    }

    function setPlaying(playing) {
        window.isPlaying = !!playing;
        if (typeof window.setPlayIcon === 'function') window.setPlayIcon(!!playing);
        if (typeof window.updateEqualizer === 'function') window.updateEqualizer();
    }

    /*
     * Android 7 friendly audio loader.
     * The important part is the generation token: a slow response for an old
     * reciter/surah can no longer hijack the player after the user taps again.
     */
    window.loadAndPlay = function (url, onFail) {
        var myGeneration = ++loadGeneration;
        var player = window.audioPlayer || byId('audioPlayer');
        if (!player) return;

        var finished = false;
        var timer = null;

        function cleanup() {
            if (timer) clearTimeout(timer);
            player.removeEventListener('canplay', onCanPlay);
            player.removeEventListener('error', onError);
            player.removeEventListener('abort', onAbort);
        }

        function fail() {
            if (finished || myGeneration !== loadGeneration) return;
            finished = true;
            cleanup();
            if (typeof onFail === 'function') onFail();
        }

        function onCanPlay() {
            if (finished || myGeneration !== loadGeneration) return;
            finished = true;
            cleanup();
            var promise;
            try { promise = player.play(); } catch (e) { fail(); return; }
            if (promise && typeof promise.then === 'function') {
                promise.then(function () {
                    if (myGeneration === loadGeneration) setPlaying(true);
                }).catch(function () { if (myGeneration === loadGeneration) setPlaying(false); });
            } else {
                setPlaying(true);
            }
        }

        function onError() { fail(); }
        function onAbort() { fail(); }

        player.addEventListener('canplay', onCanPlay);
        player.addEventListener('error', onError);
        player.addEventListener('abort', onAbort);

        timer = setTimeout(function () { fail(); }, 15000);

        try {
            player.src = url;
            player.load();
        } catch (e) {
            fail();
        }
    };

    /* Preserve playback position when changing reciters. */
    window.changeReciter = function (id) {
        var nextId = parseInt(id, 10) || 3;
        var reciters = window.RECITERS || [];
        var reciter = null;
        for (var i = 0; i < reciters.length; i++) {
            if (reciters[i].id === nextId) { reciter = reciters[i]; break; }
        }
        if (!reciter && reciters.length) reciter = reciters[0];
        if (!reciter) return;

        var player = window.audioPlayer || byId('audioPlayer');
        var position = player && isFinite(player.currentTime) ? player.currentTime : 0;
        var wasPlaying = !!(player && !player.paused);
        window.currentReciterId = reciter.id;
        window.currentReciterName = reciter.name;
        try { localStorage.setItem('quranhub_reciter', String(reciter.id)); } catch (e) {}

        if (window.currentSurahNumber > 0 && window.surahs && window.surahs[window.currentSurahNumber - 1]) {
            var surah = window.surahs[window.currentSurahNumber - 1];
            window.playSurah(surah.number, surah.name, position);
            if (!wasPlaying) {
                var pauseWhenReady = function () {
                    player.removeEventListener('canplay', pauseWhenReady);
                    if (player && !player.paused) {
                        player.pause();
                        setPlaying(false);
                    }
                };
                player.addEventListener('canplay', pauseWhenReady);
            }
        }
    };

    /* Persist volume and speed so returning to the app feels continuous. */
    var savedVolume = null;
    try { savedVolume = parseFloat(localStorage.getItem('quranhub_volume')); } catch (e) {}
    if (isFinite(savedVolume) && savedVolume >= 0 && savedVolume <= 1 && window.audioPlayer) {
        window.audioPlayer.volume = savedVolume;
    }

    var originalSetVolume = window.setVolume;
    window.setVolume = function (value) {
        if (typeof originalSetVolume === 'function') originalSetVolume(value);
        try { localStorage.setItem('quranhub_volume', String((parseInt(value, 10) || 0) / 100)); } catch (e) {}
    };

    var originalToggleSpeed = window.toggleSpeed;
    var storedSpeed = null;
    try { storedSpeed = parseFloat(localStorage.getItem('quranhub_speed')); } catch (e) {}
    if (isFinite(storedSpeed) && window.audioPlayer && storedSpeed > 0) {
        window.playbackSpeed = storedSpeed;
        window.audioPlayer.playbackRate = storedSpeed;
        var speedBtn = byId('speedBtn');
        if (speedBtn) speedBtn.textContent = storedSpeed + 'x';
    }
    window.toggleSpeed = function () {
        if (typeof originalToggleSpeed === 'function') originalToggleSpeed();
        try { localStorage.setItem('quranhub_speed', String(window.playbackSpeed || 1)); } catch (e) {}
    };

    /* Do not leave stale object URLs around when the player is closed. */
    window.closeAudioPlayer = function () {
        loadGeneration++;
        if (typeof originalCloseAudioPlayer === 'function') originalCloseAudioPlayer();
        if (window.currentObjectUrl) {
            try { URL.revokeObjectURL(window.currentObjectUrl); } catch (e) {}
            window.currentObjectUrl = null;
        }
    };

    /* Make the bottom player usable on narrow Android screens. */
    var style = document.createElement('style');
    style.textContent = '@media (max-width: 600px) {' +
        '.audio-player-controls{gap:8px;flex-wrap:wrap;justify-content:center;}' +
        '.audio-player-controls button,.audio-player-controls select{min-width:42px;min-height:42px;touch-action:manipulation;}' +
        '.audio-player-bar{padding:10px 8px;}' +
        '.audio-player-info{min-width:0;}' +
        '.audio-player-title,.audio-player-subtitle{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
        '.progress-bar{height:8px;touch-action:none;}' +
        '.mode-btn,.speed-btn{min-height:40px;}' +
        '.header-actions{gap:6px;}' +
        '.nav-links{gap:6px;flex-wrap:wrap;}' +
        '.nav-links a,.nav-links button{min-height:40px;display:inline-flex;align-items:center;justify-content:center;}' +
        '}' +
        '@media (display-mode: standalone){body{padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);}}';
    document.head.appendChild(style);

    /* Prevent accidental double activation on touch devices. */
    document.addEventListener('touchstart', function () {}, { passive: true });

    window.addEventListener('beforeunload', function () {
        var player = window.audioPlayer || byId('audioPlayer');
        if (player && window.currentSurahNumber && player.duration) {
            try {
                localStorage.setItem('quranhub_last', JSON.stringify({
                    number: window.currentSurahNumber,
                    time: player.currentTime,
                    duration: player.duration
                }));
            } catch (e) {}
        }
    });
}());
