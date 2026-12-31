package com.quranhub.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import androidx.media.app.NotificationCompat.MediaStyle;
import android.support.v4.media.session.MediaSessionCompat;

public final class PlaybackKeepAliveService extends Service {
    static final String ACTION_START = "com.quranhub.app.PLAYBACK_KEEPALIVE_START";
    static final String ACTION_PAUSE = "com.quranhub.app.PLAYBACK_KEEPALIVE_PAUSE";
    static final String ACTION_STOP = "com.quranhub.app.PLAYBACK_KEEPALIVE_STOP";
    static final String EXTRA_TITLE = "title";
    static final String EXTRA_ARTIST = "artist";
    static final String EXTRA_SESSION_TOKEN = "mediaSessionToken";
    static final String CHANNEL_ID = "quranhub_media_playback";
    static final int NOTIFICATION_ID = 7301;
    private PowerManager.WakeLock playbackWakeLock;

    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "QuranHub playback", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Keeps active Quran recitation playing in the background");
            channel.setShowBadge(false);
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) manager.createNotificationChannel(channel);
        }
    }

    private PendingIntent activityAction(String action, int requestCode) {
        Intent intent = new Intent(this, MainActivity.class);
        intent.setAction(action);
        intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(this, requestCode, intent, flags);
    }

    private Notification createNotification(String title, String artist, MediaSessionCompat.Token sessionToken) {
        ensureNotificationChannel();
        Intent open = new Intent(this, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent contentIntent = PendingIntent.getActivity(this, 7300, open, flags);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_launcher)
            .setContentTitle(title == null || title.trim().isEmpty() ? "QuranHub" : title)
            .setContentText(artist == null || artist.trim().isEmpty() ? "Quran recitation" : artist)
            .setSubText("Playing in the background")
            .setContentIntent(contentIntent)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(true).setSilent(true).setOngoing(true)
            .addAction(new NotificationCompat.Action(android.R.drawable.ic_media_previous, "Previous", activityAction("com.quranhub.app.MEDIA_PREVIOUS", 7302)))
            .addAction(new NotificationCompat.Action(android.R.drawable.ic_media_pause, "Pause", activityAction("com.quranhub.app.MEDIA_PAUSE", 7303)))
            .addAction(new NotificationCompat.Action(android.R.drawable.ic_media_next, "Next", activityAction("com.quranhub.app.MEDIA_NEXT", 7304)));
        if (sessionToken != null) builder.setStyle(new MediaStyle().setMediaSession(sessionToken).setShowActionsInCompactView(0, 1, 2));
        return builder.build();
    }

    private void acquirePlaybackWakeLock() {
        if (playbackWakeLock != null && playbackWakeLock.isHeld()) return;
        PowerManager manager = (PowerManager) getSystemService(POWER_SERVICE);
        if (manager == null) return;
        playbackWakeLock = manager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "QuranHub:AudioPlayback");
        playbackWakeLock.setReferenceCounted(false);
        playbackWakeLock.acquire();
    }

    private void releasePlaybackWakeLock() {
        if (playbackWakeLock != null && playbackWakeLock.isHeld()) playbackWakeLock.release();
        playbackWakeLock = null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? ACTION_STOP : intent.getAction();
        if (ACTION_PAUSE.equals(action)) {
            releasePlaybackWakeLock();
            stopForeground(false);
            stopSelf(startId);
            return START_NOT_STICKY;
        }
        if (ACTION_STOP.equals(action)) {
            releasePlaybackWakeLock();
            stopForeground(true);
            stopSelf(startId);
            return START_NOT_STICKY;
        }
        String title = intent == null ? "QuranHub" : intent.getStringExtra(EXTRA_TITLE);
        String artist = intent == null ? "Quran recitation" : intent.getStringExtra(EXTRA_ARTIST);
        MediaSessionCompat.Token sessionToken = intent == null ? null : (MediaSessionCompat.Token) intent.getParcelableExtra(EXTRA_SESSION_TOKEN);
        startForeground(NOTIFICATION_ID, createNotification(title, artist, sessionToken));
        acquirePlaybackWakeLock();
        return START_NOT_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // Keep audio service alive when the app is dismissed from Recents.
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        releasePlaybackWakeLock();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
