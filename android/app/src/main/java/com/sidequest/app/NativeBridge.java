package com.sidequest.app;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.util.Enumeration;

/**
 * Methods the web app can call as window.SideQuestNative.*. JavaScript calls arrive on a
 * background thread, so anything that touches the UI or asks for permissions posts to the main thread.
 */
public class NativeBridge implements SensorEventListener {
    private static final String PERM_ACTIVITY = "android.permission.ACTIVITY_RECOGNITION";
    private static final String PERM_NOTIFICATIONS = "android.permission.POST_NOTIFICATIONS";

    private final MainActivity activity;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final SensorManager sensors;
    private final Sensor stepSensor;
    private volatile float stepTotal = -1f;
    private boolean listening = false;
    private int nextNotificationId = 100;

    NativeBridge(MainActivity activity, WebView web) {
        this.activity = activity;
        this.sensors = (SensorManager) activity.getSystemService(Context.SENSOR_SERVICE);
        this.stepSensor = sensors != null ? sensors.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) : null;
    }

    @JavascriptInterface
    public String appVersion() {
        try {
            return activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "1.0";
        }
    }

    // ---------- step counter ----------

    @JavascriptInterface
    public boolean hasStepSensor() {
        return stepSensor != null;
    }

    @JavascriptInterface
    public boolean stepPermissionGranted() {
        return Build.VERSION.SDK_INT < 29 || activity.checkSelfPermission(PERM_ACTIVITY) == PackageManager.PERMISSION_GRANTED;
    }

    @JavascriptInterface
    public void startStepSensor() {
        main.post(new Runnable() {
            @Override
            public void run() {
                if (stepSensor == null || listening) return;
                if (!stepPermissionGranted()) {
                    activity.requestPermissions(new String[] { PERM_ACTIVITY }, MainActivity.REQ_ACTIVITY);
                    return;
                }
                registerStepListener();
            }
        });
    }

    void registerStepListener() {
        if (stepSensor != null && sensors != null && !listening) {
            listening = sensors.registerListener(this, stepSensor, SensorManager.SENSOR_DELAY_NORMAL);
        }
    }

    void stopSteps() {
        if (listening && sensors != null) {
            sensors.unregisterListener(this);
            listening = false;
        }
    }

    /** Total steps since the phone last rebooted, or -1 before the sensor has reported. */
    @JavascriptInterface
    public float getStepTotal() {
        return stepTotal;
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (event.values != null && event.values.length > 0) stepTotal = event.values[0];
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
    }

    // ---------- notifications ----------

    @JavascriptInterface
    public boolean notificationsEnabled() {
        NotificationManager nm = (NotificationManager) activity.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return false;
        if (Build.VERSION.SDK_INT >= 33 && activity.checkSelfPermission(PERM_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
        return nm.areNotificationsEnabled();
    }

    @JavascriptInterface
    public void requestNotificationPermission() {
        main.post(new Runnable() {
            @Override
            public void run() {
                if (Build.VERSION.SDK_INT >= 33 && activity.checkSelfPermission(PERM_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    activity.requestPermissions(new String[] { PERM_NOTIFICATIONS }, MainActivity.REQ_NOTIFICATIONS);
                } else if (!notificationsEnabled()) {
                    try {
                        Intent settings = new Intent("android.settings.APP_NOTIFICATION_SETTINGS");
                        settings.putExtra("android.provider.extra.APP_PACKAGE", activity.getPackageName());
                        activity.startActivity(settings);
                    } catch (Exception e) {
                        // Older phones: nothing more we can do from here.
                    }
                }
            }
        });
    }

    @JavascriptInterface
    public void notify(String title, String body, String tag) {
        NotificationManager nm = (NotificationManager) activity.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        Intent open = new Intent(activity, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pending = PendingIntent.getActivity(activity, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            b = new Notification.Builder(activity, MainActivity.CHANNEL_ID);
        } else {
            b = new Notification.Builder(activity);
            b.setPriority(Notification.PRIORITY_HIGH);
            b.setDefaults(Notification.DEFAULT_ALL);
        }
        b.setSmallIcon(R.drawable.ic_stat_sidequest);
        b.setColor(0xFFC6F432);
        b.setContentTitle(title);
        b.setContentText(body);
        b.setStyle(new Notification.BigTextStyle().bigText(body));
        b.setAutoCancel(true);
        b.setContentIntent(pending);
        try {
            nm.notify(nextNotificationId++, b.build());
        } catch (SecurityException e) {
            // Notification permission not granted.
        }
    }

    // ---------- haptics ----------

    /** "40" vibrates for 40 ms; "0,40,60,40" plays a wait/vibrate pattern. */
    @JavascriptInterface
    public void vibrate(String pattern) {
        Vibrator v = (Vibrator) activity.getSystemService(Context.VIBRATOR_SERVICE);
        if (v == null || !v.hasVibrator()) return;
        try {
            String[] parts = (pattern == null ? "30" : pattern).split(",");
            if (parts.length == 1) {
                long ms = Math.max(1, Math.min(1000, Long.parseLong(parts[0].trim())));
                if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
                else v.vibrate(ms);
            } else {
                long[] timings = new long[parts.length];
                for (int i = 0; i < parts.length; i++) timings[i] = Math.max(0, Math.min(1000, Long.parseLong(parts[i].trim())));
                if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createWaveform(timings, -1));
                else v.vibrate(timings, -1);
            }
        } catch (Exception e) {
            // Bad pattern from the web side: ignore.
        }
    }

    // ---------- network ----------

    /** This phone's Wi-Fi IPv4 address (e.g. 192.168.1.57), used to search the local network for hubs. */
    @JavascriptInterface
    public String getLocalIp() {
        String fallback = "";
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            while (ifaces != null && ifaces.hasMoreElements()) {
                NetworkInterface iface = ifaces.nextElement();
                if (!iface.isUp() || iface.isLoopback()) continue;
                String name = iface.getName();
                Enumeration<InetAddress> addrs = iface.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress a = addrs.nextElement();
                    if (!(a instanceof Inet4Address) || !a.isSiteLocalAddress()) continue;
                    String ip = a.getHostAddress();
                    if (name != null && (name.startsWith("wlan") || name.startsWith("ap") || name.startsWith("swlan"))) return ip;
                    if (fallback.length() == 0) fallback = ip;
                }
            }
        } catch (Exception e) {
            // No network.
        }
        return fallback;
    }

    @JavascriptInterface
    public void openUrl(final String url) {
        main.post(new Runnable() {
            @Override
            public void run() {
                try {
                    activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (Exception e) {
                    // No browser.
                }
            }
        });
    }

    @JavascriptInterface
    public void exitApp() {
        main.post(new Runnable() {
            @Override
            public void run() {
                activity.finish();
            }
        });
    }
}
