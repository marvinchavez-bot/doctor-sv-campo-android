package sv.doctor.campo;

/** GPS fixes are kept locally until the server acknowledges them. */
final class GpsPolicy {
 static final long CAPTURE_INTERVAL_MS=5_000L, HEARTBEAT_INTERVAL_MS=600_000L, MAX_FIX_AGE_MS=15_000L;
 static final float MAX_ACCURACY_METERS=60f;
 static boolean acceptable(boolean gps,boolean settings,boolean mock,boolean hasAccuracy,float accuracy,long ageMs){return gps&&settings&&!mock&&hasAccuracy&&Float.isFinite(accuracy)&&accuracy>0f&&accuracy<=MAX_ACCURACY_METERS&&ageMs>=0&&ageMs<MAX_FIX_AGE_MS;}
 static boolean newer(long fixNanos,long previousNanos){return fixNanos>previousNanos;}
 static boolean plausible(float distance,long elapsedMs,float previousAccuracy,float accuracy){return Float.isFinite(distance)&&elapsedMs>0&&distance<=55f*elapsedMs/1000f+Math.min(100f,Math.max(0f,previousAccuracy)+Math.max(0f,accuracy));}
 private GpsPolicy(){}
}
