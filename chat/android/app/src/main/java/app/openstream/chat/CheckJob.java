package app.openstream.chat;

import android.app.job.JobParameters;
import android.app.job.JobService;
import android.content.SharedPreferences;
import android.webkit.CookieManager;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONObject;

/** Asks the person's own server what is waiting. Runs about every 15 minutes while the app is closed. */
public final class CheckJob extends JobService {
    private static final int LIMIT = 256 * 1024;

    @Override public boolean onStartJob(JobParameters job) {
        SharedPreferences store = Notices.store(this);
        String origin = store.getString("server", "");
        long after = store.getLong("after", -1);
        String cookie = origin.isEmpty() ? null : CookieManager.getInstance().getCookie(origin);
        if (cookie == null || MainActivity.showing) return false;
        new Thread(() -> {
            try { check(origin, cookie, after); } catch (Exception ignored) { } // The next round tries again.
            jobFinished(job, false);
        }).start();
        return true;
    }

    private void check(String origin, String cookie, long after) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(origin + "/api/waiting" + (after < 0 ? "" : "?after=" + after)).openConnection();
        try {
            c.setConnectTimeout(15000);
            c.setReadTimeout(15000);
            c.setInstanceFollowRedirects(false); // The sign-in cookie must never reach another address.
            c.setRequestProperty("Cookie", cookie);
            int status = c.getResponseCode();
            if (status == 401) { Notices.background(this, false); return; } // Signed out. Opening the app turns it on again.
            if (status != 200) return;
            ByteArrayOutputStream body = new ByteArrayOutputStream();
            try (InputStream in = c.getInputStream()) {
                byte[] part = new byte[8192];
                for (int n; (n = in.read(part)) > 0; ) { body.write(part, 0, n); if (body.size() > LIMIT) return; }
            }
            JSONObject d = new JSONObject(new String(body.toByteArray(), StandardCharsets.UTF_8));
            JSONArray items = d.getJSONArray("items");
            for (int i = 0; i < items.length(); i++) {
                JSONObject x = items.getJSONObject(i);
                Notices.show(this, x.getString("title"), x.getString("body"), String.valueOf(x.getLong("channel")));
            }
            Notices.seen(this, d.getLong("at"));
        } finally { c.disconnect(); }
    }

    @Override public boolean onStopJob(JobParameters job) { return false; }
}
