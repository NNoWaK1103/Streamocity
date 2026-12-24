package app.openstream.chat;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

/** Message notifications, whether the page asks for them or the background check finds something. */
final class Notices {
    private static final int JOB = 1;
    private static final long EVERY = 15 * 60 * 1000L; // The shortest Android allows.

    private Notices() { }

    static SharedPreferences store(Context c) { return c.getSharedPreferences("MainActivity", Context.MODE_PRIVATE); }

    /** One notification for each channel. Repeating it updates the text without a second sound. */
    static void show(Context c, String title, String body, String channel) {
        NotificationManager m = c.getSystemService(NotificationManager.class);
        if (!m.areNotificationsEnabled()) return;
        m.createNotificationChannel(new NotificationChannel("messages", c.getString(R.string.messages), NotificationManager.IMPORTANCE_DEFAULT));
        Intent target = new Intent(c, MainActivity.class).putExtra("channel", channel);
        PendingIntent open = PendingIntent.getActivity(c, channel.hashCode(), target, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        m.notify("c" + channel, 2, new Notification.Builder(c, "messages").setSmallIcon(R.drawable.logo).setContentTitle(title).setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body)).setContentIntent(open).setAutoCancel(true).build());
    }

    static void background(Context c, boolean on) {
        JobScheduler jobs = c.getSystemService(JobScheduler.class);
        if (!on) { jobs.cancel(JOB); return; }
        // Asking again would restart the waiting time, so an existing one is left alone.
        if (jobs.getPendingJob(JOB) == null) jobs.schedule(new JobInfo.Builder(JOB, new ComponentName(c, CheckJob.class)).setPeriodic(EVERY).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build());
    }

    /** Remembers the newest message this device already knows about. */
    static synchronized void seen(Context c, long id) {
        SharedPreferences s = store(c);
        if (id > s.getLong("after", -1)) s.edit().putLong("after", id).apply();
    }
}
