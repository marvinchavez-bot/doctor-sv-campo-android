package sv.doctor.campo;
import org.json.JSONObject;
/** Only complete, version-bound releases can reach Android's installer. */
final class UpdatePolicy {
 static boolean valid(JSONObject value){if(value==null)return false;String name=value.optString("versionName"),url=value.optString("url");long code=value.optLong("versionCode",0);if(!name.matches("[0-9]+(?:\\.[0-9]+){1,3}")||code<=0||!value.optString("sha256").matches("[a-fA-F0-9]{64}"))return false;String base="https://github.com/marvinchavez-bot/doctor-sv-campo-android/releases/download/v"+name;return url.equals(base+"/DoctorSV-Campo-"+name+".apk")||url.equals(base+"-r"+code+"/DoctorSV-Campo-"+name+"-r"+code+".apk");}
 static JSONObject newest(JSONObject first,JSONObject second){boolean a=valid(first),b=valid(second);if(!a)return b?second:null;if(!b)return first;return first.optLong("versionCode")>=second.optLong("versionCode")?first:second;}
 static boolean newer(JSONObject candidate,long installedCode){return valid(candidate)&&candidate.optLong("versionCode")>installedCode;}
 private UpdatePolicy(){}
}
