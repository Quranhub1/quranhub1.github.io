// Register the offline application shell and keep the connectivity banner current.
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js')
            .catch((error) => console.error('QuranHub service worker registration failed:', error));
    });
}

(function () {
    function updateOfflineBanner() {
        const banner = document.getElementById('offlineBanner');
        if (banner) banner.style.display = navigator.onLine ? 'none' : 'block';
    }
    window.addEventListener('online', updateOfflineBanner);
    window.addEventListener('offline', updateOfflineBanner);
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', updateOfflineBanner, { once: true });
    } else {
        updateOfflineBanner();
    }
})();
