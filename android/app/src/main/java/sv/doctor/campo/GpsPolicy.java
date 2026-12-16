package sv.doctor.campo;

/** Shared policy for capture and all four marks. Uses monotonic fix age. */
final class GpsPolicy {
 static final long CAPTURE_INTERVAL_MS=15_000L, STATIONARY_INTERVAL_MS=60_000L, HEARTBEAT_INTERVAL_MS=180_000L, MAX_FIX_AGE_MS=15_000L;
 static final float MAX_ACCURACY_METERS=60f, MIN_MOVEMENT_METERS=8f;
 static boolean acceptable(boolean gps,boolean settings,boolean mock,boolean hasAccuracy,float accuracy,long ageMs){
  return gps&&settings&&!mock&&hasAccuracy&&Float.isFinite(accuracy)&&accuracy>0f&&accuracy<=MAX_ACCURACY_METERS&&ageMs>=0&&ageMs<MAX_FIX_AGE_MS;
 }
 static boolean captureDue(long now,long last,float distance){long elapsed=now-last;return last==0||elapsed>=CAPTURE_INTERVAL_MS&&(distance>=MIN_MOVEMENT_METERS||elapsed>=STATIONARY_INTERVAL_MS);}
 private GpsPolicy(){}
}
