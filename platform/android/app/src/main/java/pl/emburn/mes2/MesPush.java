package pl.emburn.mes2;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import android.webkit.JavascriptInterface;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;
import org.json.JSONObject;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

public final class MesPush {
    static final String CHANNEL="mes_schedule";
    private static final String RPC="https://hjadatjvyrjexgmicggi.supabase.co/rest/v1/rpc/mes2_android_push_subscription";
    private final MainActivity activity;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private volatile String access, key;
    private volatile String registeredSession;
    private volatile long lastRegistrationAttempt;
    private volatile boolean foreground=true;
    MesPush(MainActivity activity) {
        this.activity=activity;
        if (Build.VERSION.SDK_INT>=26) {
            NotificationManager nm=activity.getSystemService(NotificationManager.class);
            nm.createNotificationChannel(new NotificationChannel(CHANNEL,"Zadania MES",NotificationManager.IMPORTANCE_DEFAULT));
        }
    }
    private boolean configured() { return !FirebaseApp.getApps(activity).isEmpty(); }
    private boolean allowed() {
        return Build.VERSION.SDK_INT<33 || activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED;
    }
    private boolean opted() { return activity.getSharedPreferences("mes_push",0).getBoolean("enabled",false); }
    @JavascriptInterface public String state() {
        if (!configured()) return "unavailable";
        if (!allowed()) return "permission";
        return opted()?"enabled":"disabled";
    }
    private void changed() { activity.runOnUiThread(()->activity.pushStateChanged()); }
    @JavascriptInterface public void enable() {
        activity.runOnUiThread(()->{
            if (!configured()) { changed(); return; }
            if (Build.VERSION.SDK_INT>=33 && !allowed()) {
                activity.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 710);
            } else permissionResult();
        });
    }
    void permissionResult() {
        if (allowed()) {
            activity.getSharedPreferences("mes_push",0).edit().putBoolean("enabled",true).apply();
            register();
        }
        changed();
    }
    @JavascriptInterface public void attach(String token,String publicKey) {
        if(token==null || token.length()<20 || token.length()>8192 || publicKey==null ||
            !publicKey.matches("sb_publishable_[A-Za-z0-9_-]+")) return;
        boolean changed=!token.equals(access) || !publicKey.equals(key);
        access=token; key=publicKey;
        if(changed) { lastRegistrationAttempt=0; registeredSession=null; }
        if(opted() && allowed() && configured() &&
            (!token.equals(registeredSession) || activity.getSharedPreferences("mes_push",0).getString("token",null)==null) &&
            (lastRegistrationAttempt==0 || System.currentTimeMillis()-lastRegistrationAttempt>60000)) register();
    }
    private void register() {
        if(!configured() || !allowed() || !opted() || access==null) return;
        lastRegistrationAttempt=System.currentTimeMillis();
        final String session=access, apiKey=key;
        FirebaseMessaging.getInstance().getToken().addOnSuccessListener(token->{
            if(!session.equals(access) || !opted()) return;
            worker.execute(()->{
                if(!session.equals(access) || !opted()) return;
                if(send(token,false,session,apiKey)) {
                    activity.getSharedPreferences("mes_push",0).edit().putString("token",token).apply();
                    registeredSession=session;
                }
            });
        }).addOnFailureListener(e->changed());
    }
    private boolean send(String token,boolean remove,String session,String apiKey) {
        if(token==null || session==null || apiKey==null) return false;
        HttpURLConnection c=null;
        try {
            c=(HttpURLConnection)new URL(RPC).openConnection();
            c.setRequestMethod("POST");c.setDoOutput(true);c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(5000);c.setReadTimeout(5000);
            c.setRequestProperty("apikey",apiKey);c.setRequestProperty("Authorization","Bearer "+session);
            c.setRequestProperty("Content-Type","application/json");
            byte[] data=new JSONObject().put("p_token",token).put("p_remove",remove).toString().getBytes(StandardCharsets.UTF_8);
            try(java.io.OutputStream out=c.getOutputStream()){out.write(data);}
            int code=c.getResponseCode();return code>=200 && code<300;
        } catch(Exception ignored) {return false;} finally {if(c!=null)c.disconnect();}
    }
    private void unregister() {
        String token=activity.getSharedPreferences("mes_push",0).getString("token",null);
        String session=access, apiKey=key;
        if(token==null || session==null) return;
        try {
            boolean ok=worker.submit(()->send(token,true,session,apiKey)).get(11,TimeUnit.SECONDS);
            if(ok) activity.getSharedPreferences("mes_push",0).edit().remove("token").apply();
        } catch(Exception ignored) {}
    }
    @JavascriptInterface public void disable() {
        activity.getSharedPreferences("mes_push",0).edit().putBoolean("enabled",false).apply();
        unregister();registeredSession=null;lastRegistrationAttempt=0;changed();
    }
    @JavascriptInterface public void signOut() { unregister(); access=null;key=null;registeredSession=null;lastRegistrationAttempt=0; }
    void close() { access=null;key=null;worker.shutdownNow(); }
}
