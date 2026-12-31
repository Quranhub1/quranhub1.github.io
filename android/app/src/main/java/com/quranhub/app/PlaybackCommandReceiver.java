package com.quranhub.app;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/** Routes notification transport actions to the live playback bridge without launching an Activity. */
public final class PlaybackCommandReceiver extends BroadcastReceiver {
    static final String ACTION_NOTIFICATION_COMMAND = "com.quranhub.app.NOTIFICATION_PLAYBACK_COMMAND";
    static final String ACTION_PLAYBACK_COMMAND = "com.quranhub.app.PLAYBACK_COMMAND";
    static final String EXTRA_COMMAND = "playbackCommand";

    static PendingIntent pendingIntent(Context context, String command, int requestCode) {
        Intent intent = new Intent(context, PlaybackCommandReceiver.class);
        intent.setAction(ACTION_NOTIFICATION_COMMAND);
        intent.putExtra(EXTRA_COMMAND, command);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(context, requestCode, intent, flags);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !ACTION_NOTIFICATION_COMMAND.equals(intent.getAction())) return;
        String command = intent.getStringExtra(EXTRA_COMMAND);
        if (!("play".equals(command) || "pause".equals(command) || "toggle".equals(command) ||
              "previous".equals(command) || "next".equals(command))) return;
        Intent delivery = new Intent(ACTION_PLAYBACK_COMMAND);
        delivery.setPackage(context.getPackageName());
        delivery.putExtra(EXTRA_COMMAND, command);
        context.sendBroadcast(delivery);
    }
}
