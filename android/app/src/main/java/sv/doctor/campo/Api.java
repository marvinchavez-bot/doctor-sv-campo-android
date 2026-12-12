package sv.doctor.campo;

import android.os.Build;
import org.json.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;

/** Native network operations use PostgREST. No Edge endpoint or automatic write retry. */
final class Api {
 static final String BASE="https://ypkfumskgcdfhofzjjbm.supabase.co";
 static final long requestTimeoutMillis=15000L;
 static volatile String deviceId="";
 static JSONObject deviceInfo()throws JSONException{return new JSONObject().put("manufacturer",Build.MANUFACTURER).put("model",Build.MODEL).put("androidVersion",Build.VERSION.RELEASE).put("sdk",Build.VERSION.SDK_INT).put("appVersion",BuildConfig.VERSION_NAME);}
 static String token(String token){return token==null?"":token.replaceFirst("^v2:","");}
 static JSONObject rpc(String name,JSONObject args)throws Exception{
  if(!name.matches("[a-z][a-z0-9_]+"))throw new IOException("RPC inválido");
  HttpURLConnection c=(HttpURLConnection)new URL(BASE+"/rest/v1/rpc/"+name).openConnection();
  c.setInstanceFollowRedirects(false);c.setConnectTimeout((int)requestTimeoutMillis);c.setReadTimeout((int)requestTimeoutMillis);
  c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("apikey",PublicConfig.API_KEY);c.setRequestProperty("Content-Type","application/json");
  try{byte[] payload=args.toString().getBytes(StandardCharsets.UTF_8);c.setFixedLengthStreamingMode(payload.length);try(OutputStream out=c.getOutputStream()){out.write(payload);}
   int status=c.getResponseCode();String text=read(status<400?c.getInputStream():c.getErrorStream(),12*1024*1024);Object data=new JSONTokener(text).nextValue();
   if(status<200||status>=300)throw new IOException(data instanceof JSONObject?((JSONObject)data).optString("message","No se pudo completar la consulta"):"Servidor no disponible ("+status+")");
   if(!(data instanceof JSONObject))return new JSONObject().put("result",data);return(JSONObject)data;
  }finally{c.disconnect();}
 }
 static Object call(String method,JSONArray args)throws Exception{
  if("androidUpdate".equals(method))return rpc("doctor_apk_version",new JSONObject());
  if("api".equals(method)&&("registerPush".equals(args.optString(1))||"unregisterPush".equals(args.optString(1)))){
   return rpc("doctor_directo_operar",new JSONObject().put("p_token",token(args.getString(0))).put("p_accion","registrar_push").put("p_datos",new JSONObject().put("p_accion","registerPush".equals(args.getString(1))?"registrar":"retirar").put("p_token",args.getJSONObject(2).getString("token"))));
  }
  throw new IOException("La operación debe utilizar el transporte RPC del panel.");
 }
 static String read(InputStream in,int limit)throws IOException{if(in==null)return"{}";try(InputStream input=in;ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] b=new byte[8192];int n,total=0;while((n=input.read(b))!=-1){total+=n;if(total>limit)throw new IOException("Respuesta demasiado grande");out.write(b,0,n);}return out.toString(StandardCharsets.UTF_8.name());}}
 private Api(){}
}
