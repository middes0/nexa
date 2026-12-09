package com.nexa.assistant;

import android.content.ComponentName;
import android.media.AudioManager;
import android.content.Intent;
import android.provider.MediaStore;
import android.provider.Settings;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.Locale;

@CapacitorPlugin(name = "NEXAAndroid")
public final class NEXAAndroidBridge extends Plugin {

    @PluginMethod
    public void getStatus(PluginCall call) {
        JSObject result = new JSObject();
        result.put("available", true);
        result.put("plugin", "NEXAAndroid");
        result.put("version", 2);
        result.put("androidSdk", android.os.Build.VERSION.SDK_INT);
        call.resolve(result);
    }

    @PluginMethod
    public void adjustVolume(PluginCall call) {
        String direction = normalize(call.getString("direction", "up"));
        AudioManager audio = (AudioManager) getContext().getSystemService(android.content.Context.AUDIO_SERVICE);
        if (audio == null) {
            call.resolve(result(false, "Controle de áudio indisponível."));
            return;
        }

        try {
            final int stream = AudioManager.STREAM_MUSIC;
            final int max = audio.getStreamMaxVolume(stream);
            int current = audio.getStreamVolume(stream);
            int target;

            if ("up".equals(direction)) {
                target = Math.min(max, current + 1);
            } else if ("down".equals(direction)) {
                target = Math.max(0, current - 1);
            } else if ("mute".equals(direction)) {
                target = 0;
            } else if ("set".equals(direction)) {
                int percent = Math.max(0, Math.min(100, call.getInt("percent", 50)));
                target = Math.round(max * (percent / 100f));
            } else {
                call.resolve(result(false, "Comando de volume não reconhecido."));
                return;
            }

            audio.setStreamVolume(stream, target, AudioManager.FLAG_SHOW_UI);
            int actual = audio.getStreamVolume(stream);
            JSObject response = result(true, "Volume ajustado para " +
                Math.round((actual * 100f) / Math.max(1, max)) + "%.");
            response.put("current", actual);
            response.put("max", max);
            response.put("percent", Math.round((actual * 100f) / Math.max(1, max)));
            call.resolve(response);
        } catch (SecurityException error) {
            call.resolve(result(false, "O Android bloqueou a alteração do volume."));
        } catch (Exception error) {
            call.resolve(result(false, "Não consegui ajustar o volume."));
        }
    }

    @PluginMethod
    public void openApp(PluginCall call) {
        String app = normalize(call.getString("app", ""));
        Intent intent;

        switch (app) {
            case "whatsapp":
                intent = packageIntent("com.whatsapp");
                break;
            case "youtube":
                intent = packageIntent("com.google.android.youtube");
                break;
            case "chrome":
                intent = packageIntent("com.android.chrome");
                break;
            case "maps":
            case "google maps":
                intent = packageIntent("com.google.android.apps.maps");
                break;
            case "gmail":
                intent = packageIntent("com.google.android.gm");
                break;
            case "calendar":
            case "calendario":
                intent = packageIntent("com.google.android.calendar");
                break;
            case "play store":
            case "google play":
                intent = packageIntent("com.android.vending");
                break;
            case "camera":
            case "cam":
                intent = new Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA);
                break;
            case "phone":
            case "telefone":
            case "ligacoes":
                intent = new Intent(Intent.ACTION_DIAL);
                break;
            case "settings":
            case "configuracoes":
                intent = new Intent(Settings.ACTION_SETTINGS);
                break;
            default:
                call.resolve(result(false, "Aplicativo não está na lista de comandos permitidos."));
                return;
        }

        if (intent == null) {
            call.resolve(result(false, "Não encontrei esse aplicativo instalado."));
            return;
        }

        try {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(intent);
            call.resolve(result(true, "Abrindo " + app + "."));
        } catch (Exception error) {
            call.resolve(result(false, "Não consegui abrir esse aplicativo."));
        }
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        String section = normalize(call.getString("section", "general"));
        Intent intent;

        switch (section) {
            case "wifi":
            case "wi-fi":
                intent = new Intent(Settings.ACTION_WIFI_SETTINGS);
                break;
            case "bluetooth":
                intent = new Intent(Settings.ACTION_BLUETOOTH_SETTINGS);
                break;
            case "display":
            case "tela":
                intent = new Intent(Settings.ACTION_DISPLAY_SETTINGS);
                break;
            case "sound":
            case "som":
                intent = new Intent(Settings.ACTION_SOUND_SETTINGS);
                break;
            case "battery":
            case "bateria":
                intent = new Intent(Settings.ACTION_BATTERY_SAVER_SETTINGS);
                break;
            case "location":
            case "localizacao":
                intent = new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS);
                break;
            case "apps":
            case "aplicativos":
                intent = new Intent(Settings.ACTION_APPLICATION_SETTINGS);
                break;
            case "notifications":
            case "notificacoes":
                intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
                break;
            default:
                intent = new Intent(Settings.ACTION_SETTINGS);
                break;
        }

        try {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(intent);
            call.resolve(result(true, "Abrindo configurações: " + section + "."));
        } catch (Exception error) {
            call.resolve(result(false, "Não consegui abrir essa tela de configurações."));
        }
    }

    private Intent packageIntent(String packageName) {
        Intent launch = getContext().getPackageManager().getLaunchIntentForPackage(packageName);
        if (launch == null) return null;
        launch.setComponent(new ComponentName(packageName, launch.getComponent().getClassName()));
        return launch;
    }

    private String normalize(String value) {
        if (value == null) return "";
        return java.text.Normalizer.normalize(value, java.text.Normalizer.Form.NFD)
            .replaceAll("\\p{M}", "")
            .toLowerCase(Locale.ROOT)
            .trim();
    }

    private JSObject result(boolean success, String message) {
        JSObject result = new JSObject();
        result.put("success", success);
        result.put("message", message);
        return result;
    }
}
