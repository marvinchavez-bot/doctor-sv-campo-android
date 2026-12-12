package sv.doctor.campo;
import android.content.Context;import androidx.annotation.NonNull;import androidx.work.*;import java.util.concurrent.TimeUnit;
/** Upload-only recovery after a closed shift. This worker never requests a GPS fix. */
public final class PendingPointsWorker extends Worker {
 public PendingPointsWorker(@NonNull Context c,@NonNull WorkerParameters p){super(c,p);}
 static void enqueue(Context c){OneTimeWorkRequest request=new OneTimeWorkRequest.Builder(PendingPointsWorker.class).setConstraints(new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()).setBackoffCriteria(BackoffPolicy.EXPONENTIAL,30,TimeUnit.SECONDS).addTag("DoctorSVPendingUpload").build();WorkManager.getInstance(c).enqueueUniqueWork("DoctorSVPendingUpload",ExistingWorkPolicy.KEEP,request);}
 @NonNull public Result doWork(){try{TrackStore store=new TrackStore(getApplicationContext());org.json.JSONObject c=store.config();if(c==null||!c.has("stoppedAt"))return Result.success();return NativeSender.drain(getApplicationContext())?Result.success():Result.retry();}catch(Exception e){new TrackStore(getApplicationContext()).error("Puntos conservados; reintentando cuando vuelva la conexión");return Result.retry();}}
}
