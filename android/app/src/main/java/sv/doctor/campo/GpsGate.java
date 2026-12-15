package sv.doctor.campo;

import android.Manifest;
import android.app.Activity;
import android.content.*;
import android.content.pm.PackageManager;
import android.location.*;
import android.os.*;
import com.google.android.gms.common.api.ResolvableApiException;
import com.google.android.gms.location.*;
import com.google.android.gms.tasks.CancellationTokenSource;
import java.time.Instant;
import org.json.*;

/** GPS provider and high-accuracy settings are checked again for each action. */
final class GpsGate {
 interface Result{void complete(JSONObject fix,Exception error);}
 interface Changed{void update(JSONObject health);}
 private final Activity activity;private final Changed changed;private final Handler handler=new Handler(Looper.getMainLooper());
 private final FusedLocationProviderClient fused;private final SettingsClient settings;private final LocationManager manager;
 private CancellationTokenSource cancellation;private boolean ready=false,resolutionOpen=false,satelliteMode=false;private Result pending;private Runnable deadline;private boolean closed=false;private android.location.LocationListener satelliteListener;
 private final java.util.List<Result> joinedRequests=new java.util.ArrayList<>();
 private final BroadcastReceiver receiver=new BroadcastReceiver(){public void onReceive(Context c,Intent i){ready=false;notifyChanged();check(false,null);}};
 private final android.database.ContentObserver observer=new android.database.ContentObserver(new Handler(Looper.getMainLooper())){public void onChange(boolean self){ready=false;notifyChanged();check(false,null);}};
 GpsGate(Activity a,Changed listener){activity=a;changed=listener;fused=LocationServices.getFusedLocationProviderClient(a);settings=LocationServices.getSettingsClient(a);manager=(LocationManager)a.getSystemService(Context.LOCATION_SERVICE);
  IntentFilter filter=new IntentFilter(LocationManager.PROVIDERS_CHANGED_ACTION);filter.addAction(LocationManager.MODE_CHANGED_ACTION);
  androidx.core.content.ContextCompat.registerReceiver(a,receiver,filter,androidx.core.content.ContextCompat.RECEIVER_NOT_EXPORTED);
  a.getContentResolver().registerContentObserver(android.provider.Settings.Secure.getUriFor(android.provider.Settings.Secure.LOCATION_MODE),false,observer);
 }
 private boolean gps(){try{return manager.isProviderEnabled(LocationManager.GPS_PROVIDER);}catch(Exception e){return false;}}
 private boolean permission(){return activity.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED;}
 JSONObject health(){try{return new JSONObject().put("locationPermission",permission()).put("locationEnabled",gps()).put("highAccuracy",ready).put("ready",permission()&&gps()&&ready);}catch(JSONException e){return new JSONObject();}}
 private void notifyChanged(){changed.update(health());}
 void refresh(){check(false,null);}
 void request(Result result){if(closed){result.complete(null,new Exception("Pantalla cerrada. Abre nuevamente DoctorSV Campo"));return;}if(pending!=null){joinedRequests.add(result);return;}pending=result;deadline=()->{if(pending==result)finish(null,new Exception("No se obtuvo una señal GPS precisa. Acércate a un lugar abierto y vuelve a intentar"));};handler.postDelayed(deadline,45000L);
  if(!permission()){activity.requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION},71);return;}
  check(true,()->fix());
 }
 void permissionsChanged(){if(pending!=null){if(permission())check(true,()->fix());else finish(null,new Exception("Autoriza ubicación precisa para continuar"));}else refresh();}
 void resolutionResult(){resolutionOpen=false;if(pending!=null)check(false,()->fix());else refresh();}
 private void check(boolean resolve,Runnable success){
  final Result expected=pending;if(closed)return;
  com.google.android.gms.location.LocationRequest request=new com.google.android.gms.location.LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY,5000L).setMinUpdateIntervalMillis(1000L).build();
  settings.checkLocationSettings(new LocationSettingsRequest.Builder().addLocationRequest(request).setAlwaysShow(true).build()).addOnSuccessListener(r->{if(closed||success!=null&&pending!=expected)return;
   settings.isGoogleLocationAccuracyEnabled().addOnSuccessListener(accuracy->{if(closed||success!=null&&pending!=expected)return;satelliteMode=!Boolean.TRUE.equals(accuracy);ready=permission()&&gps();notifyChanged();if(ready){if(success!=null)success.run();}else if(success!=null)finish(null,new Exception("Autoriza ubicación precisa y activa el GPS para continuar"));}).addOnFailureListener(e->{if(closed||success!=null&&pending!=expected)return;satelliteFallback(success);});
  }).addOnFailureListener(e->{if(closed||success!=null&&pending!=expected)return;ready=false;notifyChanged();if(resolve&&e instanceof ResolvableApiException&&!resolutionOpen){try{resolutionOpen=true;((ResolvableApiException)e).startResolutionForResult(activity,74);return;}catch(IntentSender.SendIntentException ignored){resolutionOpen=false;}}
   satelliteFallback(success);
  });
 }
 private void satelliteFallback(Runnable success){satelliteMode=true;ready=permission()&&gps();notifyChanged();if(success!=null){if(ready)success.run();else finish(null,new Exception("Autoriza ubicación precisa y activa el GPS para continuar"));}}
 void showSettings(){activity.startActivity(new Intent(android.provider.Settings.ACTION_LOCATION_SOURCE_SETTINGS));}
 @SuppressWarnings("MissingPermission") private void fix(){
  if(pending==null||cancellation!=null||closed)return;
  if(!permission()||!gps()||!ready){finish(null,new Exception("GPS de alta precisión desactivado"));return;}
  if(satelliteMode){satelliteFix();return;}
  cancellation=new CancellationTokenSource();final CancellationTokenSource current=cancellation;
  CurrentLocationRequest req=new CurrentLocationRequest.Builder().setPriority(Priority.PRIORITY_HIGH_ACCURACY).setMaxUpdateAgeMillis(0L).setDurationMillis(14500L).build();
  handler.postDelayed(()->{if(cancellation==current){current.cancel();finish(null,new Exception("No se obtuvo una señal fresca de hasta 60 m. Acércate a un lugar abierto y vuelve a intentar"));}},15000L);
  fused.getCurrentLocation(req,current.getToken()).addOnSuccessListener(l->{if(cancellation!=current)return;
   long age=l==null?Long.MAX_VALUE:Math.max(0,(SystemClock.elapsedRealtimeNanos()-l.getElapsedRealtimeNanos())/1_000_000L);boolean mock=l!=null&&(Build.VERSION.SDK_INT>=31?l.isMock():l.isFromMockProvider());
   if(l==null||!GpsPolicy.acceptable(gps(),ready,mock,l.hasAccuracy(),l.getAccuracy(),age)){finish(null,new Exception("Se requiere una señal GPS real de menos de 15 segundos y precisión de hasta 60 m"));return;}
   try{finish(new JSONObject().put("lat",l.getLatitude()).put("lng",l.getLongitude()).put("accuracy",l.getAccuracy()).put("at",Instant.ofEpochMilli(l.getTime()).toString()).put("mock",false).put("age_ms",age),null);}catch(JSONException e){finish(null,e);}
  }).addOnFailureListener(e->{if(cancellation==current)finish(null,e);});
 }
 @SuppressWarnings("MissingPermission") private void satelliteFix(){
  if(pending==null||satelliteListener!=null||closed)return;final Result expected=pending;
  satelliteListener=new android.location.LocationListener(){public void onLocationChanged(Location l){
   if(closed||pending!=expected)return;long age=(SystemClock.elapsedRealtimeNanos()-l.getElapsedRealtimeNanos())/1_000_000L;boolean mock=Build.VERSION.SDK_INT>=31?l.isMock():l.isFromMockProvider();
   if(!GpsPolicy.acceptable(gps(),permission(),mock,l.hasAccuracy(),l.getAccuracy(),age))return;
   try{finish(new JSONObject().put("lat",l.getLatitude()).put("lng",l.getLongitude()).put("accuracy",l.getAccuracy()).put("at",Instant.ofEpochMilli(l.getTime()).toString()).put("mock",false).put("age_ms",age),null);}catch(JSONException e){finish(null,e);}
  }public void onProviderDisabled(String provider){if(pending==expected)finish(null,new Exception("GPS desactivado durante la comprobación"));}public void onProviderEnabled(String provider){}public void onStatusChanged(String provider,int status,Bundle extras){}};
  try{manager.requestLocationUpdates(LocationManager.GPS_PROVIDER,1000L,0f,satelliteListener,Looper.getMainLooper());}catch(Exception e){finish(null,new Exception("No se pudo acceder al GPS del teléfono. Revisa el permiso de ubicación precisa de DoctorSV Campo"));}
 }
 private void finish(JSONObject fix,Exception error){Result result=pending;pending=null;java.util.List<Result> joined=new java.util.ArrayList<>(joinedRequests);joinedRequests.clear();if(deadline!=null){handler.removeCallbacks(deadline);deadline=null;}if(cancellation!=null){cancellation.cancel();cancellation=null;}if(satelliteListener!=null){manager.removeUpdates(satelliteListener);satelliteListener=null;}if(result!=null)result.complete(fix,error);for(Result listener:joined)listener.complete(fix,error);}
 void close(){closed=true;finish(null,new Exception("Pantalla cerrada"));activity.unregisterReceiver(receiver);activity.getContentResolver().unregisterContentObserver(observer);handler.removeCallbacksAndMessages(null);}
}
