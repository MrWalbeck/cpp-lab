package com.rameez.cpplab;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;

@CapacitorPlugin(name = "CppLabUpdater")
public final class CppLabUpdaterPlugin extends Plugin {
    private final ExecutorService jobs = Executors.newSingleThreadExecutor();
    private static final Set<String> HOSTS = new HashSet<>(Arrays.asList("github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com"));

    private static URI validated(String url, String filePattern) throws Exception {
        if (!BuildConfig.UPDATE_REPO.matches("[A-Za-z0-9-]{1,39}/[A-Za-z0-9_.-]{1,100}")) throw new Exception("No update source is configured.");
        URI uri = new URI(url == null ? "" : url);
        String root = "/" + BuildConfig.UPDATE_REPO + "/releases/download/";
        if (!"https".equals(uri.getScheme()) || !"github.com".equals(uri.getHost()) || uri.getUserInfo() != null || uri.getPort() != -1 || uri.getRawQuery() != null || uri.getRawFragment() != null || uri.getPath()==null || !uri.getPath().startsWith(root) || !uri.getRawPath().equals(uri.getPath()) || !uri.getPath().substring(root.length()).matches("[A-Za-z0-9_-][A-Za-z0-9._-]{0,79}/" + filePattern)) throw new Exception("This URL is outside the configured release source.");
        return uri;
    }

    private static HttpsURLConnection open(URI url, int maximum) throws Exception {
        for (int redirects = 0; redirects <= 4; redirects++) {
            if (!"https".equals(url.getScheme()) || !HOSTS.contains(url.getHost()) || url.getUserInfo() != null || url.getPort() != -1) throw new Exception("GitHub redirected the download to an unexpected site.");
            HttpsURLConnection conn = (HttpsURLConnection) url.toURL().openConnection();
            conn.setRequestProperty("Accept-Encoding", "identity");
            conn.setConnectTimeout(12000); conn.setReadTimeout(20000); conn.setInstanceFollowRedirects(false);
            int status = conn.getResponseCode();
            if (status==301||status==302||status==303||status==307||status==308) {
                String target = conn.getHeaderField("Location"); conn.disconnect();
                if (target == null) throw new Exception("GitHub returned an incomplete download link.");
                url = url.resolve(target); if ("github.com".equals(url.getHost())) throw new Exception("GitHub redirected outside the release asset.");continue;
            }
            if (status != 200 || conn.getContentLengthLong() > maximum) {conn.disconnect();throw new Exception("GitHub could not return the expected file.");}
            return conn;
        }
        throw new Exception("GitHub redirected too many times.");
    }

    @PluginMethod
    public void getLatest(PluginCall call) {
        jobs.execute(() -> {
            HttpsURLConnection conn=null;
            try {
                if (!BuildConfig.UPDATE_REPO.matches("[A-Za-z0-9-]{1,39}/[A-Za-z0-9_.-]{1,100}")) throw new Exception("No update source is configured.");
                conn=(HttpsURLConnection)new URI("https://api.github.com/repos/"+BuildConfig.UPDATE_REPO+"/releases/latest").toURL().openConnection();
                conn.setInstanceFollowRedirects(false);conn.setConnectTimeout(10000);conn.setReadTimeout(12000);
                conn.setRequestProperty("Accept", "application/vnd.github+json");conn.setRequestProperty("Accept-Encoding", "identity");conn.setRequestProperty("User-Agent", "CppLab-Updater");
                int status=conn.getResponseCode();JSObject result=new JSObject();
                if(status==404){call.resolve(result);return;}
                int max=700000;if(status!=200||conn.getContentLengthLong()>max)throw new Exception("GitHub could not check for updates.");
                result.put("text",readText(conn,max,18000));call.resolve(result);
            }catch(Exception error){call.reject(error.getMessage());}finally{if(conn!=null)conn.disconnect();}
        });
    }

