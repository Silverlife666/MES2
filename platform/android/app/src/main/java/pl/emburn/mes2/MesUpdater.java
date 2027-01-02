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
    static final int INSTALL_REQUEST=103;
    private boolean resumed, installing, failureShown;
    private String pendingError;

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
                File apk=new File(dir,"mes2-update.apk"),part=new File(dir,"mes2-update.part.apk");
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
                activity.runOnUiThread(()->{if(installing)return;ready=apk;readyVersion=version;failureShown=false;showReady();});
            }catch(Exception error){
                activity.runOnUiThread(()->{
                    if(!failureShown && resumed && !activity.isFinishing() && !activity.isDestroyed()){
                        failureShown=true;
                        android.widget.Toast.makeText(activity,"Nie udało się sprawdzić lub pobrać aktualizacji MES. Próba zostanie ponowiona automatycznie.",android.widget.Toast.LENGTH_LONG).show();
                    }
                });
            }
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
        if(pendingError!=null){
            String message=pendingError;
            pendingError=null;
            retry(message);
        }else showReady();
    }
    void pause(){resumed=false;}
    private void showReady(){
        if(!resumed||installing||ready==null||!ready.isFile()||readyVersion.equals(prompted)||activity.isFinishing()||activity.isDestroyed())return;
        prompted=readyVersion;
        new AlertDialog.Builder(activity).setTitle("Aktualizacja Emburn MES")
            .setMessage("Zainstalowana wersja: "+BuildConfig.VERSION_NAME+"\nPobrana wersja: "+readyVersion+"\n\nZainstalować aktualizację?")
            .setNegativeButton("Później",null)
            .setPositiveButton("Zainstaluj",(d,w)->requestInstall()).show();
    }
    private void retry(String message){
        if(!resumed){pendingError=message;return;}
        if(activity.isFinishing()||activity.isDestroyed())return;
        new AlertDialog.Builder(activity).setTitle("Aktualizacja MES")
            .setMessage(message)
            .setNegativeButton("Później",null)
            .setPositiveButton("Spróbuj ponownie",(d,w)->requestInstall()).show();
    }
    private void requestInstall(){
        if(installing)return;
        if(activity.getPackageManager().canRequestPackageInstalls()){install();return;}
        new AlertDialog.Builder(activity).setTitle("Zezwolenie na instalację")
            .setMessage("Android wymaga zgody na instalację aktualizacji z Emburn MES. W ustawieniach włącz zgodę dla tej aplikacji i wróć do MES.")
            .setNegativeButton("Później",null)
            .setPositiveButton("Ustawienia",(d,w)->{
                try{
                    installing=true;
                    activity.startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:"+activity.getPackageName())),PERMISSION_REQUEST);
                }catch(Exception e){
                    installing=false;
                    retry("Nie udało się otworzyć ustawień. Sprawdź uprawnienie do instalowania aplikacji dla Emburn MES.");
                }
            }).show();
    }
    static final int PERMISSION_REQUEST=104;
    void permissionResult(){
        installing=false;
        if(ready==null)return;
        if(activity.getPackageManager().canRequestPackageInstalls())install();
        else retry("Android nie przyznał zgody na instalację. Aktualizacja nie została zainstalowana.");
    }
    private void install(){
        if(ready==null||!ready.isFile()){
            prompted="";
            android.widget.Toast.makeText(activity,"Brak pliku APK. MES pobierze go podczas kolejnego sprawdzania.",android.widget.Toast.LENGTH_LONG).show();
            return;
        }
        try{
            installing=true;
            Intent intent=new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(Uri.parse("content://pl.emburn.mes2.updates/apk"),"application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            intent.putExtra(Intent.EXTRA_RETURN_RESULT,true);
            activity.startActivityForResult(intent,INSTALL_REQUEST);
        }catch(Exception e){
            installing=false;
            retry("Nie udało się otworzyć instalatora Androida.");
        }
    }
    void installResult(int result){
        installing=false;
        if(result==Activity.RESULT_OK||ready==null)return;
        retry(result==Activity.RESULT_CANCELED
            ?"Instalacja została anulowana lub Android nie potwierdził jej zakończenia."
            :"Android zgłosił błąd instalacji. Sprawdź wolne miejsce i uprawnienia do instalacji.");
    }
    void destroy(){worker.shutdownNow();}
}
