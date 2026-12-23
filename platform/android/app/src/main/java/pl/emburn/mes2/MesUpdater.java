package pl.emburn.mes2;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;

public final class MesUpdater {
    private static final String MANIFEST="https://silverlife666.github.io/MES2/release.json";
    private static final String STORAGE="https://hjadatjvyrjexgmicggi.supabase.co/storage/v1/object/authenticated/mes2-desktop-releases/";
    private final Activity activity;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final AtomicBoolean busy=new AtomicBoolean(false);
    private File ready;
    private String readyVersion="", prompted="";
    private boolean resumed, installAfterSettings;

    MesUpdater(Activity activity){this.activity=activity;}

    @JavascriptInterface public void check(String token,String publicKey){
        if(activity instanceof MainActivity)((MainActivity)activity).syncPush(token,publicKey);
        if(token==null||token.length()>8192||token.length()<20||publicKey==null||!publicKey.matches("sb_publishable_[A-Za-z0-9_-]+")||!busy.compareAndSet(false,true))return;
        worker.execute(()->{
            try{
                JSONObject manifest=new JSONObject(new String(readUrl(MANIFEST+"?check="+System.currentTimeMillis(),null,null,131072),"UTF-8"));
                JSONObject pkg=manifest.optJSONObject("androidPackage");
                if(pkg==null)return;
                int code=pkg.optInt("versionCode",0);
                PackageManager pm=activity.getPackageManager();
                PackageInfo installed=pm.getPackageInfo(activity.getPackageName(),0);
                if(code<=installed.versionCode)return;
                String path=pkg.optString("path"),hash=pkg.optString("sha256"),version=pkg.optString("version");
                long size=pkg.optLong("size",0);
                String expected="android/"+code+"/Emburn-MES2-Android.apk";
                if(!path.equals(expected)||!hash.matches("[a-f0-9]{64}")||size<=0||size>50L*1024*1024||!version.matches("[0-9.]{1,24}"))return;
                File dir=new File(activity.getCacheDir(),"mes-updates");
                if(!dir.exists()&&!dir.mkdirs())throw new IOException("Nie można utworzyć katalogu.");
                File apk=new File(dir,"mes2-update.apk"),part=new File(dir,"mes2-update.part");
                if(!apk.isFile()||apk.length()!=size||!hash.equals(hash(apk))){
                    try{
                        download(STORAGE+path,token,publicKey,part,size);
                        if(part.length()!=size||!hash.equals(hash(part)))throw new IOException("Suma kontrolna jest nieprawidłowa.");
                        verifyPackage(part,code);
                        if(apk.exists()&&!apk.delete())throw new IOException("Nie można zastąpić pliku.");
                        if(!part.renameTo(apk))throw new IOException("Nie można zapisać aktualizacji.");
                    }finally{if(part.exists())part.delete();}
                }
                verifyPackage(apk,code);
                activity.runOnUiThread(()->{ready=apk;readyVersion=version;showReady();});
            }catch(Exception ignored){/* Ponowna próba przy kolejnym sprawdzeniu. */}
            finally{busy.set(false);}
        });
    }

    private HttpURLConnection connect(String address,String token,String key)throws IOException{
        HttpURLConnection c=(HttpURLConnection)new URL(address).openConnection();
        c.setConnectTimeout(20000);c.setReadTimeout(60000);c.setInstanceFollowRedirects(false);
        c.setUseCaches(false);
        if(token!=null){c.setRequestProperty("Authorization","Bearer "+token);c.setRequestProperty("apikey",key);}
        if(c.getResponseCode()!=200){c.disconnect();throw new IOException("Pobieranie nie powiodło się.");}
        return c;
    }
    private byte[] readUrl(String address,String token,String key,int limit)throws IOException{
        HttpURLConnection c=connect(address,token,key);
        try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){if(out.size()+n>limit)throw new IOException("Plik jest zbyt duży.");out.write(buf,0,n);}return out.toByteArray();
        }finally{c.disconnect();}
    }
    private void download(String address,String token,String key,File file,long size)throws IOException{
        HttpURLConnection c=connect(address,token,key);
        try(InputStream in=c.getInputStream();OutputStream out=new FileOutputStream(file)){
            byte[] buf=new byte[32768];long total=0;int n;
            while((n=in.read(buf))!=-1){total+=n;if(total>size)throw new IOException("Nieprawidłowy rozmiar.");out.write(buf,0,n);}
        }finally{c.disconnect();}
    }
    private String hash(File file)throws Exception{
        MessageDigest digest=MessageDigest.getInstance("SHA-256");
        try(InputStream in=new FileInputStream(file)){byte[] b=new byte[32768];int n;while((n=in.read(b))!=-1)digest.update(b,0,n);}
        StringBuilder s=new StringBuilder();for(byte b:digest.digest())s.append(String.format(java.util.Locale.US,"%02x",b&255));return s.toString();
    }
    @SuppressWarnings("deprecation") private void verifyPackage(File file,int code)throws Exception{
        PackageManager pm=activity.getPackageManager();
        PackageInfo archive=pm.getPackageArchiveInfo(file.getAbsolutePath(),PackageManager.GET_SIGNATURES);
        PackageInfo installed=pm.getPackageInfo(activity.getPackageName(),PackageManager.GET_SIGNATURES);
        if(archive==null||!activity.getPackageName().equals(archive.packageName)||archive.versionCode!=code||
           archive.signatures==null||installed.signatures==null||!Arrays.equals(archive.signatures,installed.signatures))
            throw new IOException("Nieprawidłowy podpis aktualizacji.");
    }
    void resume(){
        resumed=true;
        if(installAfterSettings){installAfterSettings=false;if(Build.VERSION.SDK_INT<26||activity.getPackageManager().canRequestPackageInstalls()){install();return;}}
        showReady();
    }
    void pause(){resumed=false;}
    private void showReady(){
        if(!resumed||ready==null||!ready.isFile()||readyVersion.equals(prompted)||activity.isFinishing())return;
        prompted=readyVersion;
        new AlertDialog.Builder(activity).setTitle("Aktualizacja Emburn MES")
            .setMessage("Pobrano wersję "+readyVersion+". Zainstalować aktualizację? Dane aplikacji zostaną zachowane.")
            .setNegativeButton("Później",null).setPositiveButton("Zainstaluj",(d,w)->{
                if(Build.VERSION.SDK_INT>=26&&!activity.getPackageManager().canRequestPackageInstalls()){
                    installAfterSettings=true;
                    try{activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+activity.getPackageName())));}
                    catch(Exception e){installAfterSettings=false;}
                }else install();
            }).show();
    }
    private void install(){
        if(ready==null||!ready.isFile())return;
        try{
            Intent intent=new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(Uri.parse("content://pl.emburn.mes2.updates/apk"),"application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            activity.startActivity(intent);
        }catch(Exception e){new AlertDialog.Builder(activity).setMessage("Nie udało się otworzyć instalatora Androida.").setPositiveButton("OK",null).show();}
    }
    void destroy(){worker.shutdownNow();}
}
