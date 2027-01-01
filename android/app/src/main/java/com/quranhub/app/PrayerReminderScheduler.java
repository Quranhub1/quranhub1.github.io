package com.quranhub.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Log;
import com.batoulapps.adhan.CalculationMethod;
import com.batoulapps.adhan.CalculationParameters;
import com.batoulapps.adhan.Coordinates;
import com.batoulapps.adhan.data.DateComponents;
import com.batoulapps.adhan.Madhab;
import com.batoulapps.adhan.PrayerTimes;
import java.util.Calendar;
import java.util.Date;

public final class PrayerReminderScheduler {
    private static final String PREFS = "quranhub_prayer_reminders";
    private static final String TAG = "QuranHubPrayer";
    private static final String[] NAMES = {"Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"};
    // Stable slots ensure location/date changes always replace every pending alarm.
    private static final int REQUEST_BASE = 48100;
    private PrayerReminderScheduler() {}

    public static void saveLocation(Context context, double latitude, double longitude) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putBoolean("enabled", true).putFloat("latitude", (float) latitude)
            .putFloat("longitude", (float) longitude).apply();
        schedule(context, latitude, longitude);
    }

    public static boolean isEnabled(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("enabled", false);
    }

    // Temporary one-shot diagnostic: schedule the selected Adhan at the next local 01:10.
    // A changed target time replaces the prior test alarm instead of leaving a stale 01:00 alarm.
    public static void scheduleOneTimeTestAdhan(Context context) {
        android.content.SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        final String target = "01:10";
        if (target.equals(prefs.getString("one_time_test_adhan_scheduled_at", ""))) return;
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        Calendar test = Calendar.getInstance();
        test.set(Calendar.HOUR_OF_DAY, 1);
        test.set(Calendar.MINUTE, 10);
        test.set(Calendar.SECOND, 0);
        test.set(Calendar.MILLISECOND, 0);
        if (test.getTimeInMillis() <= System.currentTimeMillis() + 60000L) test.add(Calendar.DAY_OF_YEAR, 1);
        long at = test.getTimeInMillis();
        Intent intent = new Intent(context, PrayerAlarmReceiver.class);
        intent.setAction("com.quranhub.app.PRAYER_ALARM");
        intent.putExtra("prayer", "Test");
        intent.putExtra("followUp", false);
        intent.putExtra("alarmAt", at);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pending = PendingIntent.getBroadcast(context, 48999, intent, flags);
        try {
            if (Build.VERSION.SDK_INT >= 23) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
            else alarms.setExact(AlarmManager.RTC_WAKEUP, at, pending);
        } catch (SecurityException denied) {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
            Log.w(TAG, "Exact alarm access unavailable; one-time Adhan test uses idle-tolerant scheduling");
        }
        prefs.edit().putString("one_time_test_adhan_scheduled_at", target).apply();
        Log.i(TAG, "One-time Adhan test scheduled for " + test.getTime());
    }
    public static void cancelOneTimeTestAdhan(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        Intent intent = new Intent(context, PrayerAlarmReceiver.class);
        intent.setAction("com.quranhub.app.PRAYER_ALARM");
        int flags = PendingIntent.FLAG_NO_CREATE;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pending = PendingIntent.getBroadcast(context, 48999, intent, flags);
        if (pending != null) {
            if (alarms != null) alarms.cancel(pending);
            pending.cancel();
        }
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .remove("one_time_test_adhan_scheduled")
            .remove("one_time_test_adhan_scheduled_at").apply();
        Log.i(TAG, "Removed temporary one-time Adhan test alarm");
    }

    public static void scheduleSaved(Context context) {
        android.content.SharedPreferences p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (p.getBoolean("enabled", false)) schedule(context, p.getFloat("latitude", 0), p.getFloat("longitude", 0));
    }

    public static void schedule(Context context, double latitude, double longitude) {
        if (!Double.isFinite(latitude) || !Double.isFinite(longitude) ||
            Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return;
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        cancelScheduled(context);
        Calendar day = Calendar.getInstance();
        day.set(Calendar.HOUR_OF_DAY, 0); day.set(Calendar.MINUTE, 0);
        day.set(Calendar.SECOND, 0); day.set(Calendar.MILLISECOND, 0);
        Coordinates coordinates = new Coordinates(latitude, longitude);
        CalculationParameters params = CalculationMethod.MUSLIM_WORLD_LEAGUE.getParameters();
        params.madhab = Madhab.SHAFI;
        long now = System.currentTimeMillis();
        int scheduled = 0;
        for (int offset = 0; offset < 7; offset++) {
            Calendar date = (Calendar) day.clone();
            date.add(Calendar.DAY_OF_YEAR, offset);
            PrayerTimes times = new PrayerTimes(coordinates,
                new DateComponents(date.get(Calendar.YEAR), date.get(Calendar.MONTH) + 1, date.get(Calendar.DAY_OF_MONTH)), params);
            Date[] values = {times.fajr, times.dhuhr, times.asr, times.maghrib, times.isha};
            for (int i = 0; i < values.length; i++) {
                if (values[i] == null) continue;
                long at = values[i].getTime();
                if (at <= now + 5000) continue;
                scheduleOne(context, alarms, at, NAMES[i], offset, i, false);
                scheduleOne(context, alarms, at + 15L * 60L * 1000L, NAMES[i], offset, i, true);
                scheduled += 2;
            }
        }
        Log.i(TAG, "Scheduled " + scheduled + " prayer and follow-up alarms");
    }

    private static void cancelScheduled(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;

        // Cancel all stable slots regardless of the previous location or calculated prayer times.
        for (int dayOffset = 0; dayOffset < 7; dayOffset++) {
            for (int prayerIndex = 0; prayerIndex < NAMES.length; prayerIndex++) {
                cancelOne(context, alarms, REQUEST_BASE + dayOffset * 10 + prayerIndex * 2);
                cancelOne(context, alarms, REQUEST_BASE + dayOffset * 10 + prayerIndex * 2 + 1);
            }
        }

        // Remove alarms created by the earlier time-derived request-code scheme during upgrade.
        android.content.SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        Coordinates coordinates = new Coordinates(prefs.getFloat("latitude", 0), prefs.getFloat("longitude", 0));
        CalculationParameters params = CalculationMethod.MUSLIM_WORLD_LEAGUE.getParameters();
        params.madhab = Madhab.SHAFI;
        Calendar day = Calendar.getInstance();
        day.set(Calendar.HOUR_OF_DAY, 0); day.set(Calendar.MINUTE, 0);
        day.set(Calendar.SECOND, 0); day.set(Calendar.MILLISECOND, 0);
        for (int offset = -1; offset < 9; offset++) {
            Calendar date = (Calendar) day.clone();
            date.add(Calendar.DAY_OF_YEAR, offset);
            PrayerTimes times = new PrayerTimes(coordinates,
                new DateComponents(date.get(Calendar.YEAR), date.get(Calendar.MONTH) + 1, date.get(Calendar.DAY_OF_MONTH)), params);
            Date[] values = {times.fajr, times.dhuhr, times.asr, times.maghrib, times.isha};
            for (int i = 0; i < values.length; i++) {
                if (values[i] == null) continue;
                long at = values[i].getTime();
                cancelLegacyOne(context, alarms, at, i, false);
                cancelLegacyOne(context, alarms, at + 15L * 60L * 1000L, i, true);
            }
        }
    }

    private static void cancelOne(Context context, AlarmManager alarms, int request) {
        Intent intent = new Intent(context, PrayerAlarmReceiver.class);
        intent.setAction("com.quranhub.app.PRAYER_ALARM");
        int flags = PendingIntent.FLAG_NO_CREATE;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pending = PendingIntent.getBroadcast(context, request, intent, flags);
        if (pending != null) { alarms.cancel(pending); pending.cancel(); }
    }

    private static void cancelLegacyOne(Context context, AlarmManager alarms, long at, int index, boolean followUp) {
        int request = (int) ((at / 60000L) % 1000000L) * 10 + index * 2 + (followUp ? 1 : 0);
        cancelOne(context, alarms, request);
    }

    private static void scheduleOne(Context context, AlarmManager alarms, long at,
                                    String prayer, int dayOffset, int index, boolean followUp) {
        Intent intent = new Intent(context, PrayerAlarmReceiver.class);
        intent.setAction("com.quranhub.app.PRAYER_ALARM");
        intent.putExtra("prayer", prayer);
        intent.putExtra("followUp", followUp);
        intent.putExtra("alarmAt", at);
        int request = REQUEST_BASE + dayOffset * 10 + index * 2 + (followUp ? 1 : 0);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pending = PendingIntent.getBroadcast(context, request, intent, flags);
        try {
            if (Build.VERSION.SDK_INT >= 23) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
            else alarms.setExact(AlarmManager.RTC_WAKEUP, at, pending);
        } catch (SecurityException denied) {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
            Log.w(TAG, "Exact alarm access unavailable; scheduled in idle-tolerant mode");
        }
    }

    public static void disable(Context context) {
        cancelScheduled(context);
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("enabled", false).apply();
    }
}