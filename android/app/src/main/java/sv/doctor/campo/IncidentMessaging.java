package sv.doctor.campo;

import android.app.Notification;
import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

/* JADX INFO: loaded from: classes.dex */
public class IncidentMessaging extends FirebaseMessagingService {
    @Override // com.google.firebase.messaging.FirebaseMessagingService
    public void onNewToken(String str) {
        PushRegistration.register(this, str);
    }

    @Override // com.google.firebase.messaging.FirebaseMessagingService
    public void onMessageReceived(RemoteMessage remoteMessage) {
        if ("management_notice".equals(remoteMessage.getData().get("type"))) { showManagementNotice(remoteMessage); return; }
        StringBuilder sbAppend;
        if ("permission".equals(remoteMessage.getData().get("type"))) {
            showPermissionStatus(remoteMessage);
            return;
        }
        String str = remoteMessage.getData().get("incidentId");
        String str2 = remoteMessage.getData().get("recipientId");
        String str3 = remoteMessage.getData().get("routeId");
        String str4 = remoteMessage.getData().get("routeDate");
        boolean zEquals = "route".equals(remoteMessage.getData().get("type"));
        if (str2 == null) {
            return;
        }
        if (zEquals) {
            if (str3 == null || !str3.matches("[A-Za-z0-9_-]{1,100}") || str4 == null || !str4.matches("\\d{4}-\\d{2}-\\d{2}")) {
                return;
            }
        } else if (str == null || !str.matches("[A-Z][A-Za-z0-9_-]{1,120}")) {
            return;
        }
        String str5 = zEquals ? "RUTA-" + str3 : str;
        String strChannel = NotificationPolicy.channel(this, zEquals ? "routes" : "incidents");
        if (str2.equals(getSharedPreferences("incident-push", 0).getString("userId", ""))) {
            try {
                if (new TrackStore(this).sessionToken().isEmpty()) {
                    return;
                }
                if (Build.VERSION.SDK_INT < 33 || checkSelfPermission("android.permission.POST_NOTIFICATIONS") == android.content.pm.PackageManager.PERMISSION_GRANTED) {
                    Intent intentPutExtra = new Intent(this, (Class<?>) MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("incident_id", zEquals ? null : str);
                    if (!zEquals) {
                        str3 = null;
                    }
                    PendingIntent activity = PendingIntent.getActivity(this, str5.hashCode(), intentPutExtra.putExtra("route_id", str3).putExtra("recipient_id", str2), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                    String str6 = zEquals ? "routes" : "incidents";
                    Notification.Builder contentTitle = new Notification.Builder(this, strChannel).setSmallIcon(R.drawable.ic_doctor).setLargeIcon(NotificationPolicy.brandIcon(this)).setContentTitle("Doctor SV Campo");
                    if (zEquals) {
                        sbAppend = new StringBuilder("Ruta asignada para el ").append(str4);
                    } else {
                        sbAppend = ("FINALIZADO".equals(remoteMessage.getData().get(NotificationCompat.CATEGORY_STATUS)) ? new StringBuilder("Incidencia solventada · ") : new StringBuilder("Actualización · ")).append(str);
                    }
                    NotificationPolicy.post(this, str6, str5, contentTitle.setContentText(sbAppend.toString()).setCategory(NotificationCompat.CATEGORY_MESSAGE).setVisibility(Notification.VISIBILITY_PRIVATE).setAutoCancel(true).setContentIntent(activity).build());
                }
            } catch (Exception unused) {
            }
        }
    }

    private void showManagementNotice(RemoteMessage message) {
        String recipient=message.getData().get("recipientId"), ref=message.getData().get("reference"), type=message.getData().get("noticeType");
        if(recipient==null||ref==null||!ref.matches("[A-Z][A-Za-z0-9_-]{1,120}")||!("CIERRE".equals(type)||"ACTUALIZACION".equals(type)))return;
        try { if(!recipient.equals(getSharedPreferences("incident-push",0).getString("userId",""))||new TrackStore(this).sessionToken().isEmpty())return; } catch(Exception e) { return; }
        if(Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=android.content.pm.PackageManager.PERMISSION_GRANTED)return;
        boolean closure="CIERRE".equals(type);
        if(closure&&!ref.matches("(AUT|FIN)-[0-9]{1,18}"))return;
        String body=closure?(ref.startsWith("FIN-")?"Tu jornada y tracking finalizaron administrativamente.":"Ya puedes finalizar tracking y marcar fin de jornada en sitio verificado."):"Tienes una actualización de la incidencia "+ref;
        Intent target=new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("recipient_id",recipient).putExtra("notification_ref",ref).putExtra("notification_type",closure?"management":"incidents");
        if(!closure)target.putExtra("incident_id",ref);
        PendingIntent pi=PendingIntent.getActivity(this,ref.hashCode(),target,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        String channel=closure?"requests":"incidents";
        Notification.Builder b=new Notification.Builder(this,NotificationPolicy.channel(this,channel)).setSmallIcon(R.drawable.ic_doctor).setLargeIcon(NotificationPolicy.brandIcon(this)).setContentTitle("Doctor SV Campo").setContentText(body).setStyle(new Notification.BigTextStyle().bigText(body)).setVisibility(Notification.VISIBILITY_PRIVATE).setAutoCancel(true).setContentIntent(pi);
        NotificationPolicy.post(this,channel,ref,b.build());
    }

    private void showPermissionStatus(RemoteMessage remoteMessage) {
        String str;
        String str2 = remoteMessage.getData().get("recipientId");
        String str3 = remoteMessage.getData().get("permissionId");
        String str4 = remoteMessage.getData().get(NotificationCompat.CATEGORY_STATUS);
        if (str2 == null || str3 == null || !str3.matches("PER-[A-Za-z0-9_-]{1,100}") || str4 == null) {
            return;
        }
        if ("APROBADO".equals(str4)) {
            str = "aprobado";
        } else if ("PREAPROBADO".equals(str4)) {
            str = "preaprobado";
        } else {
            str = str4.startsWith("RECHAZADO") ? "rechazado" : null;
        }
        if (str != null && str2.equals(getSharedPreferences("incident-push", 0).getString("userId", ""))) {
            try {
                if (new TrackStore(this).sessionToken().isEmpty()) {
                    return;
                }
                if (Build.VERSION.SDK_INT < 33 || checkSelfPermission("android.permission.POST_NOTIFICATIONS") == android.content.pm.PackageManager.PERMISSION_GRANTED) {
                    NotificationPolicy.post(this, "permissions", str3, new Notification.Builder(this, NotificationPolicy.channel(this, "permissions")).setSmallIcon(R.drawable.ic_doctor).setLargeIcon(NotificationPolicy.brandIcon(this)).setContentTitle("Estado de tu permiso").setContentText(str3 + " · " + str).setCategory(NotificationCompat.CATEGORY_MESSAGE).setVisibility(Notification.VISIBILITY_PRIVATE).setAutoCancel(true).setContentIntent(PendingIntent.getActivity(this, str3.hashCode(), new Intent(this, (Class<?>) MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("permission_id",str3).putExtra("recipient_id",str2).putExtra("notification_type","permissions"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).build());
                }
            } catch (Exception unused) {
            }
        }
    }
}
