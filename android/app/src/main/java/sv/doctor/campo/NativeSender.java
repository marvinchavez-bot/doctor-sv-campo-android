package sv.doctor.campo;
import android.content.*;import org.json.*;import java.nio.charset.StandardCharsets;import java.time.Instant;import java.util.UUID;

/** One sender owns each durable queue. Only explicit server acknowledgements delete rows. */
final class NativeSender {
 static synchronized boolean drain(Context context)throws Exception{
  TrackStore store=new TrackStore(context);JSONObject config=store.config();if(config==null)return true;
  String token=Api.token(store.sessionToken());if(token.isEmpty())token=config.optString("token");if(!token.matches("[a-f0-9]{64}"))throw new Exception("Inicia sesión para enviar los puntos conservados");
  long session=Long.parseLong(config.getString("sessionId").replaceFirst("^v2:",""));boolean stopping=config.has("stoppedAt");
  long lastSync=context.getSharedPreferences("native-track",0).getLong("last-sync",0L);
  if(!stopping&&lastSync>0&&System.currentTimeMillis()-lastSync>=0&&System.currentTimeMillis()-lastSync<GpsPolicy.HEARTBEAT_INTERVAL_MS)return true;
  if(!store.uploadAllowed()&&!(stopping&&store.count()==0))return false;
  int pages=0;try{do{
   JSONArray batch=store.batch();String key=session+"|"+batch+(batch.length()==0?"|"+System.currentTimeMillis()/GpsPolicy.HEARTBEAT_INTERVAL_MS:"");
   String uuid=UUID.nameUUIDFromBytes(key.getBytes(StandardCharsets.UTF_8)).toString();long previous=context.getSharedPreferences("native-track",0).getLong("last-sync",0L);
   // El heartbeat de 10 minutos también confirma cierres administrativos sin puntos nuevos.
   JSONObject result=Api.rpc("registrar_batch_gps",new JSONObject().put("p_token",token).put("p_sesion",session).put("p_dispositivo",store.device()).put("p_solicitud",uuid).put("puntos_ruta",batch).put("p_desde",previous==0?JSONObject.NULL:Instant.ofEpochMilli(previous).toString()));
   if(!result.optBoolean("ok")||result.optJSONArray("accepted")==null)throw new Exception("El servidor no confirmó el lote; se conserva en el teléfono");
   JSONArray accepted=result.getJSONArray("accepted");java.util.Set<String> sent=new java.util.HashSet<>();for(int i=0;i<batch.length();i++)sent.add(batch.getJSONObject(i).getString("id"));for(int i=0;i<accepted.length();i++)if(!sent.contains(accepted.getString(i)))throw new Exception("Confirmación de puntos inválida");
   result.put("_sessionId",config.getString("sessionId"));store.accepted(accepted);store.synced();store.uploadSucceeded();store.error("");context.getSharedPreferences("native-track",0).edit().putString("heartbeat-response",result.toString()).apply();
   if(result.optBoolean("closed")){store.requestStop();stopping=true;}
   if(stopping&&store.count()==0){store.clear();return true;}
   if(batch.length()<200||accepted.length()==0)break;
  }while(++pages<4);store.uploadSucceeded();}catch(Exception error){store.uploadFailed();throw error;}
  return !stopping||store.count()==0;
 }
 private NativeSender(){}
}
