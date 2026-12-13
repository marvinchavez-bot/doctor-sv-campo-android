package sv.doctor.campo;

import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import org.json.*;
import java.io.*;
import java.net.*;
import java.security.MessageDigest;
import java.util.concurrent.Executors;

final class UpdateManager {
 private JSONObject githubManifest()throws Exception {HttpURLConnection c=(HttpURLConnection)new URL("https://raw.githubusercontent.com/marvinchavez-bot/doctor-sv-campo-android/refs/heads/main/update.json?t="+System.currentTimeMillis()).openConnection();c.setConnectTimeout(10000);c.setReadTimeout(10000);c.setUseCaches(false);c.setRequestProperty("Cache-Control","no-cache");try{if(c.getResponseCode()!=200)throw new IOException("No se pudo comprobar la actualización");return new JSONObject(Api.read(c.getInputStream(),65536));}finally{c.disconnect();}}
 private JSONObject updateManifest()throws Exception {JSONObject server=null,github=null;try{server=Api.rpc("doctor_apk_version",new JSONObject());}catch(Exception ignored){}try{github=githubManifest();}catch(Exception ignored){}JSONObject result=UpdatePolicy.newest(server,github);if(result==null)throw new IOException("No se pudo comprobar la actualización. Revisa la conexión y vuelve a intentar.");return result;}

 private final Activity activity;
 private JSONObject pendingPermissionUpdate;
 private final java.util.concurrent.atomic.AtomicBoolean checking=new java.util.concurrent.atomic.AtomicBoolean(false);
 UpdateManager(Activity a){activity=a;}
 void check(boolean explicit){
  android.content.SharedPreferences p=activity.getSharedPreferences("updates",Context.MODE_PRIVATE);if(!explicit&&System.currentTimeMillis()-p.getLong("checked",0)<6*3600000L)return;
  if(!checking.compareAndSet(false,true))return;
  java.util.concurrent.ExecutorService executor=Executors.newSingleThreadExecutor();executor.execute(()->{try{JSONObject u=updateManifest();p.edit().putLong("checked",System.currentTimeMillis()).apply();PackageInfo installedInfo=activity.getPackageManager().getPackageInfo(activity.getPackageName(),0);long current=Build.VERSION.SDK_INT>=28?installedInfo.getLongVersionCode():installedInfo.versionCode;String installedName=installedInfo.versionName==null?BuildConfig.VERSION_NAME:installedInfo.versionName;if(!UpdatePolicy.newer(u,current)){if(explicit)message("Versión instalada: "+installedName+" (código "+current+").\nTienes la versión más reciente publicada.");return;}activity.runOnUiThread(()->{if(!activity.isFinishing())Dialogs.show(activity,"Doctor SV Campo "+u.optString("versionName"),"Versión instalada: "+installedName+" (código "+current+").\nNueva actualización: "+u.optString("versionName")+" (código "+u.optLong("versionCode")+").\n\n"+u.optString("notes")+"\nAndroid pedirá confirmar la instalación. Tus registros se conservan.","Descargar actualización",()->download(u),"Después",null);});}catch(Exception e){if(explicit)message(e.getMessage());}finally{checking.set(false);executor.shutdown();}});
 }
 private void message(String text){activity.runOnUiThread(()->{if(!activity.isFinishing())Dialogs.show(activity,"Actualizaciones",text,"Aceptar",null,null,null);});}
 private void download(JSONObject update){
  if(!activity.getPackageManager().canRequestPackageInstalls()){pendingPermissionUpdate=update;Dialogs.show(activity,"Permitir actualizar esta app","Habilita Permitir desde esta fuente para Doctor SV Campo. Al regresar continuará la descarga. Android pedirá confirmar la instalación.","Abrir ajustes",()->activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+activity.getPackageName()))),"Cancelar",()->pendingPermissionUpdate=null);return;}
  ProgressDialog progress=new ProgressDialog(activity);progress.setMessage("Descargando y verificando actualización…");progress.setCancelable(false);progress.show();
  java.util.concurrent.ExecutorService executor=Executors.newSingleThreadExecutor();executor.execute(()->{try{File folder=new File(activity.getCacheDir(),"updates");if(!folder.exists()&&!folder.mkdirs())throw new IOException("No se pudo preparar la descarga.");File apk=new File(folder,"DoctorSV-update.apk");String url=update.getString("url");HttpURLConnection connection=null;
   for(int i=0;i<6;i++){URL target=new URL(url);if(!target.getProtocol().equals("https"))throw new IOException("Las actualizaciones requieren HTTPS.");connection=(HttpURLConnection)target.openConnection();connection.setInstanceFollowRedirects(false);connection.setConnectTimeout(20000);connection.setReadTimeout(60000);int status=connection.getResponseCode();if(status>=300&&status<400){String location=connection.getHeaderField("Location");connection.disconnect();if(location==null)throw new IOException("Descarga no disponible.");url=new URL(target,location).toString();continue;}if(status!=200)throw new IOException("No se pudo descargar el APK ("+status+").");break;}
   if(connection==null||connection.getResponseCode()!=200)throw new IOException("Descarga inválida.");MessageDigest sha=MessageDigest.getInstance("SHA-256");
   try(InputStream in=connection.getInputStream();OutputStream out=new FileOutputStream(apk)){byte[] b=new byte[16384];int n;long total=0;while((n=in.read(b))!=-1){total+=n;if(total>150*1024*1024)throw new IOException("APK demasiado grande.");sha.update(b,0,n);out.write(b,0,n);}}finally{connection.disconnect();}
   if(!hex(sha.digest()).equalsIgnoreCase(update.getString("sha256")))throw new IOException("El archivo descargado no coincide con la versión publicada.");
   PackageManager pm=activity.getPackageManager();int flags=Build.VERSION.SDK_INT>=28?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES;PackageInfo installed=pm.getPackageInfo(activity.getPackageName(),flags),candidate=pm.getPackageArchiveInfo(apk.getAbsolutePath(),flags);
   if(candidate==null||!activity.getPackageName().equals(candidate.packageName)||(Build.VERSION.SDK_INT>=28?candidate.getLongVersionCode():candidate.versionCode)!=update.getLong("versionCode")||(Build.VERSION.SDK_INT>=28?candidate.getLongVersionCode():candidate.versionCode)<=(Build.VERSION.SDK_INT>=28?installed.getLongVersionCode():installed.versionCode))throw new IOException("El APK no corresponde a una actualización de Doctor SV Campo.");
   Signature[] old=Build.VERSION.SDK_INT>=28?installed.signingInfo.getApkContentsSigners():installed.signatures,next=Build.VERSION.SDK_INT>=28?candidate.signingInfo.getApkContentsSigners():candidate.signatures;
   if(old.length!=next.length||old.length!=1||!old[0].equals(next[0]))throw new IOException("La firma de la actualización es diferente. No se instalará.");
   Uri uri=FileProvider.getUriForFile(activity,activity.getPackageName()+".updates",apk);activity.runOnUiThread(()->{progress.dismiss();activity.startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));});
  }catch(Exception e){activity.runOnUiThread(progress::dismiss);message(e.getMessage());}finally{executor.shutdown();}});
 }
 void resumeAfterPermission(){if(pendingPermissionUpdate!=null&&activity.getPackageManager().canRequestPackageInstalls()){JSONObject update=pendingPermissionUpdate;pendingPermissionUpdate=null;download(update);}}
 private static String hex(byte[] bytes){StringBuilder s=new StringBuilder();for(byte b:bytes)s.append(String.format(java.util.Locale.ROOT,"%02x",b&255));return s.toString();}
}
