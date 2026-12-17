package ao.protecttu.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.content.ContextCompat;

/** Retoma o Guardião depois de o telemóvel reiniciar (se estava ativo). */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (!Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) {
            return;
        }
        boolean enabled = context.getSharedPreferences(GuardianService.PREFS, Context.MODE_PRIVATE).getBoolean("enabled", false);
        if (enabled) {
            try {
                ContextCompat.startForegroundService(context, new Intent(context, GuardianService.class));
            } catch (Exception ignored) {
            }
        }
    }
}
