package com.quranhub.app;

import android.app.Activity;
import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.IntentFilter;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.media.app.NotificationCompat.MediaStyle;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Environment;
import android.media.MediaExtractor;
import android.media.MediaPlayer;
import android.media.MediaFormat;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Looper;
import android.util.AtomicFile;
import android.net.Uri;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.webkit.ServiceWorkerClientCompat;
import androidx.webkit.ServiceWorkerControllerCompat;
import androidx.webkit.WebViewAssetLoader;

import org.json.JSONObject;
import org.json.JSONArray;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.security.MessageDigest;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.CipherInputStream;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    private static final String APP_HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + APP_HOST + "/index.html";
    private WebView webView;
    private WebViewAssetLoader assetLoader;
    private File audioDirectory;
    private File audioIndexFile;
    private File webUpdateDirectory;
    private static final int AUDIO_STORAGE_PERMISSION_REQUEST = 4107;
    private static final int PRAYER_LOCATION_PERMISSION_REQUEST = 5101;
    private static final int PRAYER_NOTIFICATION_PERMISSION_REQUEST = 5102;
    private LocationListener prayerLocationListener;
    // Prayer scheduling is automatic; ringtone selection is available from the in-app menu.
    private boolean prayerAutoInitStarted = false;
    private MediaPlayer prayerPreviewPlayer;
    private final ExecutorService audioExecutor = Executors.newSingleThreadExecutor();
    private static final String MEDIA_CHANNEL_ID = "quranhub_media_playback";
    private static final int MEDIA_NOTIFICATION_ID = 7301;
    private static final String ACTION_MEDIA_PLAY = "com.quranhub.app.MEDIA_PLAY";
    private static final String ACTION_MEDIA_PAUSE = "com.quranhub.app.MEDIA_PAUSE";
    private static final String ACTION_MEDIA_TOGGLE = "com.quranhub.app.MEDIA_TOGGLE";
    private static final String ACTION_MEDIA_PREVIOUS = "com.quranhub.app.MEDIA_PREVIOUS";
    private static final String ACTION_MEDIA_NEXT = "com.quranhub.app.MEDIA_NEXT";
    private static final String ACTION_MEDIA_STOP = "com.quranhub.app.MEDIA_STOP";
    private MediaSessionCompat mediaSession;
    private String mediaTitle = "QuranHub";
    private String mediaArtist = "Quran recitation";
    private long mediaDuration = 0;
    private long mediaPosition = 0;
    private int mediaPlaybackState = PlaybackStateCompat.STATE_NONE;
    private boolean webViewReady = false;
    private String pendingMediaAction = null;
    private boolean playbackKeepAliveActive = false;
    private BroadcastReceiver playbackCommandReceiver;

    private void startPlaybackKeepAlive() {
        if (playbackKeepAliveActive) return;
        Intent service = new Intent(this, PlaybackKeepAliveService.class);
        service.setAction(PlaybackKeepAliveService.ACTION_START);
        service.putExtra(PlaybackKeepAliveService.EXTRA_TITLE, mediaTitle);
        service.putExtra(PlaybackKeepAliveService.EXTRA_ARTIST, mediaArtist);
        if (mediaSession != null) service.putExtra(PlaybackKeepAliveService.EXTRA_SESSION_TOKEN, mediaSession.getSessionToken());
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(service);
            else startService(service);
            playbackKeepAliveActive = true;
            android.util.Log.i("QuranHub", "Background playback foreground service started");
        } catch (Exception error) {
            android.util.Log.e("QuranHub", "Could not start background playback service", error);
        }
    }

    private void stopPlaybackKeepAlive(boolean removeNotification) {
        if (!playbackKeepAliveActive) return;
        Intent service = new Intent(this, PlaybackKeepAliveService.class);
        service.setAction(removeNotification ? PlaybackKeepAliveService.ACTION_STOP : PlaybackKeepAliveService.ACTION_PAUSE);
        try { startService(service); }
        catch (Exception error) {
            android.util.Log.w("QuranHub", "Could not send playback service stop action", error);
            stopService(new Intent(this, PlaybackKeepAliveService.class));
        }
        playbackKeepAliveActive = false;
    }


    private void createMediaNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(MEDIA_CHANNEL_ID,
                "QuranHub playback", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Playback controls for Quran recitations");
            channel.setShowBadge(false);
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) manager.createNotificationChannel(channel);
        }
    }

    private PendingIntent mediaActionPendingIntent(String action, int requestCode) {
        String command = ACTION_MEDIA_PREVIOUS.equals(action) ? "previous" :
            ACTION_MEDIA_NEXT.equals(action) ? "next" :
            ACTION_MEDIA_PLAY.equals(action) ? "play" :
            ACTION_MEDIA_PAUSE.equals(action) ? "pause" : "toggle";
        return PlaybackCommandReceiver.pendingIntent(this, command, requestCode);
    }

    private void registerPlaybackCommandReceiver() {
        playbackCommandReceiver = new BroadcastReceiver() {
            @Override public void onReceive(Context context, Intent intent) {
                if (intent == null || !PlaybackCommandReceiver.ACTION_PLAYBACK_COMMAND.equals(intent.getAction())) return;
                dispatchMediaCommand(intent.getStringExtra(PlaybackCommandReceiver.EXTRA_COMMAND));
            }
        };
        IntentFilter filter = new IntentFilter(PlaybackCommandReceiver.ACTION_PLAYBACK_COMMAND);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(playbackCommandReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(playbackCommandReceiver, filter);
    }

    private void initializeMediaSession() {
        createMediaNotificationChannel();
        mediaSession = new MediaSessionCompat(this, "QuranHubPlayback");
        mediaSession.setFlags(MediaSessionCompat.FLAG_HANDLES_MEDIA_BUTTONS |
            MediaSessionCompat.FLAG_HANDLES_TRANSPORT_CONTROLS);
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        mediaSession.setSessionActivity(PendingIntent.getActivity(this, 7300, openIntent, flags));
        mediaSession.setCallback(new MediaSessionCompat.Callback() {
            @Override public void onPlay() { dispatchMediaCommand("play"); }
            @Override public void onPause() { dispatchMediaCommand("pause"); }
            @Override public void onSkipToPrevious() { dispatchMediaCommand("previous"); }
            @Override public void onSkipToNext() { dispatchMediaCommand("next"); }
            @Override public void onSeekTo(long position) { dispatchMediaCommand("seek:" + Math.max(0, position)); }
            @Override public void onStop() { dispatchMediaCommand("pause"); }
        });
    }

    private void dispatchMediaCommand(String command) {
        if (command == null || command.isEmpty()) return;
        if (!webViewReady || webView == null) {
            pendingMediaAction = command;
            return;
        }
        String script = "window.qhMediaCommand && window.qhMediaCommand(" + JSONObject.quote(command) + ")";
        runOnUiThread(() -> { if (webView != null) webView.evaluateJavascript(script, null); });
    }

    private void updateMediaPlayback(String title, String artist, long duration, long position, String state) {
        if (mediaSession == null) initializeMediaSession();
        mediaTitle = (title == null || title.trim().isEmpty()) ? "QuranHub" : title.trim();
        mediaArtist = (artist == null || artist.trim().isEmpty()) ? "Quran recitation" : artist.trim();
        mediaDuration = Math.max(0, duration);
        mediaPosition = Math.max(0, Math.min(position, mediaDuration > 0 ? mediaDuration : position));
        if ("playing".equals(state)) mediaPlaybackState = PlaybackStateCompat.STATE_PLAYING;
        else if ("buffering".equals(state)) mediaPlaybackState = PlaybackStateCompat.STATE_BUFFERING;
        else if ("stopped".equals(state)) mediaPlaybackState = PlaybackStateCompat.STATE_NONE;
        else mediaPlaybackState = PlaybackStateCompat.STATE_PAUSED;
        if (mediaPlaybackState == PlaybackStateCompat.STATE_PLAYING || mediaPlaybackState == PlaybackStateCompat.STATE_BUFFERING) {
            startPlaybackKeepAlive();
        } else {
            stopPlaybackKeepAlive(mediaPlaybackState == PlaybackStateCompat.STATE_NONE);
        }
        if (mediaPlaybackState == PlaybackStateCompat.STATE_NONE) {
            clearMediaPlaybackNotification();
            return;
        }
        MediaMetadataCompat metadata = new MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, mediaTitle)
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, mediaArtist)
            .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, "Quran recitation")
            .putString(MediaMetadataCompat.METADATA_KEY_GENRE, "Quran recitation")
            .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_TITLE, mediaTitle)
            .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_SUBTITLE, mediaArtist)
            .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, mediaDuration)
            .build();
        mediaSession.setMetadata(metadata);
        mediaSession.setQueueTitle("Quran recitation");
        long actions = PlaybackStateCompat.ACTION_PLAY | PlaybackStateCompat.ACTION_PAUSE |
            PlaybackStateCompat.ACTION_PLAY_PAUSE | PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS |
            PlaybackStateCompat.ACTION_SKIP_TO_NEXT | PlaybackStateCompat.ACTION_SEEK_TO |
            PlaybackStateCompat.ACTION_STOP;
        float speed = mediaPlaybackState == PlaybackStateCompat.STATE_PLAYING ? 1f : 0f;
        mediaSession.setPlaybackState(new PlaybackStateCompat.Builder()
            .setActions(actions).setState(mediaPlaybackState, mediaPosition, speed).build());
        mediaSession.setActive(true);
        showMediaPlaybackNotification();
    }

    private void showMediaPlaybackNotification() {
        if (mediaSession == null) return;
        boolean playing = mediaPlaybackState == PlaybackStateCompat.STATE_PLAYING;
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, MEDIA_CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_launcher)
            .setContentTitle(mediaTitle)
            .setContentText(mediaArtist)
            .setSubText("QuranHub")
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(true).setSilent(true).setOngoing(true)
            .setContentIntent(mediaSession.getController().getSessionActivity())
            .addAction(new NotificationCompat.Action(android.R.drawable.ic_media_previous,
                "Previous Surah", mediaActionPendingIntent(ACTION_MEDIA_PREVIOUS, 7302)))
            .addAction(new NotificationCompat.Action(playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                playing ? "Pause" : "Play", mediaActionPendingIntent(ACTION_MEDIA_TOGGLE, 7303)))
            .addAction(new NotificationCompat.Action(android.R.drawable.ic_media_next,
                "Next Surah", mediaActionPendingIntent(ACTION_MEDIA_NEXT, 7304)))
            .setStyle(new MediaStyle().setMediaSession(mediaSession.getSessionToken())
                .setShowActionsInCompactView(0, 1, 2));
        try {
            NotificationManagerCompat.from(this).notify(MEDIA_NOTIFICATION_ID, builder.build());
        } catch (SecurityException error) {
            android.util.Log.w("QuranHub", "Playback notification permission is unavailable", error);
        }
    }

    private void clearMediaPlaybackNotification() {
        stopPlaybackKeepAlive(true);
        if (mediaSession != null) {
            mediaSession.setPlaybackState(new PlaybackStateCompat.Builder()
                .setActions(PlaybackStateCompat.ACTION_PLAY)
                .setState(PlaybackStateCompat.STATE_NONE, 0, 0).build());
            mediaSession.setActive(false);
        }
        NotificationManagerCompat.from(this).cancel(MEDIA_NOTIFICATION_ID);
    }

    private void handleMediaIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (ACTION_MEDIA_PLAY.equals(action)) dispatchMediaCommand("play");
        else if (ACTION_MEDIA_PAUSE.equals(action)) dispatchMediaCommand("pause");
        else if (ACTION_MEDIA_TOGGLE.equals(action)) dispatchMediaCommand("toggle");
        else if (ACTION_MEDIA_PREVIOUS.equals(action)) dispatchMediaCommand("previous");
        else if (ACTION_MEDIA_NEXT.equals(action)) dispatchMediaCommand("next");
        else if (ACTION_MEDIA_STOP.equals(action)) dispatchMediaCommand("pause");
        if (action != null && action.startsWith("com.quranhub.app.MEDIA_")) intent.setAction(null);
    }

    private boolean isAllowedAudioHost(String host) {
        if (host == null) return false;
        String h = host.toLowerCase(java.util.Locale.US);
        // Quran.com chapter recitations can redirect to the Quranicaudio and
        // MP3Quran mirror hosts. Validate both the original and final HTTPS host.
        return h.equals("audio.qurancdn.com") || h.endsWith(".qurancdn.com") ||
            h.equals("verses.quran.com") || h.endsWith(".quran.com") ||
            h.equals("quran.foundation") || h.endsWith(".quran.foundation") ||
            h.equals("quranicaudio.com") || h.endsWith(".quranicaudio.com") ||
            h.equals("quranicaudio.net") || h.endsWith(".quranicaudio.net") ||
            h.equals("mp3quran.net") || h.endsWith(".mp3quran.net") ||
            h.equals("everyayah.com") || h.endsWith(".everyayah.com");
    }

    private WebResourceResponse interceptAppAsset(Uri uri) {
        return interceptAppAsset(uri, null);
    }

    private WebResourceResponse interceptAppAsset(Uri uri, java.util.Map<String, String> requestHeaders) {
        if (uri == null) return null;
        String path = uri.getPath();
        if (path == null || "/".equals(path)) path = "/index.html";
        if (path.startsWith("/offline-audio/")) {
            return serveOfflineAudio(path.substring("/offline-audio/".length()), requestHeaders);
        }
        if (webUpdateDirectory != null && path.startsWith("/") && !path.contains("..")) {
            try {
                File updated = new File(webUpdateDirectory, path.substring(1));
                String root = webUpdateDirectory.getCanonicalPath() + File.separator;
                if (updated.isFile() && updated.getCanonicalPath().startsWith(root)) {
                    String lower = path.toLowerCase();
                    String mime = lower.endsWith(".html") ? "text/html" :
                        lower.endsWith(".js") ? "application/javascript" :
                        lower.endsWith(".css") ? "text/css" :
                        lower.endsWith(".json") || lower.endsWith(".webmanifest") ? "application/json" :
                        lower.endsWith(".svg") ? "image/svg+xml" :
                        lower.endsWith(".png") ? "image/png" :
                        lower.endsWith(".jpg") || lower.endsWith(".jpeg") ? "image/jpeg" : "application/octet-stream";
                    String encoding = mime.startsWith("text/") || mime.contains("javascript") || mime.contains("json") || mime.contains("svg") ? "UTF-8" : null;
                    return new WebResourceResponse(mime, encoding, new java.io.FileInputStream(updated));
                }
            } catch (Exception ignored) { }
        }
        return assetLoader.shouldInterceptRequest(uri);
    }

    // Serve the saved MP3 with a standards-compliant single-byte-range response.
    // WebView's media demuxer seeks to the tail of MP3s to read metadata; returning
    // the requested interval with exact Content-Range/Length is required for it
    // to finish probing and then continue playback.
    private WebResourceResponse serveOfflineAudio(String fileName, java.util.Map<String, String> requestHeaders) {
        if (fileName == null || !fileName.matches("audio_[0-9]{1,3}_[0-9]{1,3}\\.(mp3|m4a)")) {
            return new WebResourceResponse("text/plain", "UTF-8", new java.io.ByteArrayInputStream(new byte[0]));
        }
        try {
            String base = fileName.substring(0, fileName.lastIndexOf('.'));
            File encrypted = new File(audioDirectory, base + ".qha");
            if (!isValidQha(encrypted)) throw new IllegalStateException("Encrypted offline audio is missing or invalid");
            File playable = decryptedAudioCache(encrypted, fileName);
            boolean m4a = fileName.endsWith(".m4a");
            if (m4a ? !OfflineAudioCompressor.isPlayableM4a(playable) : !isValidMp3(playable))
                throw new IllegalStateException("Decrypted offline audio failed validation");
            final long size = playable.length();
            String rangeHeader = null;
            if (requestHeaders != null) for (java.util.Map.Entry<String, String> entry : requestHeaders.entrySet()) {
                if ("Range".equalsIgnoreCase(entry.getKey())) { rangeHeader = entry.getValue(); break; }
            }
            long start = 0, end = size - 1;
            boolean partial = false;
            if (rangeHeader != null && rangeHeader.trim().matches("(?i)^bytes=\\d*-\\d*$")) {
                java.util.regex.Matcher matcher = java.util.regex.Pattern.compile("(?i)^bytes=(\\d*)-(\\d*)$").matcher(rangeHeader.trim());
                if (matcher.matches()) {
                    String first = matcher.group(1), last = matcher.group(2);
                    if (first.isEmpty()) {
                        long suffix = last.isEmpty() ? 0 : Long.parseLong(last);
                        if (suffix <= 0) return rangeNotSatisfiable(size);
                        start = Math.max(0, size - suffix);
                    } else {
                        start = Long.parseLong(first);
                        if (!last.isEmpty()) end = Math.min(size - 1, Long.parseLong(last));
                    }
                    if (start >= size || end < start) return rangeNotSatisfiable(size);
                    partial = true;
                }
            }
            long length = end - start + 1;
            String mime = m4a ? "audio/mp4" : "audio/mpeg";
            java.util.Map<String, String> headers = new java.util.HashMap<>();
            headers.put("Accept-Ranges", "bytes");
            headers.put("Cache-Control", "no-store");
            headers.put("Content-Type", mime);
            headers.put("Content-Length", String.valueOf(length));
            if (partial) headers.put("Content-Range", "bytes " + start + "-" + end + "/" + size);
            android.util.Log.i("QuranHubAudio", "Serving app-private " + (m4a ? "AAC" : "MP3") +
                " from AES-GCM storage: " + fileName + " bytes=" + size + " range=" + rangeHeader);
            InputStream body = partial ? openLimitedFileStream(playable, start, length) : new FileInputStream(playable);
            return new WebResourceResponse(mime, null, partial ? 206 : 200,
                partial ? "Partial Content" : "OK", headers, body);
        } catch (Exception error) {
            android.util.Log.e("QuranHubAudio", "Protected audio playback failed: " + fileName, error);
            return new WebResourceResponse("text/plain", "UTF-8", 500, "Protected Audio Retrieval Failed",
                java.util.Collections.singletonMap("Cache-Control", "no-store"),
                new java.io.ByteArrayInputStream(new byte[0]));
        }
    }

    private WebResourceResponse rangeNotSatisfiable(long size) {
        java.util.Map<String, String> headers = new java.util.HashMap<>();
        headers.put("Content-Range", "bytes */" + size);
        headers.put("Content-Length", "0");
        return new WebResourceResponse("audio/mpeg", null, 416, "Range Not Satisfiable",
            headers, new java.io.ByteArrayInputStream(new byte[0]));
    }

    private InputStream openLimitedFileStream(File file, long start, long length) throws Exception {
        FileInputStream input = new FileInputStream(file);
        long skipped = 0;
        while (skipped < start) {
            long count = input.skip(start - skipped);
            if (count <= 0) {
                if (input.read() == -1) { input.close(); throw new java.io.EOFException("Audio range exceeds file size"); }
                count = 1;
            }
            skipped += count;
        }
        return new java.io.FilterInputStream(input) {
            private long remaining = length;
            @Override public int read() throws java.io.IOException {
                if (remaining <= 0) return -1;
                int value = super.read();
                if (value >= 0) remaining--;
                return value;
            }
            @Override public int read(byte[] buffer, int offset, int count) throws java.io.IOException {
                if (remaining <= 0) return -1;
                int read = super.read(buffer, offset, (int) Math.min((long) count, remaining));
                if (read > 0) remaining -= read;
                return read;
            }
        };
    }

    private byte[] downloadHttpsBytes(String address) throws Exception {
        URL url = new URL(address);
        if (!"https".equalsIgnoreCase(url.getProtocol()) || !"raw.githubusercontent.com".equalsIgnoreCase(url.getHost()))
            throw new IllegalArgumentException("Untrusted update source");
        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        connection.setConnectTimeout(20000);
        connection.setReadTimeout(90000);
        connection.setInstanceFollowRedirects(false);
        connection.setUseCaches(false);
        connection.setRequestProperty("User-Agent", "QuranHub-Android-Updater");
        connection.setRequestProperty("Cache-Control", "no-cache, no-store, max-age=0");
        connection.setRequestProperty("Pragma", "no-cache");
        try {
            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) throw new IllegalStateException("Update server returned HTTP " + status);
            try (InputStream input = connection.getInputStream(); java.io.ByteArrayOutputStream output = new java.io.ByteArrayOutputStream()) {
                byte[] buffer = new byte[65536]; int count;
                while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                return output.toByteArray();
            }
        } finally { connection.disconnect(); }
    }

    private String sha256(byte[] bytes) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(bytes);
        StringBuilder result = new StringBuilder();
        for (byte value : digest) result.append(String.format(java.util.Locale.US, "%02x", value & 0xff));
        return result.toString();
    }

    private File safeUpdateFile(File base, String relative) throws Exception {
        if (relative == null || relative.isEmpty() || relative.startsWith("/") || relative.contains("..") || relative.contains("\\"))
            throw new IllegalArgumentException("Invalid update file path");
        File target = new File(base, relative);
        if (!target.getCanonicalPath().startsWith(base.getCanonicalPath() + File.separator))
            throw new IllegalArgumentException("Invalid update destination");
        File parent = target.getParentFile();
        if (parent != null && !parent.exists() && !parent.mkdirs()) throw new IllegalStateException("Cannot create update directory");
        return target;
    }

    private void deleteTree(File file) {
        if (file == null || !file.exists()) return;
        if (file.isDirectory()) { File[] children = file.listFiles(); if (children != null) for (File child : children) deleteTree(child); }
        file.delete();
    }

    private JSONObject fetchUpdateManifest() throws Exception {
        String manifestUrl = "https://raw.githubusercontent.com/Quranhub1/quranhub1.github.io/main/app-update.json?ts=" + System.currentTimeMillis();
        return new JSONObject(new String(downloadHttpsBytes(manifestUrl), java.nio.charset.StandardCharsets.UTF_8));
    }

    private void notifyUpdateCheck(boolean available, String version, String notes) {
        runOnUiThread(() -> {
            if (webView == null) return;
            JSONObject data = new JSONObject();
            try { data.put("available", available); data.put("version", version); data.put("notes", notes); } catch (Exception ignored) { }
            webView.evaluateJavascript("window.onNativeUpdateCheck && window.onNativeUpdateCheck(" + data.toString() + ")", null);
        });
    }

    private void notifyUpdateProgress(int completed, int total) {
        runOnUiThread(() -> { if (webView != null) webView.evaluateJavascript("window.onNativeUpdateProgress && window.onNativeUpdateProgress(" + completed + "," + total + ")", null); });
    }

    private void notifyUpdateInstalled(String version, String error) {
        runOnUiThread(() -> {
            if (webView == null) return;
            JSONObject data = new JSONObject();
            try { data.put("version", version); data.put("error", error); } catch (Exception ignored) { }
            webView.evaluateJavascript("window.onNativeUpdateInstalled && window.onNativeUpdateInstalled(" + data.toString() + ")", null);
        });
    }


    private static final String AUDIO_KEY_ALIAS = "QuranHubOfflineAudioKey";
    private static final byte[] QHA_MAGIC = new byte[]{'Q', 'H', 'A', '1'};

    private String audioFileNameForKey(String key) {
        return "audio_" + key.replace(':', '_') + ".qha";
    }

    private String audioPlaybackFileNameForKey(String key) {
        return "audio_" + key.replace(':', '_') + ("m4a".equals(audioFormatForKey(key)) ? ".m4a" : ".mp3");
    }

    private String detectAudioFormat(File clearAudio) throws Exception {
        if (OfflineAudioCompressor.isPlayableM4a(clearAudio)) return "m4a";
        if (isValidMp3(clearAudio)) return "mp3";
        throw new IllegalStateException("Decrypted audio is neither a valid M4A nor a valid MP3");
    }

    private synchronized String prepareDecryptedAudioForPlayback(String key, File encrypted) throws Exception {
        File cacheDir = new File(getCacheDir(), "offline-audio");
        if (!cacheDir.isDirectory() && !cacheDir.mkdirs()) throw new IllegalStateException("Cannot create private audio cache");
        File clear = File.createTempFile("quranhub_resolve_", ".audio", getCacheDir());
        File staged = null;
        try {
            OfflineAudioStore.decryptToFile(encrypted, clear);
            String format = detectAudioFormat(clear);
            String playbackName = "audio_" + key.replace(':', '_') + ("m4a".equals(format) ? ".m4a" : ".mp3");
            File cached = new File(cacheDir, playbackName);
            staged = File.createTempFile("quranhub_cache_", ".part", cacheDir);
            try (FileInputStream input = new FileInputStream(clear); FileOutputStream output = new FileOutputStream(staged)) {
                byte[] buffer = new byte[65536]; int count;
                while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                output.getFD().sync();
            }
            if (cached.exists() && !cached.delete()) throw new IllegalStateException("Cannot replace stale decrypted audio cache");
            if (!staged.renameTo(cached)) throw new IllegalStateException("Cannot finalize decrypted audio cache");
            staged = null;
            cached.setLastModified(encrypted.lastModified());
            File other = new File(cacheDir, "audio_" + key.replace(':', '_') + ("m4a".equals(format) ? ".mp3" : ".m4a"));
            if (other.exists()) other.delete();
            recordAudioFile(key, encrypted.getName(), encrypted.length(), format);
            android.util.Log.i("QuranHubAudio", "Authenticated offline audio: key=" + key + " format=" + format + " clearBytes=" + clear.length());
            return playbackName;
        } finally {
            clear.delete();
            if (staged != null) staged.delete();
        }
    }

    private synchronized File decryptedAudioCache(File encrypted, String playbackName) throws Exception {
        File cacheDir = new File(getCacheDir(), "offline-audio");
        if (!cacheDir.isDirectory() && !cacheDir.mkdirs()) throw new IllegalStateException("Cannot create private audio cache");
        File cached = new File(cacheDir, playbackName);
        boolean m4a = playbackName.toLowerCase(java.util.Locale.US).endsWith(".m4a");
        boolean cacheCurrent = cached.isFile() && cached.length() > 0 &&
            cached.lastModified() == encrypted.lastModified() &&
            (m4a ? OfflineAudioCompressor.isPlayableM4a(cached) : isValidMp3(cached));
        if (!cacheCurrent) {
            if (cached.exists() && !cached.delete()) throw new IllegalStateException("Cannot remove stale decrypted audio cache");
            OfflineAudioStore.decryptToFile(encrypted, cached);
            boolean valid = m4a ? OfflineAudioCompressor.isPlayableM4a(cached) : isValidMp3(cached);
            if (!valid) {
                cached.delete();
                throw new IllegalStateException("Authenticated decrypted audio failed format validation");
            }
            cached.setLastModified(encrypted.lastModified());
        }
        return cached;
    }

    private String audioFormatForKey(String key) {
        try {
            if (audioIndexFile != null && audioIndexFile.isFile()) {
                try (InputStream input = new FileInputStream(audioIndexFile);
                     java.io.ByteArrayOutputStream output = new java.io.ByteArrayOutputStream()) {
                    byte[] buffer = new byte[4096]; int count;
                    while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                    JSONObject entry = new JSONObject(new String(output.toByteArray(), java.nio.charset.StandardCharsets.UTF_8)).optJSONObject(key);
                    if (entry != null) return entry.optString("format", "mp3");
                }
            }
        } catch (Exception ignored) { }
        return "mp3";
    }

    private SecretKey getExistingAudioKey() throws Exception {
        return OfflineAudioStore.getOrCreateKey();
    }

    private boolean isValidQha(File file) {
        return OfflineAudioStore.isEncryptedFile(file);
    }

    // Validate the MP3 frame stream, not merely one sync word near the file
    // beginning. This rejects HTML/error bodies, truncated downloads and old
    // files whose first frame looked valid but whose remaining bytes were damaged.
    private String describeAudioPayload(File file) {
        if (file == null || !file.isFile()) return "missing-file";
        try (FileInputStream input = new FileInputStream(file)) {
            byte[] sample = new byte[16]; int count = input.read(sample);
            StringBuilder hex = new StringBuilder(); StringBuilder ascii = new StringBuilder();
            for (int i = 0; i < Math.max(0, count); i++) {
                if (i > 0) hex.append(' ');
                hex.append(String.format(java.util.Locale.US, "%02X", sample[i] & 0xff));
                int value = sample[i] & 0xff; ascii.append(value >= 32 && value <= 126 ? (char) value : '.');
            }
            return "bytes=" + file.length() + " signature=" + hex + " ascii=" + ascii;
        } catch (Exception error) { return "bytes=" + file.length() + " signature-read-error=" + error.getClass().getSimpleName(); }
    }

    // Validate MP3 with Android's platform extractor rather than assuming that
    // every byte after the ID3 tag is a contiguous sequence of bare MPEG frames.
    // Valid MP3 files may contain ID3v2 footer/tag variants, encoder metadata,
    // padding, and other legal metadata that a hand-written frame walker rejects.
    // MediaExtractor understands those container details and lets us verify that
    // the complete stream exposes a readable audio/mpeg track through EOF.
    private String validateMp3(File file) {
        if (file == null || !file.isFile()) return "file is missing";
        if (file.length() < 1024) return "file is smaller than 1024 bytes";

        MediaExtractor extractor = new MediaExtractor();
        try {
            extractor.setDataSource(file.getAbsolutePath());
            int trackCount = extractor.getTrackCount();
            int audioTrack = -1;
            String detectedMime = null;
            for (int i = 0; i < trackCount; i++) {
                MediaFormat format = extractor.getTrackFormat(i);
                if (!format.containsKey(MediaFormat.KEY_MIME)) continue;
                String mime = format.getString(MediaFormat.KEY_MIME);
                if (mime != null && mime.toLowerCase(java.util.Locale.US).startsWith("audio/mpeg")) {
                    audioTrack = i;
                    detectedMime = mime;
                    break;
                }
            }
            if (audioTrack < 0) return "no audio/mpeg track exposed by Android extractor (tracks=" + trackCount + ")";

            extractor.selectTrack(audioTrack);
            java.nio.ByteBuffer sampleBuffer = java.nio.ByteBuffer.allocate(256 * 1024);
            long previousSampleTimeUs = -1;
            long totalSampleBytes = 0;
            int sampleCount = 0;
            while (true) {
                long sampleTimeUs = extractor.getSampleTime();
                if (sampleTimeUs < 0) break;

                sampleBuffer.clear();
                int sampleBytes = extractor.readSampleData(sampleBuffer, 0);
                if (sampleBytes <= 0) {
                    return "audio/mpeg track contains an unreadable or empty sample at index " + sampleCount;
                }
                if (previousSampleTimeUs >= 0 && sampleTimeUs < previousSampleTimeUs) {
                    return "audio/mpeg sample timestamps move backwards at index " + sampleCount;
                }
                previousSampleTimeUs = sampleTimeUs;
                totalSampleBytes += sampleBytes;
                sampleCount++;
                if (sampleCount > 1000000) return "audio/mpeg sample count exceeded the safety limit";
                if (!extractor.advance()) break;
            }

            if (sampleCount < 3) return "audio/mpeg track contains only " + sampleCount + " readable samples";
            if (totalSampleBytes < 1024) return "audio/mpeg track contains too little readable media data";
            android.util.Log.d("QuranHubAudio", "MP3 validation passed: mime=" + detectedMime +
                " samples=" + sampleCount + " sampleBytes=" + totalSampleBytes);
            return null;
        } catch (Exception error) {
            String detail = error.getMessage();
            return "Android MediaExtractor rejected MP3: " + error.getClass().getSimpleName() +
                (detail == null || detail.trim().isEmpty() ? "" : " (" + detail + ")");
        } finally {
            try { extractor.release(); } catch (Exception ignored) { }
        }
    }

    private boolean isValidMp3(File file) {
        return validateMp3(file) == null;
    }

    // Migrate old shared-folder and legacy downloads only after encrypted storage verifies.
    private void migrateLegacyAudioFiles() {
        if (audioDirectory == null) return;
        if (!audioDirectory.isDirectory() && !audioDirectory.mkdirs()) {
            android.util.Log.e("QuranHub", "Could not create private offline audio directory");
            return;
        }
        File publicDirectory = new File(new File(Environment.getExternalStorageDirectory(), "QuranHub"), "offline-audio");
        migrateAudioDirectory(publicDirectory);
        migrateAudioDirectory(new File(getFilesDir(), "offline-audio"));
        File[] encryptedFiles = audioDirectory.listFiles((dir, name) -> name.matches("audio_[0-9]{1,3}_[0-9]{1,3}\\.qha"));
        if (encryptedFiles != null) for (File encrypted : encryptedFiles) {
            String key = encrypted.getName().substring(6, encrypted.getName().length() - 4).replace('_', ':');
            try {
                File check = File.createTempFile("quranhub_verify_", ".audio", getCacheDir());
                try {
                    OfflineAudioStore.decryptToFile(encrypted, check);
                    String format = detectAudioFormat(check);
                    recordAudioFile(key, encrypted.getName(), encrypted.length(), format);
                } finally { check.delete(); }
            } catch (Exception error) {
                android.util.Log.e("QuranHub", "Private audio validation failed: " + encrypted.getName(), error);
            }
        }
    }

    private void migrateAudioDirectory(File legacyDirectory) {
        if (legacyDirectory == null || !legacyDirectory.isDirectory()) return;
        File[] files = legacyDirectory.listFiles();
        if (files == null) return;
        for (File old : files) {
            String name = old.getName();
            if (!name.matches("audio_[0-9]{1,3}_[0-9]{1,3}\\.(mp3|qha)")) continue;
            String key = name.substring(6, name.lastIndexOf('.')).replace('_', ':');
            File destination = new File(audioDirectory, audioFileNameForKey(key));
            try {
                if (name.endsWith(".qha")) {
                    if (!destination.exists()) {
                        File temporary = File.createTempFile("quranhub_move_", ".part", audioDirectory);
                        try (InputStream input = new FileInputStream(old); FileOutputStream output = new FileOutputStream(temporary)) {
                            byte[] buffer = new byte[65536]; int count;
                            while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                            output.getFD().sync();
                        }
                        if (!isValidQha(temporary) || !temporary.renameTo(destination)) throw new IllegalStateException("Could not migrate encrypted audio");
                        temporary.delete();
                    }
                    File check = File.createTempFile("quranhub_verify_", ".audio", getCacheDir());
                    String format;
                    try {
                        OfflineAudioStore.decryptToFile(destination, check);
                        format = detectAudioFormat(check);
                    } finally { check.delete(); }
                    recordAudioFile(key, destination.getName(), destination.length(), format);
                    if (!old.equals(destination) && old.exists() && !old.delete())
                        android.util.Log.w("QuranHub", "Verified encrypted migration remains in legacy folder: " + old.getName());
                } else {
                    if (!isValidMp3(old)) continue;
                    File compressed = File.createTempFile("quranhub_compress_", ".m4a", getCacheDir());
                    String format = "mp3";
                    try {
                        File source = old;
                        if (OfflineAudioCompressor.compressMp3ToM4a(old, compressed)) {
                            source = compressed;
                            format = "m4a";
                        }
                        if (!destination.exists()) {
                            File encryptedTemp = File.createTempFile("quranhub_encrypt_", ".part", audioDirectory);
                            try {
                                OfflineAudioStore.encrypt(source, encryptedTemp);
                                if (!isValidQha(encryptedTemp) || !encryptedTemp.renameTo(destination))
                                    throw new IllegalStateException("Encrypted migration file could not be finalized");
                            } finally { encryptedTemp.delete(); }
                        }
                        File verify = File.createTempFile("quranhub_migration_verify_", ".audio", getCacheDir());
                        try {
                            OfflineAudioStore.decryptToFile(destination, verify);
                            if (OfflineAudioCompressor.isPlayableM4a(verify)) format = "m4a";
                            else if (isValidMp3(verify)) format = "mp3";
                            else throw new IllegalStateException("Migrated audio payload failed verification");
                        } finally { verify.delete(); }
                        recordAudioFile(key, destination.getName(), destination.length(), format);
                        if (!old.delete()) android.util.Log.w("QuranHub", "Encrypted audio migrated but legacy copy remains: " + old);
                    } finally { compressed.delete(); }
                }
            } catch (Exception error) {
                android.util.Log.e("QuranHub", "Could not securely migrate " + old.getName(), error);
            }
        }
    }

    private synchronized void recordAudioFile(String key, String fileName, long bytes) throws Exception {
        recordAudioFile(key, fileName, bytes, "mp3");
    }

    private synchronized void recordAudioFile(String key, String fileName, long bytes, String format) throws Exception {
        JSONObject index = new JSONObject();
        if (audioIndexFile != null && audioIndexFile.isFile()) {
            try (InputStream input = new java.io.FileInputStream(audioIndexFile);
                 java.io.ByteArrayOutputStream output = new java.io.ByteArrayOutputStream()) {
                byte[] buffer = new byte[4096]; int count;
                while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                index = new JSONObject(new String(output.toByteArray(), java.nio.charset.StandardCharsets.UTF_8));
            } catch (Exception ignored) { index = new JSONObject(); }
        }
        JSONObject entry = new JSONObject();
        entry.put("file", fileName);
        entry.put("bytes", bytes);
        entry.put("savedAt", System.currentTimeMillis());
        entry.put("format", "m4a".equals(format) ? "m4a" : "mp3");
        index.put(key, entry);
        writeAudioIndexAtomically(index);
    }

    private void writeAudioIndexAtomically(JSONObject index) throws Exception {
        if (audioIndexFile == null) throw new IllegalStateException("Audio index location is unavailable");
        AtomicFile atomic = new AtomicFile(audioIndexFile);
        FileOutputStream output = null;
        try {
            output = atomic.startWrite();
            output.write(index.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
            output.getFD().sync();
            atomic.finishWrite(output);
        } catch (Exception error) {
            if (output != null) atomic.failWrite(output);
            throw error;
        }
    }

    private synchronized JSONObject inspectAudioLibrary() {
        JSONObject report = new JSONObject();
        int valid = 0, corrupt = 0, unindexed = 0, temporary = 0;
        long bytes = 0;
        JSONArray files = new JSONArray();
        try {
            JSONObject index = new JSONObject();
            if (audioIndexFile != null && audioIndexFile.isFile()) {
                try (InputStream input = new FileInputStream(audioIndexFile);
                     java.io.ByteArrayOutputStream output = new java.io.ByteArrayOutputStream()) {
                    byte[] buffer = new byte[4096]; int count;
                    while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                    index = new JSONObject(new String(output.toByteArray(), java.nio.charset.StandardCharsets.UTF_8));
                }
            }
            File[] entries = audioDirectory == null ? null : audioDirectory.listFiles();
            if (entries != null) for (File file : entries) {
                String name = file.getName();
                if (name.endsWith(".part") || name.startsWith("quranhub_audio_")) { temporary++; continue; }
                if (!name.matches("audio_[0-9]{1,3}_[0-9]{1,3}\\.qha")) continue;
                bytes += file.length();
                String key = name.substring(6, name.length() - 4).replace('_', ':');
                boolean validFile = isValidQha(file);
                if (validFile) valid++; else corrupt++;
                JSONObject item = new JSONObject();
                item.put("key", key);
                item.put("file", name);
                item.put("bytes", file.length());
                item.put("valid", validFile);
                files.put(item);
                JSONObject indexed = index.optJSONObject(key);
                if (indexed == null || !name.equals(indexed.optString("file", ""))) unindexed++;
            }
            report.put("directory", audioDirectory == null ? "" : audioDirectory.getAbsolutePath());
            report.put("directoryExists", audioDirectory != null && audioDirectory.isDirectory());
            report.put("indexExists", audioIndexFile != null && audioIndexFile.isFile());
            report.put("savedFiles", valid + corrupt);
            report.put("verifiedFiles", valid);
            report.put("corruptFiles", corrupt);
            report.put("unindexedFiles", unindexed);
            report.put("temporaryFiles", temporary);
            report.put("totalBytes", bytes);
            report.put("files", files);
            report.put("status", corrupt == 0 && unindexed == 0 ? "healthy" : "attention");
        } catch (Exception error) {
            try { report.put("status", "error"); report.put("error", error.getMessage()); } catch (Exception ignored) { }
        }
        return report;
    }

    private synchronized JSONObject rebuildAudioIndex() {
        JSONObject result = new JSONObject();
        try {
            if (audioDirectory == null || !audioDirectory.isDirectory())
                throw new IllegalStateException("Offline audio directory is unavailable");
            JSONObject rebuilt = new JSONObject();
            File[] entries = audioDirectory.listFiles();
            if (entries != null) for (File file : entries) {
                String name = file.getName();
                if (!name.matches("audio_[0-9]{1,3}_[0-9]{1,3}\\.qha") || !isValidQha(file)) continue;
                String key = name.substring(6, name.length() - 4).replace('_', ':');
                String format;
                File clear = File.createTempFile("quranhub_index_", ".audio", getCacheDir());
                try {
                    OfflineAudioStore.decryptToFile(file, clear);
                    format = detectAudioFormat(clear);
                } finally { clear.delete(); }
                JSONObject entry = new JSONObject();
                entry.put("file", name);
                entry.put("bytes", file.length());
                entry.put("savedAt", file.lastModified());
                entry.put("format", format);
                rebuilt.put(key, entry);
            }
            writeAudioIndexAtomically(rebuilt);
            result.put("success", true);
            result.put("indexedFiles", rebuilt.length());
        } catch (Exception error) {
            try { result.put("success", false); result.put("error", error.getMessage()); } catch (Exception ignored) { }
        }
        return result;
    }

    private synchronized JSONObject testSavedAudio(String key) {
        JSONObject result = new JSONObject();
        File clear = null;
        try {
            if (key == null || !key.matches("[0-9]{1,3}:[0-9]{1,3}"))
                throw new IllegalArgumentException("Invalid Surah/reciter key");
            File encrypted = new File(audioDirectory, indexedAudioFileName(key));
            if (!isValidQha(encrypted)) throw new IllegalStateException("Encrypted offline audio is missing or invalid");
            clear = File.createTempFile("quranhub_audio_test_", ".audio", getCacheDir());
            OfflineAudioStore.decryptToFile(encrypted, clear);
            String format = detectAudioFormat(clear);
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            long readBytes = 0;
            try (InputStream input = new FileInputStream(clear)) {
                byte[] buffer = new byte[65536]; int count;
                while ((count = input.read(buffer)) != -1) { digest.update(buffer, 0, count); readBytes += count; }
            }
            StringBuilder checksum = new StringBuilder();
            for (byte value : digest.digest()) checksum.append(String.format(java.util.Locale.US, "%02x", value & 0xff));
            result.put("success", true);
            result.put("key", key);
            result.put("file", encrypted.getName());
            result.put("format", format);
            result.put("bytes", encrypted.length());
            result.put("decryptedBytes", readBytes);
            result.put("sha256", checksum.toString());
            result.put("message", "AES-GCM authentication and audio validation passed");
        } catch (Exception error) {
            try { result.put("success", false); result.put("key", key == null ? "" : key); result.put("error", error.getMessage()); } catch (Exception ignored) { }
        } finally { if (clear != null) clear.delete(); }
        return result;
    }

    private String indexedAudioFileName(String key) {
        if (audioIndexFile != null && audioIndexFile.isFile()) {
            try (InputStream input = new FileInputStream(audioIndexFile);
                 java.io.ByteArrayOutputStream output = new java.io.ByteArrayOutputStream()) {
                byte[] buffer = new byte[4096]; int count;
                while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                JSONObject entry = new JSONObject(new String(output.toByteArray(), java.nio.charset.StandardCharsets.UTF_8)).optJSONObject(key);
                if (entry != null) {
                    String fileName = entry.optString("file", "");
                    // A key must never be allowed to resolve to another Surah/reciter's encrypted file.
                    if (audioFileNameForKey(key).equals(fileName)) return fileName;
                }
            } catch (Exception ignored) { }
        }
        return audioFileNameForKey(key);
    }

    private WebViewAssetLoader.PathHandler createOfflineAudioPathHandler() {
        return path -> serveOfflineAudio(path, null);
    }

    private void notifyPrayerReminderStatus(boolean enabled, String message) {
        runOnUiThread(() -> {
            if (webView != null) webView.evaluateJavascript(
                "window.onPrayerReminderStatus && window.onPrayerReminderStatus(" +
                enabled + "," + JSONObject.quote(message == null ? "" : message) + ")", null);
        });
    }

    private void startPrayerRingtonePreview(String id) {
        stopPrayerRingtonePreviewInternal();
        int resource = PrayerAlarmReceiver.ringtoneResource(this, id);
        if (resource == 0) {
            android.util.Log.e("QuranHubPrayer", "Prayer ringtone preview resource missing: " + id);
            return;
        }
        try {
            MediaPlayer player = MediaPlayer.create(this, resource);
            if (player == null) throw new IllegalStateException("MediaPlayer could not open ringtone resource");
            player.setAudioAttributes(new android.media.AudioAttributes.Builder()
                .setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(android.media.AudioAttributes.CONTENT_TYPE_MUSIC).build());
            prayerPreviewPlayer = player;
            player.setOnCompletionListener(completed -> {
                completed.release();
                if (prayerPreviewPlayer == completed) prayerPreviewPlayer = null;
            });
            player.setOnErrorListener((failed, what, extra) -> {
                failed.release();
                if (prayerPreviewPlayer == failed) prayerPreviewPlayer = null;
                android.util.Log.e("QuranHubPrayer", "Prayer ringtone preview failed: " + id + " what=" + what + " extra=" + extra);
                return true;
            });
            player.start();
        } catch (Exception error) {
            stopPrayerRingtonePreviewInternal();
            android.util.Log.e("QuranHubPrayer", "Could not preview prayer ringtone: " + id, error);
        }
    }

    private void stopPrayerRingtonePreviewInternal() {
        MediaPlayer player = prayerPreviewPlayer;
        prayerPreviewPlayer = null;
        if (player != null) {
            try { if (player.isPlaying()) player.stop(); } catch (Exception ignored) {}
            try { player.release(); } catch (Exception ignored) {}
        }
    }

    private void requestPrayerLocation() {
        // Create notification channels while the app is foregrounded so Android can surface its system permission prompt.
        PrayerAlarmReceiver.ensureNotificationChannels(this);
        if (Build.VERSION.SDK_INT >= 23 &&
            (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED &&
             checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED)) {
            requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION},
                PRAYER_LOCATION_PERMISSION_REQUEST);
            return;
        }
        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, PRAYER_NOTIFICATION_PERMISSION_REQUEST);
        }
        enablePrayerRemindersWithLocation();
    }

    private void enablePrayerRemindersWithLocation() {
        try {
            LocationManager manager = (LocationManager) getSystemService(LOCATION_SERVICE);
            if (manager == null) { notifyPrayerReminderStatus(false, "Location service is unavailable."); return; }
            Location best = null;
            for (String provider : manager.getProviders(true)) {
                Location candidate = manager.getLastKnownLocation(provider);
                if (candidate != null && (best == null || candidate.getTime() > best.getTime())) best = candidate;
            }
            if (best != null && System.currentTimeMillis() - best.getTime() <= 12L * 60L * 60L * 1000L) {
                PrayerReminderScheduler.saveLocation(this, best.getLatitude(), best.getLongitude());
                notifyPrayerReminderStatus(true, NotificationManagerCompat.from(this).areNotificationsEnabled() ? "Prayer times calculated for your current location." : "Prayer times are set, but notifications are blocked in Android settings.");
                return;
            }
            if (prayerLocationListener != null) {
                try { manager.removeUpdates(prayerLocationListener); } catch (Exception ignored) {}
            }
            prayerLocationListener = new LocationListener() {
                @Override public void onLocationChanged(Location location) {
                    try { manager.removeUpdates(this); } catch (Exception ignored) {}
                    prayerLocationListener = null;
                    PrayerReminderScheduler.saveLocation(MainActivity.this, location.getLatitude(), location.getLongitude());
                    notifyPrayerReminderStatus(true, NotificationManagerCompat.from(MainActivity.this).areNotificationsEnabled() ? "Prayer times calculated for your current location." : "Prayer times are set, but notifications are blocked in Android settings.");
                }
                @Override public void onProviderDisabled(String provider) {}
                @Override public void onProviderEnabled(String provider) {}
                @Deprecated @Override public void onStatusChanged(String provider, int status, Bundle extras) {}
            };
            boolean requested = false;
            for (String provider : manager.getProviders(true)) {
                try {
                    manager.requestLocationUpdates(provider, 0L, 0f, prayerLocationListener, Looper.getMainLooper());
                    requested = true;
                } catch (IllegalArgumentException ignored) {}
            }
            if (!requested) notifyPrayerReminderStatus(false, "Turn on phone location services and try again.");
            else notifyPrayerReminderStatus(false, "Getting your location…");
        } catch (SecurityException error) {
            notifyPrayerReminderStatus(false, "Location permission is required.");
        } catch (Exception error) {
            notifyPrayerReminderStatus(false, "Could not obtain your location. Check Location settings.");
        }
    }

    private final class QuranHubBridge {
        @JavascriptInterface
        public void setPlaybackInfo(String title, String artist, long durationMs, long positionMs, String state) {
            runOnUiThread(() -> updateMediaPlayback(title, artist, durationMs, positionMs, state));
        }
        @JavascriptInterface
        public void clearPlaybackNotification() {
            runOnUiThread(() -> clearMediaPlaybackNotification());
        }
        @JavascriptInterface
        public String getAudioUrl(String key) {
            if (key == null || !key.matches("[0-9]{1,3}:[0-9]{1,3}") || audioDirectory == null) return null;
            File saved = new File(audioDirectory, indexedAudioFileName(key));
            if (!isValidQha(saved)) {
                android.util.Log.i("QuranHubAudio", "Offline cache miss or invalid encrypted file: key=" + key + " indexedFile=" + saved.getName());
                return null;
            }
            try {
                String playbackName = prepareDecryptedAudioForPlayback(key, saved);
                return HOME.substring(0, HOME.lastIndexOf('/')) + "/offline-audio/" + playbackName;
            } catch (Exception error) {
                android.util.Log.e("QuranHubAudio", "Offline audio authentication/retrieval failed; allowing network recovery: key=" + key, error);
                return null;
            }
        }

        @JavascriptInterface
        public String getAudioLibraryJson() {
            JSONArray saved = new JSONArray();
            synchronized (MainActivity.this) {
                if (audioIndexFile == null || !audioIndexFile.isFile() || audioDirectory == null) return saved.toString();
                try (InputStream input = new java.io.FileInputStream(audioIndexFile);
                     java.io.ByteArrayOutputStream output = new java.io.ByteArrayOutputStream()) {
                    byte[] buffer = new byte[4096];
                    int count;
                    while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                    JSONObject index = new JSONObject(new String(output.toByteArray(), java.nio.charset.StandardCharsets.UTF_8));
                    java.util.Iterator<String> keys = index.keys();
                    while (keys.hasNext()) {
                        String key = keys.next();
                        if (!key.matches("[0-9]{1,3}:[0-9]{1,3}")) continue;
                        JSONObject entry = index.optJSONObject(key);
                        if (entry == null) continue;
                        String fileName = entry.optString("file", "");
                        if (!fileName.matches("audio_[0-9]{1,3}_[0-9]{1,3}\\.qha")) continue;
                        File audio = new File(audioDirectory, fileName);
                        if (!isValidQha(audio)) continue;
                        JSONObject item = new JSONObject();
                        item.put("key", key);
                        item.put("bytes", audio.length());
                        item.put("savedAt", entry.optLong("savedAt", 0));
                        saved.put(item);
                    }
                } catch (Exception error) {
                    android.util.Log.e("QuranHub", "Could not read offline audio library", error);
                }
            }
            return saved.toString();
        }

        @JavascriptInterface
        public boolean deleteAudio(String key) {
            if (key == null || !key.matches("[0-9]{1,3}:[0-9]{1,3}")) return false;
            synchronized (MainActivity.this) {
                if (audioDirectory == null || audioIndexFile == null) return false;
                String fileName = indexedAudioFileName(key);
                if (!fileName.matches("audio_[0-9]{1,3}_[0-9]{1,3}\\.qha")) return false;
                File audio = new File(audioDirectory, fileName);
                if (audio.exists() && !audio.delete()) return false;
                File cached = new File(new File(getCacheDir(), "offline-audio"), audioPlaybackFileNameForKey(key));
                if (cached.exists()) cached.delete();
                try {
                    JSONObject index = new JSONObject();
                    if (audioIndexFile.isFile()) {
                        try (InputStream input = new java.io.FileInputStream(audioIndexFile);
                             java.io.ByteArrayOutputStream output = new java.io.ByteArrayOutputStream()) {
                            byte[] buffer = new byte[4096];
                            int count;
                            while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                            index = new JSONObject(new String(output.toByteArray(), java.nio.charset.StandardCharsets.UTF_8));
                        }
                    }
                    index.remove(key);
                    writeAudioIndexAtomically(index);
                    return true;
                } catch (Exception error) {
                    android.util.Log.e("QuranHub", "Could not remove offline audio index entry", error);
                    return false;
                }
            }
        }

        @JavascriptInterface
        public void downloadAudio(String audioUrl, String key) {
            if (audioUrl == null || key == null || !key.matches("[0-9]{1,3}:[0-9]{1,3}")) {
                notifyAudioFailure(key, "Invalid audio request");
                return;
            }
            audioExecutor.execute(() -> {
                HttpURLConnection connection = null;
                File downloaded = null;
                File compressed = null;
                File encryptedTemp = null;
                try {
                    URL url = new URL(audioUrl);
                    android.util.Log.i("QuranHubAudio", "Download start: key=" + key + " host=" + url.getHost() + " path=" + url.getPath());
                    if (!"https".equalsIgnoreCase(url.getProtocol()) || !isAllowedAudioHost(url.getHost()))
                        throw new IllegalArgumentException("Audio host is not approved");
                    if (audioDirectory == null || (!audioDirectory.isDirectory() && !audioDirectory.mkdirs()))
                        throw new IllegalStateException("Cannot access QuranHub private offline storage");
                    String encryptedName = audioFileNameForKey(key);
                    File destination = new File(audioDirectory, encryptedName);
                    if (isValidQha(destination)) {
                        try {
                            String playbackName = prepareDecryptedAudioForPlayback(key, destination);
                            notifyAudioSaved(key, playbackName);
                            return;
                        } catch (Exception invalidExisting) {
                            android.util.Log.e("QuranHubAudio", "Existing encrypted file failed authentication or format detection; downloading a replacement: key=" + key, invalidExisting);
                        }
                    }
                    connection = (HttpURLConnection) url.openConnection();
                    connection.setConnectTimeout(20000);
                    connection.setReadTimeout(60000);
                    connection.setInstanceFollowRedirects(true);
                    connection.setRequestProperty("User-Agent", "QuranHub Android");
                    connection.setRequestProperty("Accept", "audio/mpeg,audio/*;q=0.9,application/octet-stream;q=0.8");
                    connection.setRequestProperty("Accept-Encoding", "identity");
                    connection.setUseCaches(false);
                    int status = connection.getResponseCode();
                    android.util.Log.i("QuranHubAudio", "HTTP response: key=" + key + " status=" + status + " finalHost=" + connection.getURL().getHost() + " contentType=" + connection.getContentType() + " contentLength=" + connection.getContentLengthLong() + " contentEncoding=" + connection.getContentEncoding());
                    if (status != HttpURLConnection.HTTP_OK)
                        throw new IllegalStateException("Audio server returned HTTP " + status + " (expected 200)");
                    if (!isAllowedAudioHost(connection.getURL().getHost()))
                        throw new IllegalStateException("Audio server redirected to unsupported host");
                    String contentType = connection.getContentType();
                    if (contentType != null && !(contentType.toLowerCase(java.util.Locale.US).startsWith("audio/") ||
                        contentType.toLowerCase(java.util.Locale.US).contains("octet-stream") ||
                        contentType.toLowerCase(java.util.Locale.US).contains("application/mp3")))
                        throw new IllegalStateException("Audio server returned non-audio content: " + contentType);
                    long total = connection.getContentLengthLong();
                    downloaded = File.createTempFile("quranhub_download_", ".mp3", getCacheDir());
                    long loaded = 0;
                    try (InputStream input = connection.getInputStream(); FileOutputStream output = new FileOutputStream(downloaded)) {
                        byte[] buffer = new byte[65536]; int count;
                        while ((count = input.read(buffer)) != -1) {
                            output.write(buffer, 0, count);
                            loaded += count;
                            if (loaded % (512 * 1024) < count)
                                notifyAudioProgress(key, loaded, total > Integer.MAX_VALUE ? Integer.MAX_VALUE : (int) total);
                        }
                        output.getFD().sync();
                    }
                    String mp3ValidationError = validateMp3(downloaded);
                    boolean mp3Valid = mp3ValidationError == null;
                    android.util.Log.i("QuranHubAudio", "Download body received: key=" + key + " bytesRead=" + loaded +
                        " expectedBytes=" + total + " mp3Valid=" + mp3Valid +
                        (mp3Valid ? "" : " validationError=" + mp3ValidationError) + " " + describeAudioPayload(downloaded));
                    if (loaded < 1024 || (total > 0 && loaded != total) || !mp3Valid)
                        throw new IllegalStateException("Downloaded MP3 failed completeness or media validation; bytes=" + loaded +
                            "; expected=" + total + "; validation=" + (mp3ValidationError == null ? "none" : mp3ValidationError) +
                            "; signature=" + describeAudioPayload(downloaded));

                    File storageSource = downloaded;
                    String format = "mp3";
                    compressed = File.createTempFile("quranhub_aac_", ".m4a", getCacheDir());
                    if (OfflineAudioCompressor.compressMp3ToM4a(downloaded, compressed)) {
                        storageSource = compressed;
                        format = "m4a";
                        android.util.Log.i("QuranHubAudio", "AAC compression reduced " + downloaded.length() + " bytes to " + compressed.length());
                    } else {
                        android.util.Log.i("QuranHubAudio", "AAC compression unavailable or not smaller; retaining MP3 source");
                    }
                    android.util.Log.i("QuranHubAudio", "Storage format selected: key=" + key + " format=" + format + " sourceBytes=" + storageSource.length());
                    encryptedTemp = File.createTempFile("quranhub_encrypt_", ".part", audioDirectory);
                    OfflineAudioStore.encrypt(storageSource, encryptedTemp);
                    if (!isValidQha(encryptedTemp)) throw new IllegalStateException("Encrypted audio validation failed");

                    File verified = File.createTempFile("quranhub_verify_", format.equals("m4a") ? ".m4a" : ".mp3", getCacheDir());
                    try {
                        OfflineAudioStore.decryptToFile(encryptedTemp, verified);
                        boolean valid = format.equals("m4a") ? OfflineAudioCompressor.isPlayableM4a(verified) : isValidMp3(verified);
                        if (!valid) throw new IllegalStateException("Encrypted audio could not be verified after decryption");
                    } finally { verified.delete(); }

                    File backup = null;
                    if (destination.exists()) {
                        backup = new File(audioDirectory, encryptedName + ".old");
                        if (backup.exists()) backup.delete();
                        if (!destination.renameTo(backup)) throw new IllegalStateException("Could not preserve the previous offline audio file");
                    }
                    if (!encryptedTemp.renameTo(destination)) {
                        if (backup != null && backup.exists()) backup.renameTo(destination);
                        throw new IllegalStateException("Could not finalize encrypted offline audio");
                    }
                    encryptedTemp = null;
                    File decryptedCacheDir = new File(getCacheDir(), "offline-audio");
                    String cacheStem = "audio_" + key.replace(':', '_');
                    File staleMp3Cache = new File(decryptedCacheDir, cacheStem + ".mp3");
                    File staleM4aCache = new File(decryptedCacheDir, cacheStem + ".m4a");
                    if (staleMp3Cache.exists()) staleMp3Cache.delete();
                    if (staleM4aCache.exists()) staleM4aCache.delete();
                    recordAudioFile(key, encryptedName, destination.length(), format);
                    if (backup != null) backup.delete();
                    android.util.Log.i("QuranHubAudio", "Download stored successfully: key=" + key + " encryptedBytes=" + destination.length() + " playbackFile=" + audioPlaybackFileNameForKey(key));
                    notifyAudioSaved(key, audioPlaybackFileNameForKey(key));
                } catch (Exception error) {
                    android.util.Log.e("QuranHubAudio", "Download failed: key=" + key + " reason=" + (error.getMessage() == null ? error.getClass().getSimpleName() : error.getMessage()), error);
                    notifyAudioFailure(key, error.getMessage() == null ? "Protected audio download failed" : error.getMessage());
                } finally {
                    if (downloaded != null) downloaded.delete();
                    if (compressed != null) compressed.delete();
                    if (encryptedTemp != null) encryptedTemp.delete();
                    if (connection != null) connection.disconnect();
                }
            });
        }

        @JavascriptInterface
        public String getPrayerRingtoneSelection() {
            return PrayerAlarmReceiver.getSelectedRingtoneId(MainActivity.this);
        }

        @JavascriptInterface
        public boolean setPrayerRingtoneSelection(String id) {
            return PrayerAlarmReceiver.setSelectedRingtoneId(MainActivity.this, id);
        }

        @JavascriptInterface
        public void previewPrayerRingtone(String id) {
            runOnUiThread(() -> startPrayerRingtonePreview(id));
        }

        @JavascriptInterface
        public void stopPrayerRingtonePreview() {
            runOnUiThread(() -> stopPrayerRingtonePreviewInternal());
        }

        @JavascriptInterface
        public String getAudioDiagnosticsJson() {
            return inspectAudioLibrary().toString();
        }

        @JavascriptInterface
        public String repairAudioIndex() {
            return rebuildAudioIndex().toString();
        }

        @JavascriptInterface
        public String testSavedAudio(String key) {
            return MainActivity.this.testSavedAudio(key).toString();
        }

        @JavascriptInterface
        public void checkForUpdates() {
            audioExecutor.execute(() -> {
                try {
                    JSONObject manifest = fetchUpdateManifest();
                    String remoteVersion = manifest.getString("version");
                    String installed = getSharedPreferences("quranhub_updates", MODE_PRIVATE).getString("web_version", "1.3.2");
                    String[] a = remoteVersion.split("\\."); String[] b = installed.split("\\.");
                    int comparison = 0;
                    for (int i = 0; i < Math.max(a.length, b.length); i++) {
                        int av = i < a.length ? Integer.parseInt(a[i]) : 0;
                        int bv = i < b.length ? Integer.parseInt(b[i]) : 0;
                        if (av != bv) { comparison = av < bv ? -1 : 1; break; }
                    }
                    notifyUpdateCheck(comparison > 0, remoteVersion, manifest.optString("notes", ""));
                } catch (Exception ignored) { }
            });
        }

        @JavascriptInterface
        public void downloadUpdate() {
            audioExecutor.execute(() -> {
                String version = "";
                File staging = new File(getFilesDir(), "web-update-staging");
                File backup = new File(getFilesDir(), "web-update-backup");
                try {
                    JSONObject manifest = fetchUpdateManifest();
                    version = manifest.getString("version");
                    JSONArray files = manifest.getJSONArray("files");
                    if (files.length() == 0 || files.length() > 40) throw new IllegalStateException("Invalid update package");
                    deleteTree(staging);
                    if (!staging.mkdirs()) throw new IllegalStateException("Cannot prepare update");
                    for (int i = 0; i < files.length(); i++) {
                        JSONObject item = files.getJSONObject(i);
                        String relative = item.getString("path");
                        String expected = item.getString("sha256");
                        if (!expected.matches("[a-fA-F0-9]{64}")) throw new IllegalArgumentException("Invalid update checksum");
                        String assetUrl = "https://raw.githubusercontent.com/Quranhub1/quranhub1.github.io/main/" + relative + "?v=" + version;
                        byte[] content = downloadHttpsBytes(assetUrl);
                        String actual = sha256(content);
                        if (!actual.equalsIgnoreCase(expected)) {
                            throw new IllegalStateException("Update verification failed for " + relative
                                + " (version " + version + ", expected " + expected + ", received " + actual
                                + ", bytes " + content.length + "). Retry after refreshing the update manifest.");
                        }
                        try (FileOutputStream output = new FileOutputStream(safeUpdateFile(staging, relative))) {
                            output.write(content); output.getFD().sync();
                        }
                        notifyUpdateProgress(i + 1, files.length());
                    }
                    deleteTree(backup);
                    if (webUpdateDirectory.exists() && !webUpdateDirectory.renameTo(backup)) throw new IllegalStateException("Could not prepare installed files");
                    if (!staging.renameTo(webUpdateDirectory)) {
                        if (backup.exists()) backup.renameTo(webUpdateDirectory);
                        throw new IllegalStateException("Could not activate update");
                    }
                    deleteTree(backup);
                    getSharedPreferences("quranhub_updates", MODE_PRIVATE).edit().putString("web_version", version).apply();
                    notifyUpdateInstalled(version, "");
                } catch (Exception error) {
                    deleteTree(staging);
                    notifyUpdateInstalled(version, error.getMessage() == null ? "Update failed" : error.getMessage());
                }
            });
        }

    }

    private void notifyAudioProgress(String key, long loaded, int total) {
        runOnUiThread(() -> {
            if (webView != null) webView.evaluateJavascript(
                "window.onNativeAudioProgress && window.onNativeAudioProgress(" +
                JSONObject.quote(key) + "," + loaded + "," + total + ")", null);
        });
    }

    private void notifyAudioSaved(String key, String fileName) {
        runOnUiThread(() -> {
            if (webView != null) webView.evaluateJavascript(
                "window.onNativeAudioSaved && window.onNativeAudioSaved(" +
                JSONObject.quote(key) + "," + JSONObject.quote(HOME.substring(0, HOME.lastIndexOf('/')) + "/offline-audio/" + fileName) + ")", null);
        });
    }

    private void notifyAudioFailure(String key, String message) {
        runOnUiThread(() -> {
            if (webView != null) webView.evaluateJavascript(
                "window.onNativeAudioFailed && window.onNativeAudioFailed(" +
                JSONObject.quote(key) + "," + JSONObject.quote(message) + ")", null);
        });
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        registerPlaybackCommandReceiver();
        initializeMediaSession();
        handleMediaIntent(getIntent());
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
        );
        webUpdateDirectory = new File(getFilesDir(), "web-update");
        audioDirectory = new File(getFilesDir(), "offline-audio");
        audioIndexFile = new File(getFilesDir(), "audio-index.json");
        if (!audioDirectory.exists()) audioDirectory.mkdirs();
        deleteTree(new File(getCacheDir(), "offline-audio"));
        audioExecutor.execute(this::migrateLegacyAudioFiles);

        assetLoader = new WebViewAssetLoader.Builder()
            .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this))
            .addPathHandler("/offline-audio/", createOfflineAudioPathHandler())
            .build();

        ServiceWorkerControllerCompat.getInstance().setServiceWorkerClient(
            new ServiceWorkerClientCompat() {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                    Uri uri = request.getUrl();
                    if (uri != null && uri.getPath() != null && uri.getPath().startsWith("/offline-audio/")) {
                        android.util.Log.i("QuranHubAudio", "Service-worker audio request: " + uri +
                            " range=" + request.getRequestHeaders().get("Range"));
                    }
                    return interceptAppAsset(uri, request.getRequestHeaders());
                }
            }
        );

        webView = new WebView(this);
        setContentView(webView);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setLoadsImagesAutomatically(true);
        // Recitation starts only after the user presses Play, but the native download and\n        // local-file lookup complete asynchronously. WebView otherwise treats the later\n        // play() call as autoplay and rejects it with NotAllowedError.\n        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        webView.addJavascriptInterface(new QuranHubBridge(), "QuranHubNative");
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(android.webkit.ConsoleMessage message) {
                if (message != null) {
                    String text = message.message();
                    if (text != null && text.contains("QuranHubAudio")) {
                        int priority = message.messageLevel() == android.webkit.ConsoleMessage.MessageLevel.ERROR ? android.util.Log.ERROR : android.util.Log.INFO;
                        android.util.Log.println(priority, "QuranHubAudioJS", "line=" + message.lineNumber() + " " + text);
                    }
                }
                return true;
            }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                webViewReady = true;
                if (!prayerAutoInitStarted) {
                    prayerAutoInitStarted = true;
                    PrayerReminderScheduler.scheduleSaved(MainActivity.this);
                    PrayerReminderScheduler.scheduleOneTimeTestAdhan(MainActivity.this);
                    view.postDelayed(() -> requestPrayerLocation(), 1200L);
                }
                if (pendingMediaAction != null) {
                    String action = pendingMediaAction;
                    pendingMediaAction = null;
                    dispatchMediaCommand(action);
                }
            }
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return interceptAppAsset(request.getUrl(), request.getRequestHeaders());
            }
            private boolean isAppUrl(Uri uri) {
                return "https".equalsIgnoreCase(uri.getScheme()) && APP_HOST.equalsIgnoreCase(uri.getHost());
            }
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !isAppUrl(request.getUrl());
            }
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                try { return !isAppUrl(Uri.parse(url)); }
                catch (Exception ignored) { return true; }
            }
        });
        if (savedInstanceState == null) webView.loadUrl(HOME);
        else {
            webView.restoreState(savedInstanceState);
            if (webView.getUrl() == null) webView.loadUrl(HOME);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == AUDIO_STORAGE_PERMISSION_REQUEST && grantResults.length > 0 &&
            grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            if (audioDirectory != null && (!audioDirectory.isDirectory() && !audioDirectory.mkdirs())) {
                android.util.Log.e("QuranHub", "Could not create the QuranHub audio directory");
                return;
            }
            migrateLegacyAudioFiles();
        }
        if (requestCode == PRAYER_LOCATION_PERMISSION_REQUEST) {
            boolean granted = false;
            if (grantResults.length > 0) for (int result : grantResults) {
                if (result == PackageManager.PERMISSION_GRANTED) { granted = true; break; }
            }
            if (granted) {
                if (Build.VERSION.SDK_INT >= 33 &&
                    checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, PRAYER_NOTIFICATION_PERMISSION_REQUEST);
                }
                enablePrayerRemindersWithLocation();
            } else notifyPrayerReminderStatus(false, "Location permission was denied. Allow location to calculate prayer times.");
        }
        if (requestCode == PRAYER_NOTIFICATION_PERMISSION_REQUEST) {
            if (grantResults.length == 0 || grantResults[0] != PackageManager.PERMISSION_GRANTED)
                notifyPrayerReminderStatus(false, "Enable notifications for Adhan and prayer alerts in Android settings.");
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleMediaIntent(intent);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        if (webView != null) webView.saveState(outState);
        super.onSaveInstanceState(outState);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (prayerLocationListener != null) {
            try {
                LocationManager locationManager = (LocationManager) getSystemService(LOCATION_SERVICE);
                if (locationManager != null) locationManager.removeUpdates(prayerLocationListener);
            } catch (Exception ignored) {}
            prayerLocationListener = null;
        }
        webViewReady = false;
        stopPrayerRingtonePreviewInternal();
        if (playbackCommandReceiver != null) {
            try { unregisterReceiver(playbackCommandReceiver); } catch (IllegalArgumentException ignored) {}
            playbackCommandReceiver = null;
        }
        audioExecutor.shutdown();
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
            mediaSession = null;
        }
        if (webView != null) {
            webView.stopLoading();
            webView.loadUrl("about:blank");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
