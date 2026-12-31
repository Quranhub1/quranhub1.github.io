// QuranHub update manager: Android receives verified web-asset updates;
// browsers use the normal service-worker update lifecycle.
(function () {
    if (window.QuranHubNative) {
        const hideSearchIndex = function () {
            document.querySelectorAll(".surah-seo-index").forEach(function (element) { element.hidden = true; });
        };
        if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", hideSearchIndex, { once: true });
        else hideSearchIndex();
    }
    let nativeUpdateAvailable = false;
    let nativeUpdateVersion = '';
    const LAST_ANNOUNCED_UPDATE_KEY = 'quranhub_last_announced_update_v1';

    function wasUpdateAnnounced(version) {
        if (!version) return false;
        try { return localStorage.getItem(LAST_ANNOUNCED_UPDATE_KEY) === version; }
        catch (_) { return false; }
    }

    function rememberAnnouncedUpdate(version) {
        if (!version) return;
        try { localStorage.setItem(LAST_ANNOUNCED_UPDATE_KEY, version); } catch (_) {}
    }

    function makeUpdateNotice(message, actionLabel, action) {
        let notice = document.getElementById('quranhubUpdateNotice');
        if (!notice) {
            notice = document.createElement('section');
            notice.id = 'quranhubUpdateNotice';
            notice.setAttribute('role', 'status');
            notice.setAttribute('aria-live', 'polite');
            notice.style.cssText = 'position:fixed;z-index:99999;left:16px;right:16px;bottom:20px;max-width:520px;margin:auto;padding:16px 18px;background:#173f2a;color:#fff;border-radius:14px;box-shadow:0 8px 32px #0005;font:14px/1.45 system-ui,sans-serif;display:flex;gap:12px;align-items:center;justify-content:space-between';
            document.body.appendChild(notice);
        }
        notice.replaceChildren();
        const text = document.createElement('div');
        text.style.flex = '1';
        text.textContent = message;
        notice.appendChild(text);
        if (actionLabel && action) {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = actionLabel;
            button.style.cssText = 'border:0;border-radius:9px;padding:10px 14px;background:#fff;color:#173f2a;font-weight:700;white-space:nowrap';
            button.addEventListener('click', action, { once: true });
            notice.appendChild(button);
        }
        if (!actionLabel) {
            const close = document.createElement('button');
            close.type = 'button';
            close.textContent = '×';
            close.setAttribute('aria-label', 'Close update message');
            close.style.cssText = 'border:0;background:transparent;color:#fff;font-size:22px;padding:0 4px';
            close.addEventListener('click', () => notice.remove(), { once: true });
            notice.appendChild(close);
        }
        return notice;
    }

    window.onNativeUpdateCheck = function (result) {
        if (!result || !result.available) return;
        nativeUpdateVersion = String(result.version || '').trim();
        if (!nativeUpdateVersion || wasUpdateAnnounced(nativeUpdateVersion)) return;
        nativeUpdateAvailable = true;
        rememberAnnouncedUpdate(nativeUpdateVersion);
        const detail = result.notes ? ' ' + result.notes : '';
        makeUpdateNotice('QuranHub update ' + nativeUpdateVersion + ' is available.' + detail,
            'Update', function () {
                if (!window.QuranHubNative || !window.QuranHubNative.downloadUpdate) return;
                makeUpdateNotice('Downloading and verifying the update…', '', null);
                window.QuranHubNative.downloadUpdate();
            });
    };

    window.onNativeUpdateProgress = function (completed, total) {
        makeUpdateNotice('Downloading QuranHub update… ' + completed + ' of ' + total + ' files verified.', '', null);
    };

    window.onNativeUpdateInstalled = function (result) {
        if (result && result.error) {
            try { localStorage.removeItem(LAST_ANNOUNCED_UPDATE_KEY); } catch (_) {}
            makeUpdateNotice('Update could not be installed: ' + result.error, '', null);
            return;
        }
        try { localStorage.removeItem(LAST_ANNOUNCED_UPDATE_KEY); } catch (_) {}
        makeUpdateNotice('QuranHub is updated. Restarting…', '', null);
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.getRegistrations().then(function (registrations) {
                return Promise.all(registrations.map(function (registration) { return registration.unregister(); }));
            }).then(function () {
                return caches.keys().then(function (keys) {
                    return Promise.all(keys.filter(function (key) { return key.indexOf('quranhub-shell-') === 0; }).map(function (key) { return caches.delete(key); }));
                });
            }).finally(function () { window.location.reload(); });
        } else {
            window.location.reload();
        }
    };

    function updateOfflineBanner() {
        const banner = document.getElementById('offlineBanner');
        if (banner) banner.style.display = navigator.onLine ? 'none' : 'block';
    }

    window.addEventListener('online', updateOfflineBanner);
    window.addEventListener('offline', updateOfflineBanner);

    if ('serviceWorker' in navigator) {
        window.addEventListener('load', function () {
            navigator.serviceWorker.register('./sw.js').then(function (registration) {
                registration.update().catch(function () {});
                registration.addEventListener('updatefound', function () {
                    const worker = registration.installing;
                    if (!worker) return;
                    worker.addEventListener('statechange', function () {
                        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                            makeUpdateNotice('A new QuranHub version is ready.', 'Refresh', function () { window.location.reload(); });
                        }
                    });
                });
            }).catch(function (error) {
                console.error('QuranHub service worker registration failed:', error);
            });
            if (window.QuranHubNative && typeof window.QuranHubNative.checkForUpdates === 'function') {
                window.QuranHubNative.checkForUpdates();
            }
        });
    } else if (window.QuranHubNative && typeof window.QuranHubNative.checkForUpdates === 'function') {
        window.addEventListener('load', function () { window.QuranHubNative.checkForUpdates(); });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', updateOfflineBanner, { once: true });
    } else {
        updateOfflineBanner();
    }
})();
