package sv.doctor.campo;
import org.json.JSONObject;import org.junit.Test;import static org.junit.Assert.*;
public class UpdatePolicyTest {
 private JSONObject manifest(int code,boolean revision)throws Exception{return new JSONObject().put("versionName","10.0.0.30").put("versionCode",code).put("sha256","a".repeat(64)).put("url","https://github.com/marvinchavez-bot/doctor-sv-campo-android/releases/download/v10.0.0.30"+(revision?"-r"+code:"")+"/DoctorSV-Campo-10.0.0.30"+(revision?"-r"+code:"")+".apk");}
 @Test public void sameNameHigherCodeIsUpdate()throws Exception{assertTrue(UpdatePolicy.newer(manifest(64,true),63));assertFalse(UpdatePolicy.newer(manifest(64,true),64));}
 @Test public void cachedGithubCannotHideNewerServer()throws Exception{assertEquals(64,UpdatePolicy.newest(manifest(64,true),manifest(63,false)).getInt("versionCode"));}
 @Test public void githubCanRecoverFailedServer()throws Exception{assertEquals(64,UpdatePolicy.newest(null,manifest(64,true)).getInt("versionCode"));}
 @Test public void malformedManifestCannotDisableValidChannel()throws Exception{JSONObject invalid=manifest(65,true).put("sha256","incompleto");assertEquals(64,UpdatePolicy.newest(invalid,manifest(64,true)).getInt("versionCode"));assertNull(UpdatePolicy.newest(invalid,null));}
 @Test public void installerOnlyAcceptsVersionBoundRepositoryAssets()throws Exception{assertFalse(UpdatePolicy.valid(manifest(64,true).put("url","https://example.test/app.apk")));assertFalse(UpdatePolicy.valid(manifest(64,true).put("versionCode",65)));}
 @Test public void installedVersionBridgeIsPresentAndPublic()throws Exception{java.lang.reflect.Method method=Class.forName("sv.doctor.campo.MainActivity$Bridge").getDeclaredMethod("appVersion");assertEquals(String.class,method.getReturnType());assertTrue(java.lang.reflect.Modifier.isPublic(method.getModifiers()));}
}
