package com.quranhub.app;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

public class PrayerAlertService extends Service {
    private static final String TAG = "QuranHubPrayer";
    private static final String CHANNEL = "quranhub_prayer_alert_v2";
    private static final int NOTIFICATION_ID = 74001;
    private static final long RING_DURATION_MS = 60_000L;
    private static final long SNOOZE_DURATION_MS = 10L * 60L * 1000L;
    private static final String ACTION_SNOOZE = "com.quranhub.app.PRAYER_SNOOZE";
    private static final String ACTION_DISMISS = "com.quranhub.app.PRAYER_DISMISS";
    private final Handler handler = new Handler(Looper.getMainLooper());
    private MediaPlayer player;
    private Runnable stopRinging;
    private String currentPrayer = "Prayer";
    private boolean currentFollowUp;

    @Override public void onCreate() {
        super.onCreate();
        createChannel();
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) { stopSelf(startId); return START_NOT_STICKY; }
        currentPrayer = intent.getStringExtra("prayer") == null ? currentPrayer : intent.getStringExtra("prayer");
        currentFollowUp = intent.getBooleanExtra("followUp", currentFollowUp);
        String action = intent.getAction();
        if (ACTION_SNOOZE.equals(action)) {
            scheduleSnooze();
            dismissAndStop();
            return START_NOT_STICKY;
        }
        if (ACTION_DISMISS.equals(action)) {
            dismissAndStop();
            return START_NOT_STICKY;
        }

        if (currentPrayer == null) currentPrayer = "Prayer";
        boolean test = "Test".equals(currentPrayer);
        String title = test ? "Adhan test" : (currentFollowUp ? currentPrayer + " prayer reminder" : currentPrayer + " prayer time");
        String body = test ? "Scheduled QuranHub Adhan test." :
            (currentFollowUp ? "It has been 15 minutes since " + currentPrayer + " time." : "It is time for " + currentPrayer + ".");
        Intent open = new Intent(this, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent tap = PendingIntent.getActivity(this, 74002, open, pendingFlags);

        Intent snooze = new Intent(this, PrayerAlertService.class).setAction(ACTION_SNOOZE);
        snooze.putExtra("prayer", currentPrayer).putExtra("followUp", currentFollowUp);
        PendingIntent snoozeAction = PendingIntent.getService(this, 74003, snooze, pendingFlags);
        Intent dismiss = new Intent(this, PrayerAlertService.class).setAction(ACTION_DISMISS);
        PendingIntent dismissAction = PendingIntent.getService(this, 74004, dismiss, pendingFlags);
        android.app.Notification notification = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_launcher)
            .setContentTitle(title).setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setOngoing(true).setAutoCancel(false).setContentIntent(tap)
            .addAction(R.drawable.ic_launcher, "Snooze 10 min", snoozeAction)
            .addAction(R.drawable.ic_launcher, "Dismiss", dismissAction)
            .build();

        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIFICATION_ID, notification, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
        startRinging();
        return START_NOT_STICKY;
    }

    private void startRinging() {
        stopRingingNow();
        String selected = PrayerAlarmReceiver.getSelectedRingtoneId(this);
        int resource = PrayerAlarmReceiver.ringtoneResource(this, selected);
        if (resource == 0) resource = PrayerAlarmReceiver.ringtoneResource(this, PrayerAlarmReceiver.DEFAULT_RINGTONE);
        if (resource == 0) { Log.e(TAG, "No bundled prayer ringtone resource"); return; }
        try {
            player = MediaPlayer.create(this, resource);
            if (player == null) { Log.e(TAG, "MediaPlayer could not open selected prayer ringtone"); return; }
            player.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            player.setLooping(true);
            player.setOnErrorListener((mp, what, extra) -> { Log.e(TAG, "Prayer ringtone playback error " + what + "/" + extra); stopRingingNow(); return true; });
            player.start();
            stopRinging = () -> { stopRingingNow(); stopForeground(false); };
            handler.postDelayed(stopRinging, RING_DURATION_MS);
        } catch (Exception error) {
            Log.e(TAG, "Could not play prayer ringtone", error);
            stopRingingNow();
        }
    }

    private void stopRingingNow() {
        if (stopRinging != null) { handler.removeCallbacks(stopRinging); stopRinging = null; }
        if (player != null) {
            try { if (player.isPlaying()) player.stop(); } catch (Exception ignored) {}
            try { player.release(); } catch (Exception ignored) {}
            player = null;
        }
    }

    private void scheduleSnooze() {
        long at = System.currentTimeMillis() + SNOOZE_DURATION_MS;
        Intent alarm = new Intent(this, PrayerAlarmReceiver.class);
        alarm.setAction("com.quranhub.app.PRAYER_ALARM");
        alarm.putExtra("prayer", currentPrayer);
        alarm.putExtra("followUp", currentFollowUp);
        alarm.putExtra("snoozed", true);
        alarm.putExtra("alarmAt", at);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pending = PendingIntent.getBroadcast(this, 74999, alarm, flags);
        AlarmManager alarms = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        try {
            if (Build.VERSION.SDK_INT >= 23) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
            else alarms.setExact(AlarmManager.RTC_WAKEUP, at, pending);
        } catch (SecurityException denied) {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
            Log.w(TAG, "Exact alarm unavailable; snooze scheduled with idle-tolerant alarm");
        }
        Log.i(TAG, "Prayer alert snoozed for 10 minutes: " + currentPrayer);
    }

    private void dismissAndStop() {
        stopRingingNow();
        NotificationManagerCompat.from(this).cancel(NOTIFICATION_ID);
        stopForeground(true);
        stopSelf();
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null || manager.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Prayer alerts", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("Prayer Adhan and reminder alerts with snooze and dismiss actions");
        channel.setSound(null, null);
        manager.createNotificationChannel(channel);
    }

    @Override public void onDestroy() {
        stopRingingNow();
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
