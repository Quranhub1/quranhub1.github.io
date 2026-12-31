/* QuranHub Background Intelligence (QBI)
 * Offline-first diagnostics with automatic store-and-forward delivery.
 * Never collect Quran text, user-entered text, URLs, or personal identifiers.
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'quranhub_qbi_events_v1';
  const MAX_EVENTS = 40;
  const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
  const BATCH_SIZE = 10;
  const RETRY_INTERVAL_MS = 60000;
  // Set this to the deployed HTTPS ingestion Worker URL when the secure relay is ready.
  // Never place GitHub or Groq credentials in this file.
  const INGEST_ENDPOINT = window.QBI_INGEST_ENDPOINT || '';
  let memoryQueue = [];
  let storageAvailable = true;
  let sending = false;
  let retryTimer = null;

  function makeId() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    } catch (_) {}
    return String(Date.now()) + '-' + Math.random().toString(36).slice(2, 12);
  }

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
    events.push({ id: makeId(), time: now, type: cleanCode(type || 'unknown'), details: safeDetails });
    writeEvents(events);
    if (INGEST_ENDPOINT && navigator.onLine) flush();
  }

  async function flush() {
    if (!INGEST_ENDPOINT || !navigator.onLine || sending) return;
    const now = Date.now();
    const events = readEvents().filter((event) => event && Number(event.time) > now - MAX_AGE_MS).map((event) => Object.assign({}, event, { id: cleanCode(event.id || makeId()) }));
    writeEvents(events);
    if (!events.length) return;
    sending = true;
    try {
      const batch = events.slice(0, BATCH_SIZE).map((event) => ({
        id: cleanCode(event.id || makeId()),
        time: Number(event.time) || now,
        type: cleanCode(event.type || 'unknown'),
        details: event.details && typeof event.details === 'object' ? event.details : {}
      }));
      const response = await fetch(INGEST_ENDPOINT, {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schemaVersion: 1, events: batch }),
        keepalive: true
      });
      if (!response.ok) throw new Error('QBI relay HTTP ' + response.status);
      const result = await response.json();
      if (!result || result.accepted !== true) throw new Error('QBI relay did not confirm acceptance');
      const sentIds = new Set(batch.map((event) => event.id));
      writeEvents(readEvents().filter((event) => !sentIds.has(cleanCode(event.id || ''))));
      if (readEvents().length) Promise.resolve().then(flush);
    } catch (_) {
      // Keep every unsent event locally. The next online/periodic retry will try again.
    } finally {
      sending = false;
    }
  }

  function getDiagnostics() {
    const events = readEvents().filter((event) => event && Number(event.time) > Date.now() - MAX_AGE_MS);
    const counts = {};
    events.forEach((event) => { counts[event.type] = (counts[event.type] || 0) + 1; });
    return {
      schemaVersion: 1,
      collectedLocally: true,
      transmissionEnabled: Boolean(INGEST_ENDPOINT),
      pendingEventCount: events.length,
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
    flush: flush,
    getDiagnostics: getDiagnostics,
    clearDiagnostics: clearDiagnostics
  });

  window.addEventListener('error', function () { record('runtime_error'); });
  window.addEventListener('unhandledrejection', function () { record('unhandled_rejection'); });
  window.addEventListener('offline', function () { record('network_offline'); });
  window.addEventListener('online', function () {
    record('network_online');
    flush();
  });
  window.addEventListener('pageshow', flush);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') flush();
  });

  if (typeof PerformanceObserver !== 'undefined') {
    try {
      const observer = new PerformanceObserver(function (list) {
        const entries = list.getEntries();
        if (entries.length) record('main_thread_long_task', { count: entries.length });
      });
      observer.observe({ entryTypes: ['longtask'] });
    } catch (_) {}
  }

  window.addEventListener('DOMContentLoaded', function () {
    try {
      const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
      if (nav && Number.isFinite(nav.domContentLoadedEventEnd)) {
        record('page_ready', { durationMs: Math.round(nav.domContentLoadedEventEnd) });
      }
    } catch (_) {}
    flush();
    if (retryTimer === null) retryTimer = window.setInterval(flush, RETRY_INTERVAL_MS);
  }, { once: true });
})();