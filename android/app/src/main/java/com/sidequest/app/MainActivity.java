package com.sidequest.app;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.Window;
import android.webkit.ConsoleMessage;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/**
 * SideQuest for Android: a full-screen WebView that runs the SideQuest app from the APK's assets,
 * plus a small native bridge (see {@link NativeBridge}) for notifications, the step sensor,
 * camera permission for QR scanning, the photo picker and the Wi-Fi address used to find hubs.
 */
public class MainActivity extends Activity {
    static final int REQ_CAMERA = 11;
    static final int REQ_NOTIFICATIONS = 12;
    static final int REQ_ACTIVITY = 13;
    static final int REQ_FILE = 21;
    static final String CHANNEL_ID = "quests";

    private WebView web;
    private NativeBridge bridge;
    private PermissionRequest pendingWebPermission;
    private ValueCallback<Uri[]> fileCallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Window window = getWindow();
        window.setStatusBarColor(0xFF0D0E17);
        window.setNavigationBarColor(0xFF0D0E17);

        createNotificationChannel();

        web = new WebView(this);
        web.setBackgroundColor(0xFF0D0E17);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setAllowFileAccessFromFileURLs(true);
        s.setAllowUniversalAccessFromFileURLs(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " SideQuestApp/1.0");

        bridge = new NativeBridge(this, web);
        web.addJavascriptInterface(bridge, "SideQuestNative");
        web.setWebViewClient(new LinkClient());
        web.setWebChromeClient(new ChromeClient());
        WebView.setWebContentsDebuggingEnabled(true);

        setContentView(web);
        web.loadUrl("file:///android_asset/www/index.html");
    }

    /** Keeps the app's own pages inside the WebView and sends any other link to the browser. */
    private class LinkClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if ("file".equals(uri.getScheme())) return false;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, uri));
            } catch (Exception e) {
                Log.w("SideQuest", "No app to open " + uri);
            }
            return true;
        }
    }

    /** Grants the camera to the page (for QR scanning and photo proof) and opens the photo picker. */
    private class ChromeClient extends WebChromeClient {
        @Override
        public void onPermissionRequest(final PermissionRequest request) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    handleWebPermission(request);
                }
            });
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = callback;
            Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
            pick.addCategory(Intent.CATEGORY_OPENABLE);
            pick.setType("image/*");
            try {
                startActivityForResult(Intent.createChooser(pick, "Choose a photo"), REQ_FILE);
            } catch (Exception e) {
                fileCallback = null;
                return false;
            }
            return true;
        }

        @Override
        public boolean onConsoleMessage(ConsoleMessage message) {
            Log.d("SideQuestWeb", message.message() + " (" + message.sourceId() + ":" + message.lineNumber() + ")");
            return true;
        }
    }

    void handleWebPermission(PermissionRequest request) {
        boolean wantsCamera = false;
        for (String r : request.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) wantsCamera = true;
        }
        if (!wantsCamera) {
            request.deny();
            return;
        }
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            request.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE });
        } else {
            if (pendingWebPermission != null) pendingWebPermission.deny();
            pendingWebPermission = request;
            requestPermissions(new String[] { Manifest.permission.CAMERA }, REQ_CAMERA);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        boolean granted = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
        if (requestCode == REQ_CAMERA && pendingWebPermission != null) {
            if (granted) pendingWebPermission.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE });
            else pendingWebPermission.deny();
            pendingWebPermission = null;
        } else if (requestCode == REQ_ACTIVITY && granted) {
            bridge.registerStepListener();
        } else if (requestCode == REQ_NOTIFICATIONS) {
            runJs("window.__sqLifecycle && window.__sqLifecycle('resume')");
        }
        super.onRequestPermissionsResult(requestCode, permissions, results);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE && fileCallback != null) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                result = new Uri[] { data.getData() };
            }
            fileCallback.onReceiveValue(result);
            fileCallback = null;
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    /** The web app decides what "back" means; if it has nothing to close, Android handles it. */
    @Override
    public void onBackPressed() {
        if (web == null) {
            superBack();
            return;
        }
        web.evaluateJavascript("(window.__sqBack ? String(window.__sqBack()) : 'false')", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String value) {
                if (value == null || !value.contains("true")) superBack();
            }
        });
    }

    void superBack() {
        super.onBackPressed();
    }

    @Override
    protected void onPause() {
        super.onPause();
        // The WebView keeps running in the background so live updates can still raise notifications.
        runJs("window.__sqLifecycle && window.__sqLifecycle('pause')");
    }

    @Override
    protected void onResume() {
        super.onResume();
        runJs("window.__sqLifecycle && window.__sqLifecycle('resume')");
    }

    @Override
    protected void onDestroy() {
        if (bridge != null) bridge.stopSteps();
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    void runJs(String js) {
        if (web != null) web.evaluateJavascript(js, null);
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Quests & rewards", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("New missions, approvals and redeemed rewards");
            channel.enableVibration(true);
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.createNotificationChannel(channel);
        }
    }
}
