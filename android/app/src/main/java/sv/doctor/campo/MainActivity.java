package sv.doctor.campo;

import android.Manifest;import android.app.*;import android.content.*;import android.content.pm.PackageManager;import android.net.Uri;import android.os.*;import android.provider.Settings;import android.view.*;import android.webkit.*;import android.widget.*;import java.io.*;import java.util.*;import java.util.concurrent.*;import org.json.*;

public class MainActivity extends Activity {
 private WebView web;private TrackStore store;private GpsGate gps;private ValueCallback<Uri[]> fileCallback;
 private final Handler main=new Handler(Looper.getMainLooper());private final ExecutorService worker=Executors.newFixedThreadPool(3);
 private static final String ORIGIN="https://appassets.androidplatform.net/assets/";
 @Override public void onCreate(Bundle state){super.onCreate(state);store=new TrackStore(this);Api.deviceId=store.device();NotificationPolicy.ensure(this);
  LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setBackgroundColor(0xff123f85);web=new WebView(this);root.addView(web,new LinearLayout.LayoutParams(-1,-1));setContentView(root);
  root.setOnApplyWindowInsetsListener((v,insets)->{if(Build.VERSION.SDK_INT>=30){android.graphics.Insets i=insets.getInsets(WindowInsets.Type.systemBars());v.setPadding(i.left,i.top,i.right,i.bottom);}else v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());return insets;});
  WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(true);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setSafeBrowsingEnabled(true);s.setGeolocationEnabled(false);
  web.addJavascriptInterface(new Bridge(),"DoctorAndroid");gps=new GpsGate(this,h->sendEvent("doctorGpsState",h));
  web.setWebViewClient(new WebViewClient(){
   public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){Uri u=req.getUrl();if("appassets.androidplatform.net".equals(u.getHost())){try{String p=u.getPath();if(p==null||!p.startsWith("/assets/")||p.contains(".."))throw new IOException();String mime=p.endsWith(".html")?"text/html":p.endsWith(".js")?"application/javascript":p.endsWith(".css")?"text/css":p.endsWith(".png")?"image/png":"application/octet-stream";WebResourceResponse r=new WebResourceResponse(mime,"UTF-8",getAssets().open(p.substring(8)));java.util.Map<String,String> headers=new java.util.HashMap<>();headers.put("Content-Security-Policy","frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'");headers.put("Cache-Control","no-cache");r.setResponseHeaders(headers);return r;}catch(Exception e){return new WebResourceResponse("text/plain","UTF-8",404,"Not found",null,new ByteArrayInputStream(new byte[0]));}}
    if(u.getPath()!=null&&u.getPath().contains("/functions/v1/"))return new WebResourceResponse("text/plain","UTF-8",403,"RPC required",null,new ByteArrayInputStream(new byte[0]));return null;}
   public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){if(r.getUrl().toString().startsWith(ORIGIN))return false;if("https".equals(r.getUrl().getScheme()))try{startActivity(new Intent(Intent.ACTION_VIEW,r.getUrl()));}catch(Exception ignored){}return true;}
   public void onReceivedSslError(WebView v,SslErrorHandler h,android.net.http.SslError e){h.cancel();}
   public void onPageFinished(WebView v,String url){gps.refresh();consumeNotification();}
  });
  web.setWebChromeClient(new WebChromeClient(){
   public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams params){if(fileCallback!=null)fileCallback.onReceiveValue(null);fileCallback=cb;Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"image/jpeg","image/png","image/webp","application/pdf"});startActivityForResult(i,82);return true;}
   public boolean onJsConfirm(WebView v,String url,String text,JsResult result){Dialogs.show(MainActivity.this,"Doctor SV Campo",text,"Aceptar",result::confirm,"Cancelar",result::cancel);return true;}
   public boolean onJsAlert(WebView v,String url,String text,JsResult result){Dialogs.show(MainActivity.this,"Doctor SV Campo",text,"Aceptar",result::confirm,null,null);return true;}
  });
  web.loadUrl(ORIGIN+"index.html");new UpdateManager(this).check(false);
  worker.execute(()->{try{JSONObject c=store.config();if(c!=null){try{NativeSender.drain(this);}catch(Exception sync){store.error(sync.getMessage());}c=store.config();if(c==null)return;if(c.has("stoppedAt")){PendingPointsWorker.enqueue(this);}else main.post(()->{try{startForegroundService(new Intent(this,TrackingService.class));}catch(Exception e){store.error("Abre la app para reanudar la captura; los puntos se conservan");}});}}catch(Exception e){store.error("Abre la app e inicia sesión para recuperar los puntos pendientes");}});
 }
 private void sendEvent(String event,JSONObject data){main.post(()->{if(web!=null)web.evaluateJavascript("window.dispatchEvent(new CustomEvent("+JSONObject.quote(event)+",{detail:"+data+"}))",null);});}
 private void reply(String id,Object result,Exception error){try{JSONObject r=new JSONObject().put("id",id).put("ok",error==null);if(error==null)r.put("result",result==null?JSONObject.NULL:result);else r.put("error",error.getMessage()==null?"No se pudo completar la operación":error.getMessage());String script="window.doctorNativeReply&&window.doctorNativeReply("+r+")";main.post(()->{if(web!=null)web.evaluateJavascript(script,null);});}catch(Exception ignored){}}
 private void execute(JSONObject request){String id=request.optString("id");String method=request.optString("method");JSONObject data=request.optJSONObject("data");if(data==null)data=new JSONObject();final JSONObject d=data;
  main.post(()->{try{switch(method){
   case "gps":gps.request((fix,error)->reply(id,fix,error));break;
   case "phoneHealth":case "locationState":reply(id,gps.health(),null);gps.refresh();break;
   case "locationSettings":gps.showSettings();reply(id,true,null);break;
   case "status":reply(id,store.status().put("gps",gps.health()),null);break;
   case "start":startTrackingReconciled(id,d);break;
   case "stop":case "finishJourney":store.requestStop();startForegroundService(new Intent(this,TrackingService.class).setAction("STOP"));reply(id,store.status(),null);break;
   case "syncNow":if(store.config()!=null)startForegroundService(new Intent(this,TrackingService.class).setAction("SYNC"));reply(id,true,null);break;
   case "prepareFinish":if(d.optJSONObject("gps")!=null){JSONObject fix=new JSONObject(d.getJSONObject("gps").toString());fix.put("id",java.util.UUID.randomUUID().toString());store.add(fix);}if(store.config()!=null)startForegroundService(new Intent(this,TrackingService.class).setAction("PAUSE"));reply(id,true,null);break;
   case "resumeAfterMark":if(store.config()!=null)startForegroundService(new Intent(this,TrackingService.class));reply(id,true,null);break;
   case "updates":new UpdateManager(this).check(true);reply(id,true,null);break;
   case "pushRegister":PushRegistration.refresh(this);reply(id,NotificationPolicy.status(this),null);break;
   case "pushPermission":if(Build.VERSION.SDK_INT>=33)requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},73);reply(id,true,null);break;
   case "notificationStatus":reply(id,NotificationPolicy.status(this),null);break;
   case "notificationSettings":startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));reply(id,true,null);break;
   case "batterySettings":startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));reply(id,true,null);break;
   case "notify":NotificationPolicy.foreground(this,d.optString("type"),d.optString("id"));reply(id,true,null);break;
   default:reply(id,null,new Exception("Acción Android no permitida: "+method));
  }}catch(Exception e){reply(id,null,e);}});
 }
 private void startTrackingReconciled(String id,JSONObject data){
  worker.execute(()->{try{
   String raw=Api.token(store.sessionToken());if(raw.isEmpty())throw new Exception("Inicia sesión antes de activar el tracking");
   if(!store.device().equals(data.optString("deviceId")))throw new Exception("Dispositivo de tracking inválido");
   // Verify the old session even with an empty queue: a remote Admin closure must release its lease.
   if(store.config()!=null)NativeSender.drain(this);
   JSONObject old=store.config();if(old!=null&&!old.optString("sessionId").equals(data.optString("sessionId")))throw new Exception("La sesión anterior sigue abierta o tiene puntos pendientes. Sincroniza antes de iniciar otra");
   long sid=Long.parseLong(data.getString("sessionId").replaceFirst("^v2:",""));
   JSONObject remote=Api.rpc("doctor_apk_tracking_estado",new JSONObject().put("p_token",raw).put("p_sesion",sid).put("p_dispositivo",store.device()));
   if(remote.optBoolean("closed"))throw new Exception("El administrador ya cerró este tracking. Actualiza la pantalla e inicia el de hoy");
   if(!remote.optBoolean("hoy"))throw new Exception("Este tracking pertenece a otro día. Actualiza la pantalla para iniciar el de hoy");
   main.post(()->gps.request((fix,error)->{if(error!=null){reply(id,null,error);return;}try{
    if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},72);throw new Exception("Autoriza las notificaciones y pulsa Reanudar captura");}
    JSONObject current=store.config();if(current!=null&&current.has("stoppedAt"))throw new Exception("Hay un cierre pendiente de sincronizar");
    data.put("token",raw);data.remove("stoppedAt");store.config(data);startForegroundService(new Intent(this,TrackingService.class));reply(id,store.status(),null);
   }catch(Exception e){reply(id,null,e);}}));
  }catch(Exception e){reply(id,null,e);}});
 }
 private class Bridge {
  @JavascriptInterface public String deviceId(){return store.device();}
  @JavascriptInterface public String deviceInfo(){try{return Api.deviceInfo().toString();}catch(Exception e){return"{}";}}
  @JavascriptInterface public String heartbeatResponse(){return getSharedPreferences("native-track",0).getString("heartbeat-response","");}
  @JavascriptInterface public String sessionToken(){try{return store.sessionToken();}catch(Exception e){return"";}}
  @JavascriptInterface public boolean saveSession(String value){try{String previous=store.sessionToken();if(value.isEmpty())PushRegistration.logout(MainActivity.this,previous);store.sessionToken(value);JSONObject c=store.config();if(c!=null&&!value.isEmpty()){c.put("token",Api.token(value));store.config(c);}return true;}catch(Exception e){return false;}}
  @JavascriptInterface public void postMessage(String json){try{if(json.length()>500000)throw new Exception("Solicitud Android demasiado grande");execute(new JSONObject(json));}catch(Exception ignored){}}
  @JavascriptInterface public String pendingIncident(){try{Intent i=getIntent();return new JSONObject().put("id",i.getStringExtra("incident_id")).put("routeId",i.getStringExtra("route_id")).put("permissionId",i.getStringExtra("permission_id")).put("type",i.getStringExtra("notification_type")).put("ref",i.getStringExtra("notification_ref")).put("recipient",i.getStringExtra("recipient_id")).toString();}catch(Exception e){return"{}";}}
  @JavascriptInterface public void clearIncident(){main.post(()->{for(String k:new String[]{"incident_id","route_id","permission_id","notification_type","notification_ref","recipient_id"})getIntent().removeExtra(k);});}
 }
 private void consumeNotification(){if(web!=null)web.evaluateJavascript("window.doctorConsumeIncident&&window.doctorConsumeIncident()",null);}
 @Override protected void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);consumeNotification();}
 @Override protected void onResume(){super.onResume();if(gps!=null)gps.refresh();}
 @Override public void onRequestPermissionsResult(int code,String[] p,int[] grants){super.onRequestPermissionsResult(code,p,grants);if(code==71)gps.permissionsChanged();else if(code==72||code==73)sendEvent("doctorNotificationState",new JSONObject());}
 @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);if(request==74){gps.resolutionResult();return;}if(request==82&&fileCallback!=null){ValueCallback<Uri[]> cb=fileCallback;fileCallback=null;if(result!=RESULT_OK||data==null||data.getData()==null){cb.onReceiveValue(null);return;}worker.execute(()->{try{Uri uri=ImageCompressor.compress(this,data.getData());main.post(()->cb.onReceiveValue(new Uri[]{uri}));}catch(Exception e){main.post(()->{cb.onReceiveValue(null);Dialogs.show(this,"Fotografía",e.getMessage(),"Aceptar",null,null,null);});}});}}
 @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}
 @Override protected void onDestroy(){if(gps!=null)gps.close();worker.shutdown();main.removeCallbacksAndMessages(null);if(web!=null){web.removeJavascriptInterface("DoctorAndroid");web.destroy();web=null;}super.onDestroy();}
}
