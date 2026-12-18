package com.rameez.cpplab;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;

@CapacitorPlugin(name = "LocalCodeFiles")
public final class LocalCodeFilesPlugin extends Plugin {
    private final ExecutorService jobs = Executors.newSingleThreadExecutor();

    @PluginMethod public void saveCopy(PluginCall call) {
        String name = call.getString("name", "");
        String code = call.getString("code");
        if (code == null || code.length() > 200000 || name.length() > 80 || !name.matches("(?i)[^\\\\/<>:\"|?*\\p{Cntrl}]+\\.(cpp|cc|cxx|c|h|hh|hpp|hxx|txt)")) {
            call.reject("Invalid source file.");
            return;
        }
        Intent picker = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
        picker.setType("application/octet-stream"); // Preserve the chosen .cpp/.h extension.
        picker.putExtra(Intent.EXTRA_TITLE, name);
        startActivityForResult(call, picker, "onDestination");
    }

    @ActivityCallback private void onDestination(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri dest = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || dest == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        if (!"content".equals(dest.getScheme())) {call.reject("Invalid destination.");return;}
        jobs.execute(() -> {
            try (OutputStream stream = getContext().getContentResolver().openOutputStream(dest, "wt")) {
                if (stream == null) throw new IllegalStateException("No writable destination");
                stream.write(call.getString("code", "").getBytes(StandardCharsets.UTF_8));
            } catch (Exception error) {call.reject("Could not write the selected file.");return;}
            call.resolve(new JSObject().put("saved", true));
        });
    }
    @PluginMethod public void saveArchive(PluginCall call) {
        String name = call.getString("name", "");
        String data = call.getString("base64", "");
        if (name == null || name.length() > 84 || name.startsWith(".") || !name.matches("(?i)[^\\\\/<>:\"|?*\\p{Cntrl}]+\\.zip") || data == null || data.isEmpty() || data.length() > 11184812) {
            call.reject("Invalid project ZIP.");
            return;
        }
        Intent picker = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
        picker.setType("application/zip");
        picker.putExtra(Intent.EXTRA_TITLE, name);
        startActivityForResult(call, picker, "onArchiveDestination");
    }

    @ActivityCallback private void onArchiveDestination(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri dest = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || dest == null) {call.resolve(new JSObject().put("saved", false));return;}
        if (!"content".equals(dest.getScheme())) {call.reject("Invalid destination.");return;}
        jobs.execute(() -> {
            byte[] data;
            try {data = Base64.decode(call.getString("base64", ""), Base64.NO_WRAP);}
            catch (IllegalArgumentException e) {call.reject("Invalid project ZIP.");return;}
            if (data.length < 22 || data.length > 8 * 1024 * 1024 || !(signature(data, 0, 3, 4) || signature(data, 0, 5, 6)) || !signature(data, data.length - 22, 5, 6)) {
                call.reject("Invalid project ZIP.");return;
            }
            try (OutputStream stream = getContext().getContentResolver().openOutputStream(dest, "wt")) {
                if (stream == null) throw new IllegalStateException("No writable destination");
                stream.write(data);
            } catch (Exception error) {call.reject("Could not write the selected ZIP.");return;}
            call.resolve(new JSObject().put("saved", true));
        });
    }

    private static boolean signature(byte[] data, int start, int third, int fourth) {
        return data[start] == 80 && data[start + 1] == 75 && data[start + 2] == third && data[start + 3] == fourth;
    }

}
