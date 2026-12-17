package ao.protecttu.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.telephony.SmsManager;
import com.getcapacitor.JSArray;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import org.json.JSONException;

/** Ponte JavaScript <-> serviço nativo do Guardião. */
@CapacitorPlugin(name = "Guardian")
public class GuardianPlugin extends Plugin {

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(GuardianService.PREFS, Context.MODE_PRIVATE);
    }

    private boolean granted(String permission) {
        return ContextCompat.checkSelfPermission(getContext(), permission) == PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void start(PluginCall call) {
        prefs().edit().putString("config", call.getData().toString()).putBoolean("enabled", true).apply();
        ContextCompat.startForegroundService(getContext(), new Intent(getContext(), GuardianService.class));
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        prefs().edit().putBoolean("enabled", false).apply();
        getContext().stopService(new Intent(getContext(), GuardianService.class));
        call.resolve();
    }

    @PluginMethod
    public void status(PluginCall call) {
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        JSObject r = new JSObject();
        r.put("running", GuardianService.running);
        r.put("enabled", prefs().getBoolean("enabled", false));
        r.put("notifications", Build.VERSION.SDK_INT < 33 || granted(Manifest.permission.POST_NOTIFICATIONS));
        r.put("sms", granted(Manifest.permission.SEND_SMS));
        r.put("call", granted(Manifest.permission.CALL_PHONE));
        r.put("location", granted(Manifest.permission.ACCESS_FINE_LOCATION) || granted(Manifest.permission.ACCESS_COARSE_LOCATION));
        r.put("battery", pm != null && pm.isIgnoringBatteryOptimizations(getContext().getPackageName()));
        call.resolve(r);
    }

    @PluginMethod
    public void requestPermissions(PluginCall call) {
        ArrayList<String> p = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= 33) {
            p.add(Manifest.permission.POST_NOTIFICATIONS);
        }
        p.add(Manifest.permission.SEND_SMS);
        p.add(Manifest.permission.CALL_PHONE);
        p.add(Manifest.permission.ACCESS_FINE_LOCATION);
        p.add(Manifest.permission.ACCESS_COARSE_LOCATION);
        ActivityCompat.requestPermissions(getActivity(), p.toArray(new String[0]), 4242);
        call.resolve();
    }

    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    /** Houve um S.O.S disparado pelo serviço enquanto a app estava fechada? */
    @PluginMethod
    public void consumePending(PluginCall call) {
        String s = prefs().getString("pending_sos", null);
        boolean peek = Boolean.TRUE.equals(call.getBoolean("peek", false));
        if (s != null && !peek) {
            prefs().edit().remove("pending_sos").apply();
        }
        JSObject r = new JSObject();
        r.put("pending", s != null);
        if (s != null) {
            try {
                r.put("data", new JSObject(s));
            } catch (JSONException ignored) {
            }
        }
        call.resolve(r);
    }

    /** Liga diretamente (precisa da permissão CALL_PHONE). */
    @PluginMethod
    public void call(PluginCall call) {
        String n = call.getString("number");
        if (n == null || n.isEmpty()) {
            call.reject("Sem número");
            return;
        }
        try {
            Intent i = new Intent(Intent.ACTION_CALL, Uri.parse("tel:" + Uri.encode(n)));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (SecurityException e) {
            call.reject("Sem permissão para fazer chamadas");
        }
    }

    /** Envia SMS sem abrir a app de mensagens (precisa da permissão SEND_SMS). */
    @PluginMethod
    public void sendSms(PluginCall call) {
        if (!granted(Manifest.permission.SEND_SMS)) {
            call.reject("Sem permissão para enviar SMS");
            return;
        }
        String text = call.getString("text");
        JSArray nums = call.getArray("numbers");
        if (text == null || nums == null) {
            call.reject("Faltam dados");
            return;
        }
        SmsManager sm = Build.VERSION.SDK_INT >= 31 ? getContext().getSystemService(SmsManager.class) : SmsManager.getDefault();
        int sent = 0;
        for (int i = 0; i < nums.length(); i++) {
            try {
                sm.sendMultipartTextMessage(nums.getString(i), null, sm.divideMessage(text), null, null);
                sent++;
            } catch (Exception ignored) {
            }
        }
        JSObject r = new JSObject();
        r.put("sent", sent);
        call.resolve(r);
    }
}
