/* QuranHub Background Intelligence (QBI)
 * Local-first diagnostics only. No telemetry is transmitted.
 * Never collect Quran text, user-entered text, URLs, or personal identifiers.
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'quranhub_qbi_events_v1';
  const MAX_EVENTS = 40;
  const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
  let memoryQueue = [];
  let storageAvailable = true;

  function readEvents() {
    if (!storageAvailable) return memoryQueue.slice();
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      storageAvailable = false;
      return memoryQueue.slice();
    }
  }

  function writeEvents(events) {
    memoryQueue = events.slice(-MAX_EVENTS);
    if (!storageAvailable) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(memoryQueue));
    } catch (_) {
      storageAvailable = false;
    }
  }

  function cleanCode(value) {
    return String(value == null ? '' : value).replace(/[^a-zA-Z0-9_.:-]/g, '').slice(0, 64);
  }

  function record(type, details) {
    const now = Date.now();
    const safeDetails = {};
    const allowed = ['mediaErrorCode', 'networkState', 'readyState', 'durationMs', 'reciterId', 'surahNumber', 'bytes', 'statusCode', 'count'];
    if (details && typeof details === 'object') {
      allowed.forEach((key) => {
        const value = details[key];
        if (typeof value === 'number' && Number.isFinite(value)) safeDetails[key] = Math.max(0, Math.min(value, 1000000000));
        else if (typeof value === 'string' && key === 'statusCode') safeDetails[key] = cleanCode(value);
      });
    }
    const events = readEvents().filter((event) => event && Number(event.time) > now - MAX_AGE_MS);
    events.push({
      time: now,
      type: cleanCode(type || 'unknown'),
      details: safeDetails
    });
    writeEvents(events);
  }

  function getDiagnostics() {
    const events = readEvents().filter((event) => event && Number(event.time) > Date.now() - MAX_AGE_MS);
    const counts = {};
    events.forEach((event) => { counts[event.type] = (counts[event.type] || 0) + 1; });
    return {
      schemaVersion: 1,
      collectedLocally: true,
      transmissionEnabled: false,
      eventCount: events.length,
      counts: counts,
      recentEvents: events.slice(-20)
    };
  }

  function clearDiagnostics() {
    memoryQueue = [];
    try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
  }

  window.QuranHubIntelligence = Object.freeze({
    record: record,
    getDiagnostics: getDiagnostics,
    clearDiagnostics: clearDiagnostics
  });

  window.addEventListener('error', function () {
    record('runtime_error');
  });

  window.addEventListener('unhandledrejection', function () {
    record('unhandled_rejection');
  });

  window.addEventListener('offline', function () {
    record('network_offline');
  });

  window.addEventListener('online', function () {
    record('network_online');
  });

  if (typeof PerformanceObserver !== 'undefined') {
    try {
      const observer = new PerformanceObserver(function (list) {
        const entries = list.getEntries();
        if (entries.length) record('main_thread_long_task', { count: entries.length });
      });
      observer.observe({ entryTypes: ['longtask'] });
    } catch (_) {
      // Long-task timing is not supported in every WebView.
    }
  }

  window.addEventListener('DOMContentLoaded', function () {
    try {
      const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
      if (nav && Number.isFinite(nav.domContentLoadedEventEnd)) {
        record('page_ready', { durationMs: Math.round(nav.domContentLoadedEventEnd) });
      }
    } catch (_) {}
  }, { once: true });
})();