    private static String readText(HttpsURLConnection conn, int max, long timeout) throws Exception {
        long deadline=SystemClock.elapsedRealtime()+timeout;
        try(InputStream in=conn.getInputStream();ByteArrayOutputStream bytes=new ByteArrayOutputStream()) {
            byte[] buf=new byte[8192];int count;
            while((count=in.read(buf))!=-1){if(SystemClock.elapsedRealtime()>deadline||bytes.size()+count>max)throw new Exception("The update file could not be read within its limits.");bytes.write(buf,0,count);}
            return StandardCharsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(bytes.toByteArray())).toString();
        }
    }

    @PluginMethod
    public void getAsset(PluginCall call) {
        jobs.execute(() -> {
            HttpsURLConnection conn = null;
            try {
                URI uri=validated(call.getString("url"), "cpp-lab-(?:manifest|content)\\.json");
                int max=uri.getPath().endsWith("cpp-lab-manifest.json")?24000:700000;conn=open(uri,max);
                JSObject result=new JSObject();result.put("text",readText(conn,max,18000));call.resolve(result);
            }catch(Exception error){call.reject(error.getMessage());}finally{if(conn!=null)conn.disconnect();}
        });
    }

    @PluginMethod
    public void install(PluginCall call) {
        final URI source;final String hash=call.getString("sha256", "");final int size=call.getInt("bytes",0);
        try{source=validated(call.getString("url"),"cpp-lab-android\\.apk");if(!hash.matches("[a-f0-9]{64}")||size<1||size>120000000)throw new Exception("Invalid signed APK metadata.");}
        catch(Exception error){call.reject(error.getMessage());return;}
        if(Build.VERSION.SDK_INT>=26&&!getContext().getPackageManager().canRequestPackageInstalls()){
            getActivity().runOnUiThread(() -> {try{getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+getContext().getPackageName())));JSObject result=new JSObject();result.put("permission",false);call.resolve(result);}catch(Exception e){call.reject("Android could not open the install permission screen.");}});return;
        }
        jobs.execute(() -> {
            HttpsURLConnection conn=null;File partial=null;
            try{
                File dir=new File(getContext().getCacheDir(),"updates");if(!dir.exists()&&!dir.mkdirs())throw new Exception("No room for the update file.");
                partial=new File(dir,"download.partial.apk");final File apk=new File(dir,"cpp-lab-android.apk");
                conn=open(source,size);MessageDigest digest=MessageDigest.getInstance("SHA-256");int read=0;
                try(InputStream in=conn.getInputStream();FileOutputStream out=new FileOutputStream(partial)){
                    byte[] buffer=new byte[16384];int count;long deadline=SystemClock.elapsedRealtime()+30L*60L*1000L;while((count=in.read(buffer))!=-1){if(SystemClock.elapsedRealtime()>deadline)throw new Exception("The update download timed out.");read+=count;if(read>size)throw new Exception("The APK is larger than expected.");out.write(buffer,0,count);digest.update(buffer,0,count);}
                }
                StringBuilder hex=new StringBuilder();for(byte b:digest.digest())hex.append(String.format(java.util.Locale.ROOT,"%02x",b&255));
                if(read!=size||!hash.contentEquals(hex))throw new Exception("The APK did not match its signed manifest.");
                checkSigner(partial);
                if(apk.exists()&&!apk.delete()||!partial.renameTo(apk))throw new Exception("Could not prepare the installer file.");
                getActivity().runOnUiThread(() -> {try{Uri uri=FileProvider.getUriForFile(getContext(),getContext().getPackageName()+".fileprovider",apk);Intent intent=new Intent(Intent.ACTION_VIEW);intent.setDataAndType(uri,"application/vnd.android.package-archive");intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);getActivity().startActivity(intent);JSObject result=new JSObject();result.put("permission",true);result.put("installer",true);call.resolve(result);}catch(Exception error){call.reject("Android did not open the installer.");}});
            }catch(Exception error){call.reject(error.getMessage());}finally{if(conn!=null)conn.disconnect();if(partial!=null&&partial.exists())partial.delete();}
        });
    }

    @SuppressWarnings("deprecation")
    private void checkSigner(File file) throws Exception {
        PackageManager pm=getContext().getPackageManager();
        int flags=Build.VERSION.SDK_INT>=28?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES;
        PackageInfo incoming=pm.getPackageArchiveInfo(file.getAbsolutePath(),flags),current=pm.getPackageInfo(getContext().getPackageName(),flags);
        if(incoming==null||!current.packageName.equals(incoming.packageName))throw new Exception("This APK is not Cpp Lab.");
        long oldVersion=Build.VERSION.SDK_INT>=28?current.getLongVersionCode():current.versionCode;
        long newVersion=Build.VERSION.SDK_INT>=28?incoming.getLongVersionCode():incoming.versionCode;
        if(newVersion<=oldVersion)throw new Exception("The Android APK is not a newer build.");
        Signature[] existing=Build.VERSION.SDK_INT>=28?(current.signingInfo==null?null:current.signingInfo.getApkContentsSigners()):current.signatures;
        Signature[] replacement=Build.VERSION.SDK_INT>=28?(incoming.signingInfo==null?null:incoming.signingInfo.getApkContentsSigners()):incoming.signatures;
        if(existing==null||replacement==null||existing.length==0||!new HashSet<>(Arrays.asList(existing)).equals(new HashSet<>(Arrays.asList(replacement))))throw new Exception("The update is not signed by the same Android key as the installed app.");
    }
}
