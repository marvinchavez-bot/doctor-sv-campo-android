package sv.doctor.campo;

import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;


import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.time.Instant;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONArray;
import org.json.JSONObject;

/* JADX INFO: loaded from: classes.dex */
final class TrackStore extends SQLiteOpenHelper {
    private final SharedPreferences prefs;

    TrackStore(Context context) {
        super(context, "track-points.db", (SQLiteDatabase.CursorFactory) null, 1);
        this.prefs = context.getSharedPreferences("native-track", 0);
    }

    @Override // android.database.sqlite.SQLiteOpenHelper
    public void onCreate(SQLiteDatabase sQLiteDatabase) {
        sQLiteDatabase.execSQL("CREATE TABLE points(id TEXT PRIMARY KEY,payload TEXT NOT NULL)");
    }

    @Override // android.database.sqlite.SQLiteOpenHelper
    public void onUpgrade(SQLiteDatabase sQLiteDatabase, int i, int i2) {
        throw new IllegalStateException("Se requiere migración de puntos GPS.");
    }

    synchronized String device() {
        String string;
        string = this.prefs.getString("device", null);
        if (string == null) {
            string = UUID.randomUUID().toString();
            this.prefs.edit().putString("device", string).commit();
        }
        return string;
    }

    synchronized String role(){return prefs.getString("field-role","");}
    synchronized void role(String value){prefs.edit().putString("field-role",value).apply();}
    synchronized boolean capturePermitted(){return prefs.getBoolean("capture-permitted",false)&&FieldPolicy.continuous(role());}
    synchronized void fieldState(JSONObject state){JSONObject journey=state.optJSONObject("jornada");String role=state.optString("rol");prefs.edit().putString("field-role",role).putBoolean("capture-permitted",FieldPolicy.capture(role,journey!=null&&!journey.isNull("inicio"),journey!=null&&!journey.isNull("fin"))).apply();}
    synchronized boolean uploadAllowed(){return System.currentTimeMillis()>=prefs.getLong("retry-at",0);}
    synchronized void uploadFailed(){int failures=prefs.getInt("upload-failures",0)+1;prefs.edit().putInt("upload-failures",failures).putLong("retry-at",System.currentTimeMillis()+FieldPolicy.retryDelay(failures)).apply();}
    synchronized void uploadSucceeded(){prefs.edit().remove("upload-failures").remove("retry-at").apply();}

