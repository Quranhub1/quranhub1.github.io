package com.quranhub.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Log;

public class PrayerAlarmReceiver extends BroadcastReceiver {
    private static final String PREFS = "quranhub_prayer_reminders";
    private static final String RINGTONE_PREF = "adhan_ringtone";
    public static final String DEFAULT_RINGTONE = "adhan";
    private static final String[] RINGTONE_IDS = {
        "adhan", "nasheed_1", "nasheed_2", "nasheed_3", "nasheed_4", "nasheed_5", "adhan_01", "adhan_02", "adhan_03", "adhan_04", "adhan_05", "adhan_06", "adhan_07", "adhan_08", "adhan_09", "adhan_10", "adhan_11", "adhan_12", "adhan_13", "adhan_14", "adhan_15", "adhan_16", "adhan_17", "adhan_18", "adhan_19", "adhan_20"
    };

    @Override public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String prayer = intent.getStringExtra("prayer");
        long alarmAt = intent.getLongExtra("alarmAt", 0L);
        if (prayer == null || alarmAt <= 0L || System.currentTimeMillis() - alarmAt > 60L * 60L * 1000L) return;
        Intent alert = new Intent(context, PrayerAlertService.class);
        alert.putExtra("prayer", prayer);
        alert.putExtra("followUp", intent.getBooleanExtra("followUp", false));
        alert.putExtra("alarmAt", alarmAt);
        alert.putExtra("snoozed", intent.getBooleanExtra("snoozed", false));
        try {
            if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(alert);
            else context.startService(alert);
        } catch (RuntimeException error) {
            Log.e("QuranHubPrayer", "Could not start prayer alert service", error);
        }
        if (!intent.getBooleanExtra("followUp", false) && !"Test".equals(prayer) &&
            !intent.getBooleanExtra("snoozed", false)) {
            PrayerReminderScheduler.scheduleSaved(context);
        }
    }

    public static void ensureNotificationChannels(Context context) {
        // PrayerAlertService owns a single silent notification channel; audio is played directly for 60 seconds.
    }

    public static boolean isValidRingtoneId(String id) {
        if (id == null) return false;
        for (String value : RINGTONE_IDS) if (value.equals(id)) return true;
        return false;
    }

    public static String getSelectedRingtoneId(Context context) {
        String value = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(RINGTONE_PREF, DEFAULT_RINGTONE);
        return isValidRingtoneId(value) ? value : DEFAULT_RINGTONE;
    }

    public static boolean setSelectedRingtoneId(Context context, String id) {
        if (!isValidRingtoneId(id) || ringtoneResource(context, id) == 0) return false;
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(RINGTONE_PREF, id).apply();
        return true;
    }

    public static int ringtoneResource(Context context, String id) {
        if (!isValidRingtoneId(id)) return 0;
        String resource = DEFAULT_RINGTONE.equals(id) ? "adhan" : "prayer_" + id;
        return context.getResources().getIdentifier(resource, "raw", context.getPackageName());
    }
}
