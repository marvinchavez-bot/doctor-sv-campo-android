package sv.doctor.campo;
import android.content.*;import com.google.firebase.messaging.FirebaseMessaging;import java.util.concurrent.*;import org.json.*;
final class PushRegistration {
 private static final ExecutorService queue=Executors.newSingleThreadExecutor();
 static void refresh(Context c){try{FirebaseMessaging.getInstance().getToken().addOnSuccessListener(t->register(c,t));}catch(Exception ignored){}}
 static void register(Context c,String value){Context context=c.getApplicationContext();queue.execute(()->{try{TrackStore store=new TrackStore(context);String token=store.sessionToken();if(token.isEmpty())return;JSONObject r=(JSONObject)Api.call("api",new JSONArray().put(token).put("registerPush").put(new JSONObject().put("token",value)));if(token.equals(store.sessionToken()))context.getSharedPreferences("incident-push",0).edit().putString("userId",r.getString("userId")).putString("fcm",value).apply();}catch(Exception ignored){}});}
 static void logout(Context c,String token){SharedPreferences p=c.getApplicationContext().getSharedPreferences("incident-push",0);String value=p.getString("fcm","");p.edit().clear().commit();if(!token.isEmpty()&&!value.isEmpty())queue.execute(()->{try{Api.call("api",new JSONArray().put(token).put("unregisterPush").put(new JSONObject().put("token",value)));}catch(Exception ignored){}});}
 private PushRegistration(){}
}
