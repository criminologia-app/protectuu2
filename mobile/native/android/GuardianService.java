package ao.protecttu.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.location.Location;
import android.location.LocationManager;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.media.ToneGenerator;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.telephony.SmsManager;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * PROTECTTÚ — Guardião em segundo plano.
 * Serviço em primeiro plano (notificação permanente) que lê o acelerómetro mesmo com o ecrã apagado
 * ou a app fechada. Movimento brusco -> pergunta «está bem?» -> sem resposta: sirene + SMS + localização.
 */
public class GuardianService extends Service implements SensorEventListener {
    public static final String PREFS = "protecttu_guardian";
    static final String CH_RUN = "guardian_run";
    static final String CH_ALERT = "guardian_alert";
    static final int ID_RUN = 1001;
    static final int ID_ASK = 1002;
    static final int ID_SOS = 1003;
    static final String ACT_OK = "ao.protecttu.app.GD_OK";
    static final String ACT_HELP = "ao.protecttu.app.GD_HELP";
    static final String ACT_STOP = "ao.protecttu.app.GD_STOP";
    public static volatile boolean running = false;

    private SensorManager sensors;
    private PowerManager.WakeLock wakeLock;
    private SharedPreferences prefs;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private ToneGenerator tone;
    private MediaPlayer siren;
    private boolean asking = false;
    private long lastTrigger = 0;
    private long askEnd = 0;
    private double threshold = 30;
    private int timeoutSec = 30;

