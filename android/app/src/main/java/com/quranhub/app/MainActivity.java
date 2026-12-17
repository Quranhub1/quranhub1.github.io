package com.quranhub.app;

import android.app.Activity;
import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.media.app.NotificationCompat.MediaStyle;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Environment;
import android.content.SharedPreferences;
import android.os.Bundle;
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
import javax.crypto.CipherOutputStream;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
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
        Intent intent = new Intent(this, MainActivity.class);
        intent.setAction(action);
        intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(this, requestCode, intent, flags);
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
        if (mediaPlaybackState == PlaybackStateCompat.STATE_NONE) {
            clearMediaPlaybackNotification();
            return;
        }
        MediaMetadataCompat metadata = new MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, mediaTitle)
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, mediaArtist)
            .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, "QuranHub")
            .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_TITLE, mediaTitle)
            .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_SUBTITLE, mediaArtist)
            .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, mediaDuration)
            .build();
        mediaSession.setMetadata(metadata);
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

    // Decrypt once into the app-private cache. The public QuranHub folder remains encrypted;
    // other apps cannot access this cache through Android's application sandbox.
    private synchronized File getDecryptedAudioCache(File encryptedFile) throws Exception {
        if (!isValidQha(encryptedFile)) throw new IllegalStateException("Saved Quran audio is missing or invalid");
        File cacheDirectory = new File(getCacheDir(), "quranhub-audio-cache");
        if (!cacheDirectory.isDirectory() && !cacheDirectory.mkdirs())
            throw new IllegalStateException("Cannot create private audio playback cache");
        String cacheName = encryptedFile.getName().replace(".qha", ".mp3");
        File cached = new File(cacheDirectory, cacheName);
        long expectedLength = encryptedFile.length() - 32L;
        if (cached.isFile() && cached.length() == expectedLength &&
            cached.lastModified() >= encryptedFile.lastModified() && isValidMp3(cached)) return cached;

        File temporary = File.createTempFile("quranhub_decrypt_", ".part", cacheDirectory);
        try {
            try (InputStream input = openDecryptedAudio(encryptedFile);
                 FileOutputStream output = new FileOutputStream(temporary)) {
                byte[] buffer = new byte[65536];
                int count;
                while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                output.getFD().sync();
            }
            if (temporary.length() != expectedLength || !isValidMp3(temporary))
                throw new IllegalStateException("Saved Quran audio failed decryption or MP3 validation");
            if (cached.exists() && !cached.delete())
                throw new IllegalStateException("Cannot replace stale private audio cache");
            if (!temporary.renameTo(cached))
                throw new IllegalStateException("Cannot prepare saved audio for playback");
            cached.setLastModified(System.currentTimeMillis());
            return cached;
        } finally {
            if (temporary.exists()) temporary.delete();
        }
    }

    private WebResourceResponse serveOfflineAudio(String fileName, java.util.Map<String, String> requestHeaders) {
        if (fileName == null || !fileName.matches("audio_[0-9]{1,3}_[0-9]{1,3}\\.qha")) {
            return new WebResourceResponse("text/plain", "UTF-8",
                new java.io.ByteArrayInputStream(new byte[0]));
        }
        try {
            File encrypted = new File(audioDirectory, fileName);
            File playable = getDecryptedAudioCache(encrypted);
            long size = playable.length();
            String range = null;
            if (requestHeaders != null) {
                for (java.util.Map.Entry<String, String> entry : requestHeaders.entrySet()) {
                    if ("Range".equalsIgnoreCase(entry.getKey())) { range = entry.getValue(); break; }
                }
            }
            java.util.Map<String, String> headers = new java.util.HashMap<>();
            headers.put("Accept-Ranges", "bytes");
            headers.put("Cache-Control", "no-store");
            if (range != null && !range.trim().isEmpty()) {
                java.util.regex.Matcher matcher = java.util.regex.Pattern.compile("bytes=(\\d*)-(\\d*)").matcher(range.trim());
                if (!matcher.matches() || size <= 0) return rangeNotSatisfiable(size);
                long first;
                long last;
                try {
                    if (matcher.group(1).isEmpty()) {
                        long suffix = Long.parseLong(matcher.group(2));
                        if (suffix <= 0) return rangeNotSatisfiable(size);
                        first = Math.max(0, size - suffix);
                        last = size - 1;
                    } else {
                        first = Long.parseLong(matcher.group(1));
                        last = matcher.group(2).isEmpty() ? size - 1 : Long.parseLong(matcher.group(2));
                    }
                } catch (NumberFormatException invalidRange) {
                    return rangeNotSatisfiable(size);
                }
                if (first < 0 || first >= size || last < first) return rangeNotSatisfiable(size);
                last = Math.min(last, size - 1);
                long length = last - first + 1;
                headers.put("Content-Length", String.valueOf(length));
                headers.put("Content-Range", "bytes " + first + "-" + last + "/" + size);
                return new WebResourceResponse("audio/mpeg", null, 206, "Partial Content",
                    headers, openLimitedFileStream(playable, first, length));
            }
            headers.put("Content-Length", String.valueOf(size));
            return new WebResourceResponse("audio/mpeg", null, 200, "OK", headers,
                new java.io.FileInputStream(playable));
        } catch (Exception error) {
            android.util.Log.e("QuranHub", "Saved audio playback preparation failed: " + fileName, error);
            return new WebResourceResponse("text/plain", "UTF-8",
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
        connection.setRequestProperty("User-Agent", "QuranHub-Android-Updater");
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
        return new JSONObject(new String(downloadHttpsBytes("https://raw.githubusercontent.com/Quranhub1/quranhub1.github.io/main/app-update.json"), java.nio.charset.StandardCharsets.UTF_8));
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

    private SecretKey getOrCreateAudioKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
        keyStore.load(null);
        java.security.Key existing = keyStore.getKey(AUDIO_KEY_ALIAS, null);
        if (existing instanceof SecretKey) return (SecretKey) existing;
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(AUDIO_KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setRandomizedEncryptionRequired(true)
            .build());
        return generator.generateKey();
    }

    private void encryptAudioFile(File source, File destination) throws Exception {
        SecretKey key = getOrCreateAudioKey();
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key);
        byte[] iv = cipher.getIV();
        try (FileInputStream input = new FileInputStream(source);
             FileOutputStream raw = new FileOutputStream(destination)) {
            raw.write(QHA_MAGIC);
            raw.write(iv);
            try (CipherOutputStream encrypted = new CipherOutputStream(raw, cipher)) {
                byte[] buffer = new byte[65536]; int count;
                while ((count = input.read(buffer)) != -1) encrypted.write(buffer, 0, count);
                encrypted.flush();
            }
        }
        try (FileOutputStream sync = new FileOutputStream(destination, true)) { sync.getFD().sync(); }
    }

    private boolean isValidQha(File file) {
        if (file == null || !file.isFile() || file.length() < 1032) return false;
        try (InputStream input = new java.io.FileInputStream(file)) {
            byte[] header = new byte[16];
            if (input.read(header) != header.length) return false;
            for (int i = 0; i < QHA_MAGIC.length; i++) if (header[i] != QHA_MAGIC[i]) return false;
            return true;
        } catch (Exception ignored) { return false; }
    }

    private InputStream openDecryptedAudio(File file) throws Exception {
        if (!isValidQha(file)) throw new IllegalStateException("Offline audio file is missing or invalid");
        FileInputStream input = new FileInputStream(file);
        try {
            byte[] header = new byte[16];
            int offset = 0;
            while (offset < header.length) {
                int count = input.read(header, offset, header.length - offset);
                if (count < 0) throw new IllegalStateException("Offline audio header is incomplete");
                offset += count;
            }
            byte[] iv = java.util.Arrays.copyOfRange(header, 4, 16);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateAudioKey(), new GCMParameterSpec(128, iv));
            return new CipherInputStream(input, cipher);
        } catch (Exception error) {
            input.close();
            throw error;
        }
    }

    private boolean isValidMp3(File file) {
        if (file == null || !file.isFile() || file.length() < 1024) return false;
        try (InputStream input = new java.io.FileInputStream(file)) {
            byte[] header = new byte[4096];
            int count = input.read(header);
            if (count < 3) return false;
            if (header[0] == 'I' && header[1] == 'D' && header[2] == '3') return true;
            for (int i = 0; i < count - 1; i++) {
                int first = header[i] & 0xff;
                int second = header[i + 1] & 0xff;
                if (first == 0xff && (second & 0xe0) == 0xe0) return true;
            }
        } catch (Exception ignored) { }
        return false;
    }

    private void migrateLegacyAudioFiles() {
        File legacyDirectory = new File(getFilesDir(), "offline-audio");
        if (!legacyDirectory.isDirectory() || audioDirectory == null) return;
        File[] files = legacyDirectory.listFiles();
        if (files == null) return;
        for (File oldFile : files) {
            String name = oldFile.getName();
            if (!name.matches("audio_[0-9]{1,3}_[0-9]{1,3}\\.mp3") || !isValidMp3(oldFile)) continue;
            String key = name.substring(6, name.length() - 4).replace('_', ':');
            String encryptedName = audioFileNameForKey(key);
            File newFile = new File(audioDirectory, encryptedName);
            File plainTemp = null;
            File encryptedTemp = null;
            try {
                if (!isValidQha(newFile)) {
                    plainTemp = File.createTempFile("quranhub_migrate_", ".mp3", audioDirectory);
                    try (InputStream input = new java.io.FileInputStream(oldFile);
                         FileOutputStream output = new FileOutputStream(plainTemp)) {
                        byte[] buffer = new byte[65536]; int count;
                        while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                        output.getFD().sync();
                    }
                    encryptedTemp = File.createTempFile("quranhub_migrate_", ".qha", audioDirectory);
                    encryptAudioFile(plainTemp, encryptedTemp);
                    if (!isValidQha(encryptedTemp)) throw new IllegalStateException("Migrated audio failed encryption validation");
                    if (newFile.exists() && !newFile.delete()) throw new IllegalStateException("Could not replace old encrypted audio");
                    if (!encryptedTemp.renameTo(newFile)) throw new IllegalStateException("Could not migrate encrypted audio");
                }
                if (!isValidQha(newFile)) throw new IllegalStateException("Migrated audio file is invalid");
                recordAudioFile(key, encryptedName, newFile.length());
                // Remove the legacy plaintext only after the encrypted copy and index are valid.
                if (!oldFile.delete() && oldFile.exists()) {
                    android.util.Log.w("QuranHub", "Encrypted copy saved but legacy plaintext could not be deleted: " + name);
                }
            } catch (Exception error) {
                android.util.Log.w("QuranHub", "Could not migrate offline audio " + name, error);
            } finally {
                if (plainTemp != null && plainTemp.exists()) plainTemp.delete();
                if (encryptedTemp != null && encryptedTemp.exists()) encryptedTemp.delete();
            }
        }
    }

    private synchronized void recordAudioFile(String key, String fileName, long bytes) throws Exception {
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
        index.put(key, entry);
        File temporary = new File(audioIndexFile.getParentFile(), "audio-index.tmp");
        try (FileOutputStream output = new FileOutputStream(temporary)) {
            output.write(index.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
            output.getFD().sync();
        }
        if (audioIndexFile.exists() && !audioIndexFile.delete()) throw new IllegalStateException("Could not update audio index");
        if (!temporary.renameTo(audioIndexFile)) throw new IllegalStateException("Could not save audio index");
    }

    private String indexedAudioFileName(String key) {
        if (audioIndexFile != null && audioIndexFile.isFile()) {
            try (InputStream input = new java.io.FileInputStream(audioIndexFile);
                 java.io.ByteArrayOutputStream output = new java.io.ByteArrayOutputStream()) {
                byte[] buffer = new byte[4096]; int count;
                while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                JSONObject index = new JSONObject(new String(output.toByteArray(), java.nio.charset.StandardCharsets.UTF_8));
                JSONObject entry = index.optJSONObject(key);
                if (entry != null) {
                    String fileName = entry.optString("file", "");
                    if (fileName.matches("audio_[0-9]{1,3}_[0-9]{1,3}\\.qha")) return fileName;
                }
            } catch (Exception ignored) { }
        }
        return audioFileNameForKey(key);
    }

    private WebViewAssetLoader.PathHandler createOfflineAudioPathHandler() {
        return new WebViewAssetLoader.PathHandler() {
            @Override
            public WebResourceResponse handle(String path) {
                try {
                    if (path == null || !path.matches("audio_[0-9]{1,3}_[0-9]{1,3}\\.qha")) {
                        return new WebResourceResponse("text/plain", "UTF-8",
                            new java.io.ByteArrayInputStream(new byte[0]));
                    }
                    File audioFile = new File(audioDirectory, path);
                    if (!isValidQha(audioFile)) {
                        return new WebResourceResponse("text/plain", "UTF-8",
                            new java.io.ByteArrayInputStream(new byte[0]));
                    }
                    return new WebResourceResponse("audio/mpeg", null, openDecryptedAudio(audioFile));
                } catch (Exception error) {
                    android.util.Log.e("QuranHub", "Offline audio could not be opened: " + path, error);
                    return new WebResourceResponse("text/plain", "UTF-8",
                        new java.io.ByteArrayInputStream(new byte[0]));
                }
            }
        };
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
            String fileName = indexedAudioFileName(key);
            File saved = new File(audioDirectory, fileName);
            if (!isValidQha(saved)) return null;
            return HOME.substring(0, HOME.lastIndexOf('/')) + "/offline-audio/" + fileName;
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
                    File temporary = new File(audioIndexFile.getParentFile(), "audio-index.tmp");
                    try (FileOutputStream output = new FileOutputStream(temporary)) {
                        output.write(index.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
                        output.getFD().sync();
                    }
                    if (audioIndexFile.exists() && !audioIndexFile.delete()) return false;
                    if (!temporary.renameTo(audioIndexFile)) return false;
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
                File temporary = null;
                File encryptedTemporary = null;
                try {
                    URL url = new URL(audioUrl);
                    if (!"https".equalsIgnoreCase(url.getProtocol()) || !isAllowedAudioHost(url.getHost()))
                        throw new IllegalArgumentException("Audio host is not approved");
                    if (Build.VERSION.SDK_INT >= 23 && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                        runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE, Manifest.permission.READ_EXTERNAL_STORAGE}, AUDIO_STORAGE_PERMISSION_REQUEST));
                        throw new IllegalStateException("Allow storage access for QuranHub, then retry the download");
                    }
                    if (audioDirectory == null || (!audioDirectory.isDirectory() && !audioDirectory.mkdirs()))
                        throw new IllegalStateException("Cannot access Internal storage/QuranHub/offline-audio");
                    String fileName = audioFileNameForKey(key);
                    File destination = new File(audioDirectory, fileName);
                    if (isValidQha(destination)) {
                        recordAudioFile(key, fileName, destination.length());
                        notifyAudioSaved(key, fileName);
                        return;
                    }
                    if (destination.exists()) destination.delete();
                    connection = (HttpURLConnection) url.openConnection();
                    connection.setConnectTimeout(20000);
                    connection.setReadTimeout(60000);
                    connection.setInstanceFollowRedirects(true);
                    connection.setRequestProperty("User-Agent", "QuranHub Android");
                    int status = connection.getResponseCode();
                    if (status < 200 || status >= 300)
                        throw new IllegalStateException("Audio server returned HTTP " + status);
                    String finalAudioHost = connection.getURL().getHost();
                    if (!isAllowedAudioHost(finalAudioHost))
                        throw new IllegalStateException("Audio server redirected to unsupported host: " + finalAudioHost);
                    int total = connection.getContentLength();
                    temporary = File.createTempFile("quranhub_audio_", ".part", audioDirectory);
                    long loaded = 0;
                    try (InputStream input = connection.getInputStream();
                         FileOutputStream output = new FileOutputStream(temporary)) {
                        byte[] buffer = new byte[65536];
                        int count;
                        while ((count = input.read(buffer)) != -1) {
                            output.write(buffer, 0, count);
                            loaded += count;
                            if (loaded % (512 * 1024) < count) notifyAudioProgress(key, loaded, total);
                        }
                        output.getFD().sync();
                    }
                    if (loaded < 1024) throw new IllegalStateException("Audio response is empty or incomplete");
                    if (total > 0 && loaded != total) throw new IllegalStateException("Audio download was incomplete");
                    if (!isValidMp3(temporary)) throw new IllegalStateException("The server response is not a valid MP3 audio file");
                    encryptedTemporary = File.createTempFile("quranhub_encrypted_", ".part", audioDirectory);
                    encryptAudioFile(temporary, encryptedTemporary);
                    if (!isValidQha(encryptedTemporary)) throw new IllegalStateException("Encrypted audio verification failed");
                    if (destination.exists() && !destination.delete()) throw new IllegalStateException("Could not replace the old audio file");
                    if (!encryptedTemporary.renameTo(destination)) throw new IllegalStateException("Could not save encrypted audio file");
                    temporary.delete();
                    recordAudioFile(key, fileName, destination.length());
                    notifyAudioSaved(key, fileName);
                } catch (Exception error) {
                    if (temporary != null) temporary.delete();
                    if (encryptedTemporary != null) encryptedTemporary.delete();
                    notifyAudioFailure(key, error.getMessage() == null ? "Audio download failed" : error.getMessage());
                } finally {
                    if (connection != null) connection.disconnect();
                }
            });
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
                        byte[] content = downloadHttpsBytes("https://raw.githubusercontent.com/Quranhub1/quranhub1.github.io/main/" + relative);
                        if (!sha256(content).equalsIgnoreCase(expected)) throw new IllegalStateException("Update verification failed for " + relative);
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
        initializeMediaSession();
        handleMediaIntent(getIntent());
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
        );
        webUpdateDirectory = new File(getFilesDir(), "web-update");
        File quranHubDirectory = new File(Environment.getExternalStorageDirectory(), "QuranHub");
        if (!quranHubDirectory.exists()) quranHubDirectory.mkdirs();
        audioDirectory = new File(quranHubDirectory, "offline-audio");
        audioIndexFile = new File(quranHubDirectory, "audio-index.json");
        if (!audioDirectory.exists()) audioDirectory.mkdirs();
        if (Build.VERSION.SDK_INT >= 23 && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE, Manifest.permission.READ_EXTERNAL_STORAGE}, AUDIO_STORAGE_PERMISSION_REQUEST);
        }

        if (Build.VERSION.SDK_INT < 23 || checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED) {
            migrateLegacyAudioFiles();
        }

        assetLoader = new WebViewAssetLoader.Builder()
            .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this))
            .addPathHandler("/offline-audio/", createOfflineAudioPathHandler())
            .build();

        ServiceWorkerControllerCompat.getInstance().setServiceWorkerClient(
            new ServiceWorkerClientCompat() {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                    return interceptAppAsset(request.getUrl(), request.getRequestHeaders());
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
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        webView.addJavascriptInterface(new QuranHubBridge(), "QuranHubNative");
        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                webViewReady = true;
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
        webViewReady = false;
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
