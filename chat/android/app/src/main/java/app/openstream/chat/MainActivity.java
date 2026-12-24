package app.openstream.chat;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.List;

public final class MainActivity extends Activity {
    /** True while the person is looking at the app, so the background check stays quiet. */
    static volatile boolean showing;
    private static final int MEDIA = 1, FILES = 2, NOTIFY = 3;
    private FrameLayout root;
    private WebView web;
    private String origin = "";
    private PermissionRequest pending;
    private ValueCallback<Uri[]> chooser;
    private boolean visible, failed, loaded;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        root = new FrameLayout(this);
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            }
            return v.onApplyWindowInsets(insets);
        });
        setContentView(root);
        String saved = getPreferences(MODE_PRIVATE).getString("server", "");
        if (saved.isEmpty()) setup(""); else { origin = saved; String to = target(getIntent()); open(to.isEmpty() ? "/" : "/" + to); }
    }

    /** Where a tapped notification leads. Other apps can start this one too, so only a number is accepted. */
    private static String target(Intent i) {
        String channel = i == null ? null : i.getStringExtra("channel");
        return channel != null && channel.matches("\\d{1,16}") ? "#/c/" + channel : "";
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        String to = target(i);
        if (web == null || to.isEmpty()) return;
        // After Android closed the app, this arrives while the page is still loading.
        if (loaded) web.evaluateJavascript("location.hash='" + to + "'", null); else web.loadUrl(origin + "/" + to);
    }

    private void setup(String message) {
        closeWeb();
        origin = "";
        // What was seen on one server means nothing on the next.
        Notices.background(this, false);
        Notices.store(this).edit().remove("after").apply();
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        int pad = Math.round(24 * getResources().getDisplayMetrics().density);
        box.setPadding(pad, pad, pad, pad);
        TextView title = new TextView(this), error = new TextView(this);
        title.setText(R.string.setup_title); title.setTextSize(24);
        error.setText(message);
        EditText input = new EditText(this);
        input.setHint(R.string.setup_hint); input.setSingleLine(true);
        input.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_URI);
        Button go = new Button(this);
        go.setText(R.string.connect);
        go.setOnClickListener(v -> {
            try {
                Address a = Address.parse(input.getText().toString());
                origin = a.origin;
                getPreferences(MODE_PRIVATE).edit().putString("server", origin).apply();
                open(a.path);
            } catch (IllegalArgumentException e) { error.setText(e.getMessage()); }
        });
        for (View v : new View[]{title, input, error, go}) box.addView(v, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        root.removeAllViews();
        root.addView(box);
    }

    private void offline() {
        failed = true;
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL); box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(getColor(R.color.ink));
        TextView text = new TextView(this);
        text.setText(R.string.unreachable); text.setGravity(Gravity.CENTER); text.setTextSize(18);
        Button retry = new Button(this), change = new Button(this);
        retry.setText(R.string.retry); retry.setOnClickListener(v -> { root.removeView(box); failed = false; web.loadUrl(origin + "/"); });
        change.setText(R.string.change); change.setOnClickListener(v -> setup(""));
        for (View v : new View[]{text, retry, change}) box.addView(v, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        root.addView(box);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void open(String path) {
        closeWeb();
        failed = loaded = false;
        // Test builds only: lets the emulator check look inside the page.
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.ink));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        // Navigation is locked to the chosen server, so only that server's page reaches this bridge.
        web.addJavascriptInterface(new Bridge(), "OpenStreamApp");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (Address.same(origin, r.getUrl().toString())) return false;
                String scheme = r.getUrl().getScheme();
                if ("https".equals(scheme) || "http".equals(scheme)) try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (ActivityNotFoundException ignored) { }
                return true;
            }
            @Override public void onPageFinished(WebView v, String url) { loaded = Address.same(origin, url); }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame() && !failed) offline(); }
            @Override public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) { call(false); open("/"); return true; }
        });
        web.setWebChromeClient(new WebChromeClient() {
            private View full;
            private CustomViewCallback done;
            @Override public void onPermissionRequest(PermissionRequest r) { runOnUiThread(() -> media(r)); }
            @Override public void onPermissionRequestCanceled(PermissionRequest r) { if (pending == r) pending = null; }
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> result, FileChooserParams p) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = result;
                try { startActivityForResult(p.createIntent().putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE), FILES); }
                catch (ActivityNotFoundException e) { chooser = null; return false; }
                return true;
            }
            @Override public void onShowCustomView(View v, CustomViewCallback callback) { full = v; done = callback; v.setBackgroundColor(0xff000000); root.addView(v); }
            @Override public void onHideCustomView() { if (full != null) root.removeView(full); full = null; if (done != null) done.onCustomViewHidden(); done = null; }
        });
        web.setDownloadListener((url, agent, disposition, type, length) -> {
            if (!Address.same(origin, url)) return;
            String name = URLUtil.guessFileName(url, disposition, type);
            getSystemService(DownloadManager.class).enqueue(new DownloadManager.Request(Uri.parse(url)).addRequestHeader("Cookie", CookieManager.getInstance().getCookie(url)).setTitle(name)
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED).setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name));
        });
        root.removeAllViews();
        root.addView(web);
        web.loadUrl(origin + path);
    }

    private void closeWeb() { if (web == null) return; call(false); root.removeView(web); web.destroy(); web = null; }

    private void media(PermissionRequest r) {
        if (!Address.same(origin, r.getOrigin().toString())) { r.deny(); return; }
        List<String> need = new ArrayList<>();
        for (String x : r.getResources()) {
            String p = PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x) ? Manifest.permission.RECORD_AUDIO : PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(x) ? Manifest.permission.CAMERA : null;
            if (p != null && checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) need.add(p);
        }
        if (need.isEmpty()) { grant(r); return; }
        if (pending != null) pending.deny();
        pending = r;
        requestPermissions(need.toArray(new String[0]), MEDIA);
    }

    private void grant(PermissionRequest r) {
        List<String> ok = new ArrayList<>();
        for (String x : r.getResources()) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x) && checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) ok.add(x);
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(x) && checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) ok.add(x);
        }
        if (ok.isEmpty()) r.deny(); else r.grant(ok.toArray(new String[0]));
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) { if (code == MEDIA && pending != null) { PermissionRequest r = pending; pending = null; grant(r); } }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        if (code != FILES || chooser == null) return;
        Uri[] picked = null;
        if (result == RESULT_OK && data != null) {
            if (data.getClipData() != null) { picked = new Uri[data.getClipData().getItemCount()]; for (int i = 0; i < picked.length; i++) picked[i] = data.getClipData().getItemAt(i).getUri(); }
            else if (data.getData() != null) picked = new Uri[]{data.getData()};
        }
        chooser.onReceiveValue(picked);
        chooser = null;
    }

    private void call(boolean on) {
        Intent service = new Intent(this, CallService.class);
        AudioManager audio = getSystemService(AudioManager.class);
        if (on && visible) { startForegroundService(service); audio.setMode(AudioManager.MODE_IN_COMMUNICATION); getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); }
        else if (!on) { stopService(service); audio.setMode(AudioManager.MODE_NORMAL); getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); }
    }

    private final class Bridge {
        @JavascriptInterface public void call(boolean on) { runOnUiThread(() -> MainActivity.this.call(on)); }
        @JavascriptInterface public void askNotify() { runOnUiThread(() -> { if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIFY); }); }
        @JavascriptInterface public void notify(String title, String body, String channel) {
            Notices.show(MainActivity.this, title, body, channel);
        }
        @JavascriptInterface public void background(boolean on) { Notices.background(MainActivity.this, on); }
        @JavascriptInterface public void seen(String id) { if (id.matches("\\d{1,16}")) Notices.seen(MainActivity.this, Long.parseLong(id)); }
    }

    @Override protected void onStart() { super.onStart(); visible = true; showing = true; }
    @Override protected void onStop() { visible = false; showing = false; CookieManager.getInstance().flush(); super.onStop(); }
    @Override protected void onDestroy() { closeWeb(); super.onDestroy(); }

    @SuppressLint("GestureBackNavigation") // The manifest opts out of predictive back, so this still runs.
    @Override public void onBackPressed() {
        if (web == null || failed) { moveTaskToBack(true); return; }
        // Close whatever is open in the page first, then leave the app running in the background.
        web.evaluateJavascript("(()=>{const x=document.fullscreenElement?(document.exitFullscreen(),1):document.querySelector('dialog[open]')?.dispatchEvent(new Event('cancel',{cancelable:true}))!==undefined?1:document.querySelector('.shade')?.click()===undefined&&document.querySelector('.shade')?1:0;return x})()", r -> { if (!"1".equals(r)) moveTaskToBack(true); });
    }
}
