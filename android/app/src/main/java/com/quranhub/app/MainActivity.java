package com.quranhub.app;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.widget.Toast;
import android.media.MediaMetadataRetriever;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.os.Environment;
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
import java.io.FileOutputStream;
import java.io.FileInputStream;
import java.io.IOException;
import javax.crypto.Cipher;
import javax.crypto.CipherInputStream;
import javax.crypto.CipherOutputStream;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import java.security.KeyStore;
import java.security.SecureRandom;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import java.security.MessageDigest;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    private static final String APP_HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + APP_HOST + "/index.html";
    private static final String AUDIO_KEY_ALIAS = "quranhub_offline_audio_v1";
    private static final byte[] ENCRYPTED_AUDIO_MAGIC = new byte[] { 81, 72, 65, 49 };
    private WebView webView;
    private WebViewAssetLoader assetLoader;
    private File audioDirectory;
    private File quranHubDirectory;
    private File audioMetadataDirectory;
    private File webUpdateDirectory;
    private final ExecutorService audioExecutor = Executors.newSingleThreadExecutor();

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
        if (uri == null) return null;
        String path = uri.getPath();
        if (path == null || "/".equals(path)) path = "/index.html";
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

    private void copyBundledDirectory(String assetPath, File destination) throws Exception {
        String[] children = getAssets().list(assetPath);
        if (children == null || children.length == 0) {
            File parent = destination.getParentFile();
            if (parent != null && !parent.exists()) parent.mkdirs();
            try (InputStream input = getAssets().open(assetPath);
                 FileOutputStream output = new FileOutputStream(destination)) {
                byte[] buffer = new byte[32768];
                int count;
                while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                output.getFD().sync();
            }
            return;
        }
        if (!destination.exists() && !destination.mkdirs()) throw new IllegalStateException("Cannot create " + destination.getName());
        for (String child : children) {
            copyBundledDirectory(assetPath + "/" + child, new File(destination, child));
        }
    }

    private void copyBundledContentOnce(String assetPath, File destination, String markerName) {
        File marker = new File(quranHubDirectory, markerName);
        if (marker.exists()) return;
        try {
            copyBundledDirectory(assetPath, destination);
            try (FileOutputStream output = new FileOutputStream(marker)) {
                output.write("copied".getBytes(java.nio.charset.StandardCharsets.UTF_8));
                output.getFD().sync();
            }
        } catch (Exception error) {
            android.util.Log.e("QuranHub", "Could not copy bundled " + assetPath, error);
        }
    }

    private void deleteTree(File file) {
        if (file == null || !file.exists()) return;
        if (file.isDirectory()) { File[] children = file.listFiles(); if (children != null) for (File child : children) deleteTree(child); }
        file.delete();
    }

    private JSONObject fetchUpdateManifest() throws Exception {
        return new JSONObject(new String(downloadHttpsBytes("https://raw.githubusercontent.com/Quranhub1/quranhub1.github.io/main/app-update.json"), java.nio.charset.StandardCharsets.UTF_8));
    }

    private int compareVersions(String left, String right) {
        String[] a = left.split("\\.");
        String[] b = right.split("\\.");
        for (int i = 0; i < Math.max(a.length, b.length); i++) {
            int av = i < a.length ? Integer.parseInt(a[i]) : 0;
            int bv = i < b.length ? Integer.parseInt(b[i]) : 0;
            if (av != bv) return av < bv ? -1 : 1;
        }
        return 0;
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


    private void initializeQuranHubStorage() {
        if (android.os.Build.VERSION.SDK_INT >= 23 &&
            checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] { Manifest.permission.READ_EXTERNAL_STORAGE, Manifest.permission.WRITE_EXTERNAL_STORAGE }, 7412);
            return;
        }
        quranHubDirectory = new File(Environment.getExternalStorageDirectory(), "QuranHub");
        audioDirectory = new File(quranHubDirectory, "Audio");
        audioMetadataDirectory = new File(quranHubDirectory, "Metadata");
        String[] folders = { "QuranText", "Surahs", "Ayahs", "Reciters", "Bookmarks", "Settings", "Audio", "Metadata" };
        for (String folder : folders) {
            File directory = new File(quranHubDirectory, folder);
            if (!directory.exists() && !directory.mkdirs()) {
                Toast.makeText(this, "Cannot create Internal storage/QuranHub/" + folder, Toast.LENGTH_LONG).show();
                quranHubDirectory = null;
                audioDirectory = null;
                audioMetadataDirectory = null;
                return;
            }
        }
        audioExecutor.execute(() -> {
            copyBundledContentOnce("offline-content", new File(quranHubDirectory, "QuranText"), ".quran-text-copied");
            copyBundledContentOnce("surah", new File(quranHubDirectory, "Surahs"), ".surahs-copied");
        });
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == 7412) {
            if (android.os.Build.VERSION.SDK_INT < 23 || checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED) {
                initializeQuranHubStorage();
                if (webView != null) webView.evaluateJavascript("window.onQuranHubStorageReady && window.onQuranHubStorageReady(true)", null);
            } else {
                Toast.makeText(this, "Storage permission is required for the visible QuranHub offline library.", Toast.LENGTH_LONG).show();
                if (webView != null) webView.evaluateJavascript("window.onQuranHubStorageReady && window.onQuranHubStorageReady(false)", null);
            }
        }
    }

    private SecretKey getAudioEncryptionKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
        keyStore.load(null);
        if (keyStore.containsAlias(AUDIO_KEY_ALIAS)) return (SecretKey) keyStore.getKey(AUDIO_KEY_ALIAS, null);
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(AUDIO_KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setRandomizedEncryptionRequired(true).build());
        return generator.generateKey();
    }

    private void encryptAudioFile(File source, File destination) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        // AndroidKeyStore generates the IV when randomized encryption is required.
        // Supplying our own IV is rejected by Keystore-backed keys.
        cipher.init(Cipher.ENCRYPT_MODE, getAudioEncryptionKey());
        byte[] iv = cipher.getIV();
        if (iv == null || iv.length != 12) throw new IllegalStateException("Android Keystore did not generate a valid AES-GCM IV");
        try (FileOutputStream output = new FileOutputStream(destination)) {
            output.write(ENCRYPTED_AUDIO_MAGIC);
            output.write(iv);
            try (CipherOutputStream encrypted = new CipherOutputStream(output, cipher);
                 InputStream input = new FileInputStream(source)) {
                byte[] buffer = new byte[65536];
                int count;
                while ((count = input.read(buffer)) != -1) encrypted.write(buffer, 0, count);
            }
        }
    }

    private boolean isEncryptedAudioFile(File file) {
        if (file == null || !file.isFile() || file.length() < 32) return false;
        try (InputStream input = new FileInputStream(file)) {
            for (byte expected : ENCRYPTED_AUDIO_MAGIC) if (input.read() != (expected & 0xff)) return false;
            return true;
        } catch (Exception ignored) { return false; }
    }

    private InputStream openDecryptedAudio(File file) throws Exception {
        FileInputStream input = new FileInputStream(file);
        try {
            byte[] magic = new byte[4];
            byte[] iv = new byte[12];
            if (input.read(magic) != 4 || input.read(iv) != 12 ||
                !java.util.Arrays.equals(magic, ENCRYPTED_AUDIO_MAGIC)) {
                throw new IOException("Invalid QuranHub encrypted audio");
            }
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, getAudioEncryptionKey(), new GCMParameterSpec(128, iv));
            return new CipherInputStream(input, cipher);
        } catch (Exception error) {
            input.close();
            throw error;
        }
    }

    private long verifyEncryptedAudioPlayable(File encryptedFile) throws Exception {
        File plaintext = File.createTempFile("quranhub_verify_", ".mp3", getCacheDir());
        MediaMetadataRetriever retriever = new MediaMetadataRetriever();
        try {
            try (InputStream input = openDecryptedAudio(encryptedFile);
                 FileOutputStream output = new FileOutputStream(plaintext)) {
                byte[] buffer = new byte[65536];
                int count;
                while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
            }
            retriever.setDataSource(plaintext.getAbsolutePath());
            String duration = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
            long durationMs = duration == null ? 0 : Long.parseLong(duration);
            if (durationMs <= 0) throw new IllegalStateException("Downloaded audio has no valid playback duration");
            return durationMs;
        } finally {
            try { retriever.release(); } catch (Exception ignored) { }
            if (plaintext.exists()) plaintext.delete();
        }
    }

    private String safeFolderName(String value, String fallback) {
        if (value == null || value.trim().isEmpty()) return fallback;
        String safe = value.trim().replaceAll("[^A-Za-z0-9 _-]", "").replaceAll("\\s+", "_");
        return safe.isEmpty() ? fallback : safe.substring(0, Math.min(safe.length(), 60));
    }

    private File audioFileFor(String key, String surahName, String reciterName) {
        if (audioDirectory == null) return null;
        String[] parts = key.split(":");
        if (parts.length != 2) return null;
        String reciterFolder = safeFolderName(reciterName, "Reciter_" + parts[0]);
        String surahFile = parts[1] + "-" + safeFolderName(surahName, "Surah_" + parts[1]) + ".qha";
        File folder = new File(audioDirectory, reciterFolder);
        if (!folder.exists()) folder.mkdirs();
        return new File(folder, surahFile);
    }

    private boolean looksLikeMp3(File file) throws Exception {
        if (file == null || !file.isFile() || file.length() < 1024) return false;
        try (java.io.RandomAccessFile input = new java.io.RandomAccessFile(file, "r")) {
            byte[] header = new byte[3];
            input.readFully(header);
            if (header[0] == 'I' && header[1] == 'D' && header[2] == '3') return true;
            int first = header[0] & 0xff, second = header[1] & 0xff;
            return first == 0xff && (second & 0xe0) == 0xe0;
        }
    }

    private final class QuranHubBridge {
        @JavascriptInterface
        public String getAudioUrl(String key, String surahName, String reciterName) {
            if (key == null || !key.matches("[0-9]{1,3}:[0-9]{1,3}") || audioDirectory == null) return null;
            File saved = audioFileFor(key, surahName, reciterName);
            try {
                if (!isEncryptedAudioFile(saved)) return null;
            } catch (Exception ignored) { return null; }
            String relative = audioDirectory.toURI().relativize(saved.toURI()).getPath();
            return HOME.substring(0, HOME.lastIndexOf('/')) + "/offline-audio/" + relative;
        }

        @JavascriptInterface
        public void downloadAudio(String audioUrl, String key, String surahName, String reciterName) {
            if (audioDirectory == null) {
                notifyAudioFailure(key, "Grant storage permission to create Internal storage/QuranHub");
                return;
            }
            if (audioUrl == null || key == null || !key.matches("[0-9]{1,3}:[0-9]{1,3}")) {
                notifyAudioFailure(key, "Invalid audio request");
                return;
            }
            audioExecutor.execute(() -> {
                HttpURLConnection connection = null;
                File temporary = null;
                try {
                    URL url = new URL(audioUrl);
                    if (!"https".equalsIgnoreCase(url.getProtocol()) || !isAllowedAudioHost(url.getHost()))
                        throw new IllegalArgumentException("Audio host is not approved");
                    File destination = audioFileFor(key, surahName, reciterName);
                    if (destination == null) throw new IllegalStateException("Could not prepare QuranHub audio folder");
                    if (isEncryptedAudioFile(destination)) {
                        String relative = audioDirectory.toURI().relativize(destination.toURI()).getPath();
                        notifyAudioSaved(key, relative);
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
                    temporary = File.createTempFile("quranhub_audio_", ".part", getCacheDir());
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
                    if (!looksLikeMp3(temporary)) throw new IllegalStateException("The server did not return a valid MP3 audio file");
                    File encryptedTemporary = new File(destination.getParentFile(), destination.getName() + ".part");
                    encryptAudioFile(temporary, encryptedTemporary);
                    if (!isEncryptedAudioFile(encryptedTemporary)) throw new IllegalStateException("Encrypted audio verification failed");
                    long durationMs = verifyEncryptedAudioPlayable(encryptedTemporary);
                    if (destination.exists() && !destination.delete()) throw new IllegalStateException("Could not replace the old audio file");
                    if (!encryptedTemporary.renameTo(destination)) throw new IllegalStateException("Could not save encrypted audio file");
                    temporary.delete();
                    String relative = audioDirectory.toURI().relativize(destination.toURI()).getPath();
                    JSONObject record = new JSONObject();
                    record.put("key", key); record.put("surah", surahName); record.put("reciter", reciterName);
                    record.put("file", relative); record.put("bytes", destination.length());
                    record.put("encrypted", true); record.put("status", "playable_verified"); record.put("durationMs", durationMs);
                    try (FileOutputStream metadata = new FileOutputStream(new File(audioMetadataDirectory, key.replace(':', '_') + ".json"))) {
                        metadata.write(record.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
                        metadata.getFD().sync();
                    }
                    notifyAudioSaved(key, relative);
                } catch (Exception error) {
                    if (temporary != null) temporary.delete();
                    File partialEncrypted = audioFileFor(key, surahName, reciterName);
                    if (partialEncrypted != null) { File partial = new File(partialEncrypted.getParentFile(), partialEncrypted.getName() + ".part"); if (partial.exists()) partial.delete(); }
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
                    final String bundledVersion = "1.3.23";
                    SharedPreferences preferences = getSharedPreferences("quranhub_updates", MODE_PRIVATE);
                    String installed = preferences.getString("web_version", bundledVersion);
                    if (compareVersions(installed, bundledVersion) < 0) {
                        installed = bundledVersion;
                        preferences.edit().putString("web_version", bundledVersion).apply();
                    }
                    boolean updateAvailable = compareVersions(remoteVersion, installed) > 0;
                    notifyUpdateCheck(updateAvailable, remoteVersion, manifest.optString("notes", ""));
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
                JSONObject.quote(key) + "," + JSONObject.quote("/offline-audio/" + fileName) + ")", null);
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
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
        );
        webUpdateDirectory = new File(getFilesDir(), "web-update");
        initializeQuranHubStorage();

        assetLoader = new WebViewAssetLoader.Builder()
            .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this))
            .addPathHandler("/offline-audio/", path -> {
                try {
                    if (audioDirectory == null || path == null || path.contains("..")) return null;
                    File encrypted = new File(audioDirectory, path);
                    String root = audioDirectory.getCanonicalPath() + File.separator;
                    if (!encrypted.getCanonicalPath().startsWith(root) || !isEncryptedAudioFile(encrypted)) return null;
                    return new WebResourceResponse("audio/mpeg", null, openDecryptedAudio(encrypted));
                } catch (Exception error) {
                    android.util.Log.e("QuranHub", "Could not decrypt offline audio", error);
                    return null;
                }
            })
            .build();

        ServiceWorkerControllerCompat.getInstance().setServiceWorkerClient(
            new ServiceWorkerClientCompat() {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                    return interceptAppAsset(request.getUrl());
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
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return interceptAppAsset(request.getUrl());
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
        audioExecutor.shutdown();
        if (webView != null) {
            webView.stopLoading();
            webView.loadUrl("about:blank");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}