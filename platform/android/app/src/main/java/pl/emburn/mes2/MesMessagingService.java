package pl.emburn.mes2;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

public final class MesMessagingService extends FirebaseMessagingService {
    @Override public void onNewToken(String token) {
        // Ponowna rejestracja przy następnym zalogowaniu.
        getSharedPreferences("mes_push",0).edit().remove("token").apply();
    }
    @Override public void onMessageReceived(RemoteMessage message) {
        if(Build.VERSION.SDK_INT>=33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED) return;
        String title=message.getNotification()!=null?message.getNotification().getTitle():null;
        String body=message.getNotification()!=null?message.getNotification().getBody():null;
        if(body==null) body=message.getData().get("message");
        Intent intent=new Intent(this,MainActivity.class).setAction("pl.emburn.mes2.OPEN_INBOX")
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi=PendingIntent.getActivity(this,0,intent,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        Notification n=new Notification.Builder(this,MesPush.CHANNEL)
            .setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(title==null?"Emburn MES":title)
            .setContentText(body==null?"Nowe powiadomienie":body)
            .setStyle(new Notification.BigTextStyle().bigText(body)).setContentIntent(pi).setAutoCancel(true).build();
        String inboxId=message.getData().get("inbox_id");
        int notificationId=inboxId==null?0:inboxId.hashCode();
        getSystemService(NotificationManager.class).notify(notificationId,n);
    }
}
