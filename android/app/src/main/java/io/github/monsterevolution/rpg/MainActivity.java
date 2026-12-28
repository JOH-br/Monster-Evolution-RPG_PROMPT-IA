package io.github.monsterevolution.rpg;

import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import androidx.activity.EdgeToEdge;
import androidx.core.content.FileProvider;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * The game's Android shell (phase 21): full screen with the system bars hidden (a swipe from
 * the edge shows them for a moment), and a small bridge so the photo mode can save a picture
 * to the gallery or share it. Nothing else is exposed to the page.
 */
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        hideSystemBars();
        getBridge().getWebView().addJavascriptInterface(new Pictures(), "MerAndroid");
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    private void hideSystemBars() {
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        c.hide(WindowInsetsCompat.Type.systemBars());
    }

    /** Only PNGs made by the game, under a plain file name. */
    private static String safeName(String name) {
        String n = name == null ? "" : name.replaceAll("[^A-Za-z0-9._-]", "_");
        if (n.isEmpty() || n.length() > 80) n = "monster-evolution.png";
        return n.endsWith(".png") ? n : n + ".png";
    }

    final class Pictures {
        /** Saves to Pictures/Monster Evolution. Returns "" when it worked, or the error. */
        @JavascriptInterface
        public String saveImage(String base64, String name) {
            try {
                byte[] png = Base64.decode(base64, Base64.DEFAULT);
                String file = safeName(name);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Images.Media.DISPLAY_NAME, file);
                    v.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                    v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Monster Evolution");
                    v.put(MediaStore.Images.Media.IS_PENDING, 1);
                    Uri uri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                    if (uri == null) return "Não deu para criar o arquivo.";
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        if (out == null) return "Não deu para gravar o arquivo.";
                        out.write(png);
                    }
                    v.clear();
                    v.put(MediaStore.Images.Media.IS_PENDING, 0);
                    getContentResolver().update(uri, v, null, null);
                    return "";
                }
                // Android 8 and 9: the app's own pictures folder (no permission needed).
                File dir = new File(getExternalFilesDir(Environment.DIRECTORY_PICTURES), "Monster Evolution");
                if (!dir.exists() && !dir.mkdirs()) return "Não deu para criar a pasta.";
                try (FileOutputStream out = new FileOutputStream(new File(dir, file))) {
                    out.write(png);
                }
                return "";
            } catch (Exception e) {
                return "Erro ao salvar: " + e.getMessage();
            }
        }

        /** Opens the system share sheet with the picture. Returns "" when it opened, or the error. */
        @JavascriptInterface
        public String shareImage(String base64, String name) {
            try {
                byte[] png = Base64.decode(base64, Base64.DEFAULT);
                File dir = new File(getCacheDir(), "compartilhar");
                if (!dir.exists() && !dir.mkdirs()) return "Não deu para criar a pasta.";
                File f = new File(dir, safeName(name));
                try (FileOutputStream out = new FileOutputStream(f)) {
                    out.write(png);
                }
                Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", f);
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("image/png");
                send.putExtra(Intent.EXTRA_STREAM, uri);
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> startActivity(Intent.createChooser(send, "Compartilhar")));
                return "";
            } catch (Exception e) {
                return "Erro ao compartilhar: " + e.getMessage();
            }
        }
    }
}
