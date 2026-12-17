// Depois de «npx cap add android»: instala o Guardião nativo (serviço em segundo plano) no projeto Android.
const fs = require("fs"), path = require("path");
const root = path.resolve(__dirname, ".."), android = path.join(root, "android");
if (!fs.existsSync(android)) { console.error("A pasta android/ não existe. Corra primeiro:  npx cap add android"); process.exit(1); }

const dstDir = path.join(android, "app/src/main/java/ao/protecttu/app");
fs.mkdirSync(dstDir, { recursive: true });
const srcDir = path.join(root, "native/android");
for (const f of fs.readdirSync(srcDir)) if (f.endsWith(".java")) fs.copyFileSync(path.join(srcDir, f), path.join(dstDir, f));

const mf = path.join(android, "app/src/main/AndroidManifest.xml");
let x = fs.readFileSync(mf, "utf8");
if (x.includes("PROTECTTU-NATIVE")) { console.log("AndroidManifest já preparado."); }
else {
  const perms = `    <!-- PROTECTTU-NATIVE -->
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />
    <uses-permission android:name="android.permission.VIBRATE" />
    <uses-permission android:name="android.permission.SEND_SMS" />
    <uses-permission android:name="android.permission.CALL_PHONE" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
    <uses-permission android:name="android.permission.USE_FULL_SCREEN_INTENT" />
    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />
    <uses-feature android:name="android.hardware.telephony" android:required="false" />

    `;
  const comps = `
        <service android:name=".GuardianService" android:exported="false" android:foregroundServiceType="specialUse">
            <property android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE" android:value="safety_motion_monitoring" />
        </service>
        <receiver android:name=".BootReceiver" android:exported="true">
            <intent-filter><action android:name="android.intent.action.BOOT_COMPLETED" /></intent-filter>
        </receiver>
    `;
  if (!x.includes("<application") || !x.includes("</application>")) { console.error("AndroidManifest.xml inesperado."); process.exit(1); }
  x = x.replace("<application", perms + "<application").replace("</application>", comps + "</application>");
  x = x.replace(/<activity\b/, '<activity android:showWhenLocked="true" android:turnScreenOn="true"');   // mostra o «está bem?» sobre o ecrã bloqueado
  fs.writeFileSync(mf, x);
  console.log("AndroidManifest atualizado.");
}
console.log("Guardião nativo instalado. Agora: npx cap sync && npx cap open android");
