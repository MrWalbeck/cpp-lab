package com.rameez.cpplab;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

/** Migration only. Never creates an alarm or notification. */
public final class LearningUpgradeCleanup extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) removeOldData(context);
    }

    static void removeOldData(Context context) {
        final SharedPreferences removed = context.getSharedPreferences("cpp_lab_reminder", Context.MODE_PRIVATE);
        final SharedPreferences widgets = context.getSharedPreferences(Widgets.PREF, Context.MODE_PRIVATE);
        if (removed.getAll().isEmpty() && !widgets.contains("goal") && !widgets.contains("minutes") && !widgets.contains("streak") && !widgets.contains("level") && !widgets.contains("xp")) return;
        final Intent previous = new Intent("com.rameez.cpplab.DAILY_PRACTICE")
            .setClassName(context, "com.rameez.cpplab.ReminderReceiver");
        final PendingIntent alarm = PendingIntent.getBroadcast(context, 814, previous, PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
        if (alarm != null) {
            final AlarmManager scheduler = context.getSystemService(AlarmManager.class);
            if (scheduler != null) scheduler.cancel(alarm);
            alarm.cancel();
        }
        final NotificationManager notifications = context.getSystemService(NotificationManager.class);
        if (notifications != null) {
            notifications.cancel(815);
            if (Build.VERSION.SDK_INT >= 26) notifications.deleteNotificationChannel("practice_reminders");
        }
        context.deleteSharedPreferences("cpp_lab_reminder");
        widgets.edit().remove("goal").remove("minutes").remove("streak").remove("level").remove("xp").apply();
    }
}