    private SecretKey key() throws Exception {
        KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
        keyStore.load(null);
        if (!keyStore.containsAlias("doctor-tracking-v1")) {
            KeyGenerator keyGenerator = KeyGenerator.getInstance("AES", "AndroidKeyStore");
            keyGenerator.init(new KeyGenParameterSpec.Builder("doctor-tracking-v1", KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
            keyGenerator.generateKey();
        }
        return (SecretKey) keyStore.getKey("doctor-tracking-v1", null);
    }

    synchronized JSONObject config() throws Exception {
        String string = this.prefs.getString("lease", null);
        if (string == null) {
            return null;
        }
        String[] strArrSplit = string.split(":");
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(2, key(), new GCMParameterSpec(128, Base64.decode(strArrSplit[0], 2)));
        return new JSONObject(new String(cipher.doFinal(Base64.decode(strArrSplit[1], 2)), StandardCharsets.UTF_8));
    }

    synchronized void config(JSONObject jSONObject) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(1, key());
        if (!this.prefs.edit().putString("lease", Base64.encodeToString(cipher.getIV(), 2) + ":" + Base64.encodeToString(cipher.doFinal(jSONObject.toString().getBytes(StandardCharsets.UTF_8)), 2)).commit()) {
            throw new Exception("No se pudo conservar la sesión en el teléfono.");
        }
    }

    synchronized String sessionToken() throws Exception {
        String string = this.prefs.getString("session-token", null);
        if (string == null) {
            return "";
        }
        String[] strArrSplit = string.split(":");
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(2, key(), new GCMParameterSpec(128, Base64.decode(strArrSplit[0], 2)));
        return new String(cipher.doFinal(Base64.decode(strArrSplit[1], 2)), StandardCharsets.UTF_8);
    }

    synchronized void sessionToken(String str) throws Exception {
        if (str != null) {
            if (!str.isEmpty()) {
                if (str.length() > 200) {
                    throw new Exception("Sesión inválida");
                }
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(1, key());
                if (!this.prefs.edit().putString("session-token", Base64.encodeToString(cipher.getIV(), 2) + ":" + Base64.encodeToString(cipher.doFinal(str.getBytes(StandardCharsets.UTF_8)), 2)).commit()) {
                    throw new Exception("No se pudo guardar la sesión");
                }
                return;
            }
        }
        this.prefs.edit().remove("session-token").commit();
    }

    synchronized void renew(String str, long j) throws Exception {
        JSONObject jSONObjectConfig = config();
        if (jSONObjectConfig != null && str.equals(jSONObjectConfig.optString("sessionId")) && j > jSONObjectConfig.optLong("expires")) {
            jSONObjectConfig.put("expires", j);
            config(jSONObjectConfig);
        }
    }

    synchronized void requestStop() throws Exception {
        this.prefs.edit().putBoolean("capture-permitted", false).apply();
        JSONObject jSONObjectConfig = config();
        if (jSONObjectConfig != null && !jSONObjectConfig.has("stoppedAt")) {
            jSONObjectConfig.put("stoppedAt", Instant.now().toString());
            config(jSONObjectConfig);
        }
    }

    synchronized void clear() throws Exception {
        if (count() != 0) {
            throw new Exception("Quedan puntos sin sincronizar.");
        }
        this.prefs.edit().remove("lease").putString("error", "").commit();
    }

    synchronized void error(String str) {
        SharedPreferences.Editor editorEdit = this.prefs.edit();
        if (str == null) {
            str = "";
        }
        editorEdit.putString("error", str).apply();
    }

    synchronized String error() {
        return this.prefs.getString("error", "");
    }

    synchronized long count() {
        long j;
        Cursor cursorRawQuery = getReadableDatabase().rawQuery("SELECT COUNT(*) FROM points", null);
        try {
            cursorRawQuery.moveToFirst();
            j = cursorRawQuery.getLong(0);
            if (cursorRawQuery != null) {
                cursorRawQuery.close();
            }
        } catch (Throwable th) {
            if (cursorRawQuery != null) {
                try {
                    cursorRawQuery.close();
                } catch (Throwable th2) {
                    th.addSuppressed(th2);
                }
            }
            throw th;
        }
        return j;
    }

    synchronized void add(JSONObject jSONObject) throws Exception {
        if (count() >= 25000) {
            throw new Exception("Almacenamiento de tracking lleno. Sincroniza los puntos pendientes.");
        }
        ContentValues contentValues = new ContentValues();
        contentValues.put("id", jSONObject.getString("id"));
        contentValues.put("payload", jSONObject.toString());
        getWritableDatabase().insertWithOnConflict("points", null, contentValues, 4);
    }

    synchronized JSONArray batch() throws Exception {
        JSONArray jSONArray;
        jSONArray = new JSONArray();
        Cursor cursorRawQuery = getReadableDatabase().rawQuery("SELECT payload FROM points ORDER BY rowid LIMIT 100", null);
        while (cursorRawQuery.moveToNext()) {
            try {
                jSONArray.put(new JSONObject(cursorRawQuery.getString(0)));
            } catch (Throwable th) {
                if (cursorRawQuery != null) {
                    try {
                        cursorRawQuery.close();
                    } catch (Throwable th2) {
                        th.addSuppressed(th2);
                    }
                }
                throw th;
            }
        }
        if (cursorRawQuery != null) {
            cursorRawQuery.close();
        }
        return jSONArray;
    }

    synchronized void accepted(JSONArray jSONArray) throws Exception {
        SQLiteDatabase writableDatabase = getWritableDatabase();
        writableDatabase.beginTransaction();
        for (int i = 0; i < jSONArray.length(); i++) {
            try {
                writableDatabase.delete("points", "id=?", new String[]{jSONArray.getString(i)});
            } catch (Throwable th) {
                writableDatabase.endTransaction();
                throw th;
            }
        }
        writableDatabase.setTransactionSuccessful();
        writableDatabase.endTransaction();
    }

    synchronized void synced() {
        this.prefs.edit().putLong("last-sync", System.currentTimeMillis()).apply();
    }

    synchronized JSONObject status() throws Exception {
        JSONObject jSONObjectConfig;
        boolean z;
        JSONObject jSONObjectPut;
        jSONObjectConfig = config();
        z = true;
        jSONObjectPut = new JSONObject().put("active", (jSONObjectConfig == null || jSONObjectConfig.has("stoppedAt")) ? false : true);
        if (jSONObjectConfig == null || !jSONObjectConfig.has("stoppedAt")) {
            z = false;
        }
        return jSONObjectPut.put("pendingClose", z).put("sessionId", jSONObjectConfig == null ? "" : jSONObjectConfig.optString("sessionId")).put("pending", count()).put("error", error()).put("expires", jSONObjectConfig == null ? 0L : jSONObjectConfig.optLong("expires")).put("lastSync", this.prefs.getLong("last-sync", 0L)).put("capturing", TrackingService.capturing);
    }
}
