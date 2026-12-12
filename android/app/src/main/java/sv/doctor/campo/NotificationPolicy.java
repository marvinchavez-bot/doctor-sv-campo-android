package sv.doctor.campo;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import java.util.Arrays;
import org.json.JSONException;
import org.json.JSONObject;

/* JADX INFO: loaded from: classes.dex */
final class NotificationPolicy {
    private static Bitmap brandBitmap;

    NotificationPolicy() {
    }

    static synchronized Bitmap brandIcon(Context context) {
        Bitmap bitmap = brandBitmap;
        if (bitmap == null || bitmap.isRecycled()) {
            brandBitmap = BitmapFactory.decodeResource(context.getResources(), R.drawable.ic_launcher_logo);
        }
        return brandBitmap;
    }

    static synchronized void post(Context context, String str, String str2, Notification notification) {
        SharedPreferences sharedPreferences = context.getSharedPreferences("notice-dedup", 0);
        String str3 = str + ":" + str2;
        long jCurrentTimeMillis = System.currentTimeMillis();
        long j = sharedPreferences.getLong("at", 0L);
        if (!str3.equals(sharedPreferences.getString("key", "")) || jCurrentTimeMillis < j || jCurrentTimeMillis - j >= 3000) {
            sharedPreferences.edit().putString("key", str3).putLong("at", jCurrentTimeMillis).apply();
            ((NotificationManager) context.getSystemService(NotificationManager.class)).notify(str3.hashCode(), notification);
        }
    }

    static void foreground(Context context, String str, String str2) {
        StringBuilder sb;
        if (Arrays.asList("permissions", "incidents", "routes", "requests").contains(str) && str2 != null && str2.matches("[A-Za-z0-9_-]{1,150}")) {
            if (Build.VERSION.SDK_INT < 33 || context.checkSelfPermission("android.permission.POST_NOTIFICATIONS") == android.content.pm.PackageManager.PERMISSION_GRANTED) {
                Intent target=new Intent(context,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("notification_type",str).putExtra("notification_ref",str2).putExtra("recipient_id",context.getSharedPreferences("incident-push",0).getString("userId",""));
                if("permissions".equals(str))target.putExtra("permission_id",str2);else if("incidents".equals(str))target.putExtra("incident_id",str2);else if("routes".equals(str))target.putExtra("route_id",str2);
                PendingIntent activity = PendingIntent.getActivity(context, (str + str2).hashCode(),target, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                Notification.Builder contentTitle = new Notification.Builder(context, channel(context, str)).setSmallIcon(R.drawable.ic_doctor).setLargeIcon(brandIcon(context)).setContentTitle("Doctor SV Campo");
                if ("permissions".equals(str)) {
                    sb = new StringBuilder("Actualización de permisos · ");
                } else {
                    sb = "requests".equals(str) ? new StringBuilder("Solicitud de cierre anticipado · ") : new StringBuilder("Actualización de incidencia · ");
                }
                post(context, str, str2, contentTitle.setContentText(sb.append(str2).toString()).setCategory(NotificationCompat.CATEGORY_MESSAGE).setVisibility(Notification.VISIBILITY_PRIVATE).setAutoCancel(true).setContentIntent(activity).build());
            }
        }
    }

    static String channel(Context context, String str) {
        String str2;
        NotificationManager notificationManager = (NotificationManager) context.getSystemService(NotificationManager.class);
        NotificationChannel notificationChannel = notificationManager.getNotificationChannel(str);
        String str3 = (notificationChannel == null || !(notificationChannel.getImportance() == android.content.pm.PackageManager.PERMISSION_GRANTED || notificationChannel.getSound() == null || ((Build.VERSION.SDK_INT >= 29 && notificationChannel.hasUserSetImportance()) || (Build.VERSION.SDK_INT >= 30 && notificationChannel.hasUserSetSound())))) ? str + "_alerts_v2" : str;
        if (notificationManager.getNotificationChannel(str3) == null) {
            if ("permissions".equals(str)) {
                str2 = "Permisos";
            } else if ("requests".equals(str)) {
                str2 = "Solicitudes de cierre anticipado";
            } else {
                str2 = "routes".equals(str) ? "Rutas asignadas" : "Incidencias y actualizaciones";
            }
            NotificationChannel notificationChannel2 = new NotificationChannel(str3, str2, NotificationManager.IMPORTANCE_HIGH);
            notificationChannel2.enableVibration(true);
            notificationChannel2.setVibrationPattern(new long[]{0, 180, 90, 180});
            notificationChannel2.setSound(RingtoneManager.getDefaultUri(2), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            notificationManager.createNotificationChannel(notificationChannel2);
        }
        return str3;
    }

    static void ensure(Context context) {
        String[] strArr = {"permissions", "incidents", "routes", "requests"};
        for (int i = 0; i < 4; i++) {
            channel(context, strArr[i]);
        }
    }

    static JSONObject status(Context context) throws JSONException {
        NotificationManager notificationManager = (NotificationManager) context.getSystemService(NotificationManager.class);
        JSONObject jSONObject = new JSONObject();
        jSONObject.put("enabled", notificationManager.areNotificationsEnabled() && (Build.VERSION.SDK_INT < 33 || context.checkSelfPermission("android.permission.POST_NOTIFICATIONS") == android.content.pm.PackageManager.PERMISSION_GRANTED));
        String[] strArr = {"permissions", "incidents", "routes", "requests"};
        for (int i = 0; i < 4; i++) {
            String str = strArr[i];
            NotificationChannel notificationChannel = notificationManager.getNotificationChannel(channel(context, str));
            jSONObject.put(str + "Blocked", notificationChannel.getImportance() == android.content.pm.PackageManager.PERMISSION_GRANTED);
            jSONObject.put(str + "Sound", notificationChannel.getSound() != null);
            jSONObject.put(str + "Vibration", notificationChannel.shouldVibrate());
        }
        return jSONObject;
    }
}