    private final BroadcastReceiver actions = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            String a = intent.getAction();
            if (ACT_OK.equals(a)) {
                answerOk();
            } else if (ACT_HELP.equals(a)) {
                escalate();
            } else if (ACT_STOP.equals(a)) {
                stopAlarm();
            }
        }
    };

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            if (!asking) {
                return;
            }
            long left = (askEnd - System.currentTimeMillis()) / 1000;
            if (left <= 0) {
                escalate();
                return;
            }
            beep();
            handler.postDelayed(this, 1000);
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        createChannels();
        IntentFilter f = new IntentFilter();
        f.addAction(ACT_OK);
        f.addAction(ACT_HELP);
        f.addAction(ACT_STOP);
        ContextCompat.registerReceiver(this, actions, f, ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        loadConfig();
        Notification n = runningNotification();
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(ID_RUN, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(ID_RUN, n);
        }
        if (!running) {
            running = true;
            sensors = (SensorManager) getSystemService(SENSOR_SERVICE);
            Sensor acc = sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
            if (acc != null) {
                sensors.registerListener(this, acc, SensorManager.SENSOR_DELAY_GAME);
            }
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "protecttu:guardian");
            wakeLock.acquire();
        }
        return START_STICKY;
    }

    private JSONObject cfg() {
        try {
            return new JSONObject(prefs.getString("config", "{}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    private void loadConfig() {
        JSONObject c = cfg();
        threshold = c.optDouble("threshold", 30);
        timeoutSec = Math.max(10, c.optInt("timeout", 30));
    }

    private PendingIntent openApp(int code) {
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        return PendingIntent.getActivity(this, code, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private PendingIntent broadcast(String action, int code) {
        Intent i = new Intent(action).setPackage(getPackageName());
        return PendingIntent.getBroadcast(this, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private Notification runningNotification() {
        return new NotificationCompat.Builder(this, CH_RUN)
                .setSmallIcon(android.R.drawable.ic_dialog_alert)
                .setContentTitle("PROTECTTÚ — Guardião ativo")
                .setContentText("A vigiar movimentos bruscos em segundo plano")
                .setOngoing(true)
                .setContentIntent(openApp(0))
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .build();
    }

    @Override
    public void onSensorChanged(SensorEvent e) {
        if (asking) {
            return;
        }
        double g = Math.sqrt(e.values[0] * e.values[0] + e.values[1] * e.values[1] + e.values[2] * e.values[2]);
        long now = System.currentTimeMillis();
        if (g > threshold && now - lastTrigger > 60000) {
            lastTrigger = now;
            ask();
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
    }

    private void ask() {
        asking = true;
        askEnd = System.currentTimeMillis() + timeoutSec * 1000L;
        JSONObject c = cfg();
        String treat = "senhora".equals(c.optString("treatment")) ? "Senhora" : "Senhor";
        String name = c.optString("name", "");
        String title = name.isEmpty() ? "Está tudo bem?" : treat + " " + name + ", está bem?";
        Notification n = new NotificationCompat.Builder(this, CH_ALERT)
                .setSmallIcon(android.R.drawable.ic_dialog_alert)
                .setContentTitle(title)
                .setContentText("Movimento brusco detetado. Responda ou o S.O.S dispara.")
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setOngoing(true)
                .setAutoCancel(false)
                .setFullScreenIntent(openApp(1), true)
                .setContentIntent(openApp(1))
                .addAction(0, "Estou bem", broadcast(ACT_OK, 11))
                .addAction(0, "Preciso de ajuda", broadcast(ACT_HELP, 12))
                .build();
        post(ID_ASK, n);
        handler.removeCallbacks(tick);
        handler.post(tick);
    }

    private void answerOk() {
        asking = false;
        handler.removeCallbacks(tick);
        clear(ID_ASK);
    }

    private void escalate() {
        if (!asking && siren != null) {
            return;
        }
        asking = false;
        handler.removeCallbacks(tick);
        clear(ID_ASK);
        if (cfg().optBoolean("siren", true)) {
            startSiren();
        }
        Location loc = lastLocation();
        String link = loc != null
                ? "https://maps.google.com/?q=" + loc.getLatitude() + "," + loc.getLongitude()
                : "localização indisponível";
        boolean sent = sendSms(link);
        try {
            JSONObject p = new JSONObject();
            p.put("ts", System.currentTimeMillis());
            if (loc != null) {
                p.put("lat", loc.getLatitude());
                p.put("lng", loc.getLongitude());
            }
            prefs.edit().putString("pending_sos", p.toString()).apply();
        } catch (Exception ignored) {
        }
        Notification n = new NotificationCompat.Builder(this, CH_ALERT)
                .setSmallIcon(android.R.drawable.ic_dialog_alert)
                .setContentTitle("S.O.S disparado")
                .setContentText(sent ? "SMS enviados aos contactos." : "SMS não enviados (sem permissão ou sem contactos). Abra a app.")
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setOngoing(true)
                .setFullScreenIntent(openApp(2), true)
                .setContentIntent(openApp(2))
                .addAction(0, "Parar alarme", broadcast(ACT_STOP, 13))
                .build();
        post(ID_SOS, n);
    }

    private void startSiren() {
        try {
            AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
            am.setStreamVolume(AudioManager.STREAM_ALARM, am.getStreamMaxVolume(AudioManager.STREAM_ALARM), 0);
            Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (uri == null) {
                uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            }
            siren = new MediaPlayer();
            siren.setDataSource(this, uri);
            siren.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build());
            siren.setLooping(true);
            siren.prepare();
            siren.start();
        } catch (Exception e) {
            siren = null;
        }
        buzz(1500);
    }

    private void stopAlarm() {
        if (siren != null) {
            try {
                siren.stop();
                siren.release();
            } catch (Exception ignored) {
            }
            siren = null;
        }
        clear(ID_SOS);
    }

    private boolean sendSms(String link) {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        JSONObject c = cfg();
        JSONArray arr = c.optJSONArray("contacts");
        if (arr == null || arr.length() == 0) {
            return false;
        }
        String name = c.optString("name", "");
        String when = new SimpleDateFormat("dd/MM HH:mm", Locale.getDefault()).format(new Date());
        String text = "[EMERGÊNCIA PROTECTTÚ] " + (name.isEmpty() ? "Preciso" : name + " precisa")
                + " de ajuda imediata! Localização: " + link + " Hora: " + when;
        boolean any = false;
        SmsManager sm = Build.VERSION.SDK_INT >= 31 ? getSystemService(SmsManager.class) : SmsManager.getDefault();
        for (int i = 0; i < arr.length(); i++) {
            try {
                ArrayList<String> parts = sm.divideMessage(text);
                sm.sendMultipartTextMessage(arr.getString(i), null, parts, null, null);
                any = true;
            } catch (Exception ignored) {
            }
        }
        return any;
    }

    private Location lastLocation() {
        boolean fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        if (!fine && !coarse) {
            return null;
        }
        LocationManager lm = (LocationManager) getSystemService(LOCATION_SERVICE);
        Location best = null;
        String[] providers = {LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER};
        for (String p : providers) {
            try {
                Location l = lm.getLastKnownLocation(p);
                if (l != null && (best == null || l.getTime() > best.getTime())) {
                    best = l;
                }
            } catch (SecurityException | IllegalArgumentException ignored) {
            }
        }
        return best;
    }

    private void beep() {
        try {
            if (tone == null) {
                tone = new ToneGenerator(AudioManager.STREAM_ALARM, 100);
            }
            tone.startTone(ToneGenerator.TONE_PROP_BEEP, 250);
        } catch (Exception ignored) {
        }
        buzz(300);
    }

    @SuppressWarnings("deprecation")
    private void buzz(long ms) {
        try {
            Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (v == null) {
                return;
            }
            if (Build.VERSION.SDK_INT >= 26) {
                v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
            } else {
                v.vibrate(ms);
            }
        } catch (Exception ignored) {
        }
    }

    private void post(int id, Notification n) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        nm.notify(id, n);
    }

    private void clear(int id) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        nm.cancel(id);
    }

    private void createChannels() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            nm.createNotificationChannel(new NotificationChannel(CH_RUN, "Guardião (ativo)", NotificationManager.IMPORTANCE_LOW));
            NotificationChannel a = new NotificationChannel(CH_ALERT, "Alertas do Guardião", NotificationManager.IMPORTANCE_HIGH);
            a.enableVibration(true);
            nm.createNotificationChannel(a);
        }
    }

    @Override
    public void onDestroy() {
        running = false;
        asking = false;
        handler.removeCallbacksAndMessages(null);
        try {
            if (sensors != null) {
                sensors.unregisterListener(this);
            }
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
            unregisterReceiver(actions);
        } catch (Exception ignored) {
        }
        stopAlarm();
        if (tone != null) {
            tone.release();
            tone = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
