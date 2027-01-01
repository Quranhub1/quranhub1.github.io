package com.quranhub.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

public class PrayerAlarmReceiver extends BroadcastReceiver {
    private static final String ADHAN_CHANNEL_PREFIX = "quranhub_adhan_";
    private static final String REMINDER_CHANNEL = "quranhub_prayer_followup";
    private static final String PREFS = "quranhub_prayer_reminders";
    private static final String RINGTONE_PREF = "adhan_ringtone";
    public static final String DEFAULT_RINGTONE = "adhan";
    private static final String[] RINGTONE_IDS = {
        "adhan", "nasheed_1", "nasheed_2", "nasheed_3", "nasheed_4", "nasheed_5"
    };

    @Override public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String prayer = intent.getStringExtra("prayer");
        boolean followUp = intent.getBooleanExtra("followUp", false);
        long alarmAt = intent.getLongExtra("alarmAt", 0);
        if (prayer == null || alarmAt <= 0 || System.currentTimeMillis() - alarmAt > 60L * 60L * 1000L) return;
        createChannels(context);
        String selected = getSelectedRingtoneId(context);
        String channel = followUp ? REMINDER_CHANNEL : adhanChannelId(selected);
        boolean testAlarm = "Test".equals(prayer);
        String title = testAlarm ? "Adhan test" : (followUp ? prayer + " prayer reminder" : prayer + " prayer time");
        String body = testAlarm ? "This is your scheduled QuranHub Adhan test." :
            (followUp ? "It has been 15 minutes since " + prayer + " time." : "It is time for " + prayer + ".");
        Intent open = new Intent(context, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent tap = PendingIntent.getActivity(context, prayer.hashCode(), open, flags);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, channel)
            .setSmallIcon(R.drawable.ic_launcher).setContentTitle(title).setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_MAX).setCategory(NotificationCompat.CATEGORY_ALARM)
            .setAutoCancel(true).setContentIntent(tap);
        if (Build.VERSION.SDK_INT < 26 && !followUp) {
            Uri sound = ringtoneUri(context, selected);
            if (sound != null) builder.setSound(sound, AudioManager.STREAM_ALARM);
        }
        android.app.Notification notification = builder.build();
        try { NotificationManagerCompat.from(context).notify((int)(alarmAt / 60000L), notification); }
        catch (SecurityException ignored) { }
        if (!followUp && !testAlarm) PrayerReminderScheduler.scheduleSaved(context);
    }

    public static boolean isValidRingtoneId(String id) {
        if (id == null) return false;
        for (String value : RINGTONE_IDS) if (value.equals(id)) return true;
        return false;
    }

    public static String getSelectedRingtoneId(Context context) {
        String value = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString(RINGTONE_PREF, DEFAULT_RINGTONE);
        return isValidRingtoneId(value) ? value : DEFAULT_RINGTONE;
    }

    public static boolean setSelectedRingtoneId(Context context, String id) {
        if (!isValidRingtoneId(id) || ringtoneResource(context, id) == 0) return false;
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString(RINGTONE_PREF, id).apply();
        ensureNotificationChannels(context);
        return true;
    }

    public static int ringtoneResource(Context context, String id) {
        if (!isValidRingtoneId(id)) return 0;
        String resource = DEFAULT_RINGTONE.equals(id) ? "adhan" : "prayer_" + id;
        return context.getResources().getIdentifier(resource, "raw", context.getPackageName());
    }

    public static void ensureNotificationChannels(Context context) { createChannels(context); }

    private static String adhanChannelId(String ringtoneId) {
        return ADHAN_CHANNEL_PREFIX + (isValidRingtoneId(ringtoneId) ? ringtoneId : DEFAULT_RINGTONE);
    }

    private static Uri ringtoneUri(Context context, String ringtoneId) {
        int resource = ringtoneResource(context, ringtoneId);
        if (resource == 0) resource = ringtoneResource(context, DEFAULT_RINGTONE);
        return resource == 0 ? null : Uri.parse("android.resource://" + context.getPackageName() + "/" + resource);
    }

    private static AudioAttributes alarmAudioAttributes() {
        return new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();
    }

    private static String ringtoneLabel(String id) {
        switch (id) {
            case "nasheed_1": return "Alhamdulilah";
            case "nasheed_2": return "Fedai";
            case "nasheed_3": return "Ramadan Masnavi";
            case "nasheed_4": return "Praise God Before Dawn";
            case "nasheed_5": return "Azaan Maahur";
            default: return "Arabic Adhan";
        }
    }

    private static void createChannels(Context context) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        String selected = getSelectedRingtoneId(context);
        String channelId = adhanChannelId(selected);
        Uri sound = ringtoneUri(context, selected);
        String channelName = "Prayer ringtone · " + ringtoneLabel(selected);
        NotificationChannel azan = new NotificationChannel(channelId, channelName, NotificationManager.IMPORTANCE_HIGH);
        azan.setDescription("Selected sound for the five daily prayer-time notifications");
        if (sound != null) azan.setSound(sound, alarmAudioAttributes());
        manager.createNotificationChannel(azan);

        NotificationChannel reminder = new NotificationChannel(REMINDER_CHANNEL, "Prayer reminders", NotificationManager.IMPORTANCE_HIGH);
        reminder.setDescription("Reminder 15 minutes after each prayer time");
        manager.createNotificationChannel(reminder);
    }
}
