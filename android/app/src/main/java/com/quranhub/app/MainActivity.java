package com.quranhub.app;

import android.app.Activity;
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

import java.io.File;
import java.io.FileOutputStream;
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
    private final ExecutorService audioExecutor = Executors.newSingleThreadExecutor();

    private boolean isAllowedAudioHost(String host) {
        if (host == null) return false;
        String h = host.toLowerCase();
        return h.equals("audio.qurancdn.com") || h.equals("verses.quran.com") ||
            h.equals("download.quranicaudio.com") || h.equals("quranicaudio.com") ||
            h.endsWith(".quranicaudio.com") || h.endsWith(".qurancdn.com");
    }

    private WebResourceResponse interceptAppAsset(Uri uri) {
        if (uri != null && (uri.getPath() == null || "/".equals(uri.getPath()))) uri = Uri.parse(HOME);
        return assetLoader.shouldInterceptRequest(uri);
    }

    private final class QuranHubBridge {
        @JavascriptInterface
        public String getAudioUrl(String key) {
            if (key == null || !key.matches("[0-9]{1,3}:[0-9]{1,3}") || audioDirectory == null) return null;
            String fileName = "audio_" + key.replace(':', '_') + ".mp3";
            File saved = new File(audioDirectory, fileName);
            if (!saved.isFile() || saved.length() < 1024) return null;
            return HOME.substring(0, HOME.lastIndexOf('/')) + "/offline-audio/" + fileName;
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
                try {
                    URL url = new URL(audioUrl);
                    if (!"https".equalsIgnoreCase(url.getProtocol()) || !isAllowedAudioHost(url.getHost()))
                        throw new IllegalArgumentException("Audio host is not approved");
                    String fileName = "audio_" + key.replace(':', '_') + ".mp3";
                    File destination = new File(audioDirectory, fileName);
                    if (destination.isFile() && destination.length() > 0) {
                        notifyAudioSaved(key, fileName);
                        return;
                    }
                    connection = (HttpURLConnection) url.openConnection();
                    connection.setConnectTimeout(20000);
                    connection.setReadTimeout(60000);
                    connection.setInstanceFollowRedirects(true);
                    connection.setRequestProperty("User-Agent", "QuranHub Android");
                    int status = connection.getResponseCode();
                    if (status < 200 || status >= 300 || !isAllowedAudioHost(connection.getURL().getHost()))
                        throw new IllegalStateException("Audio server returned HTTP " + status);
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
                    if (!temporary.renameTo(destination)) throw new IllegalStateException("Could not save audio file");
                    notifyAudioSaved(key, fileName);
                } catch (Exception error) {
                    if (temporary != null) temporary.delete();
                    notifyAudioFailure(key, error.getMessage() == null ? "Audio download failed" : error.getMessage());
                } finally {
                    if (connection != null) connection.disconnect();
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
        audioDirectory = new File(getFilesDir(), "offline-audio");
        if (!audioDirectory.exists()) audioDirectory.mkdirs();

        assetLoader = new WebViewAssetLoader.Builder()
            .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this))
            .addPathHandler("/offline-audio/", new WebViewAssetLoader.InternalStoragePathHandler(this, audioDirectory))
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
