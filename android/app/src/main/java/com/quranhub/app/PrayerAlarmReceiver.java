package com.quranhub.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Log;

public class PrayerAlarmReceiver extends BroadcastReceiver {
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
}
