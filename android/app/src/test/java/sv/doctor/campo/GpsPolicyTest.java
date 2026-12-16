package sv.doctor.campo;
import org.junit.Test;import static org.junit.Assert.*;
public class GpsPolicyTest {
 @Test public void sixtyMetersAcceptedButSixtyOneRejected(){assertTrue(GpsPolicy.acceptable(true,true,false,true,60f,14999));assertFalse(GpsPolicy.acceptable(true,true,false,true,61f,1));}
 @Test public void fifteenSecondsIsAlreadyStale(){assertFalse(GpsPolicy.acceptable(true,true,false,true,10,15000));assertFalse(GpsPolicy.acceptable(true,true,false,true,10,-1));}
 @Test public void mockAndDisabledProvidersCannotMark(){assertFalse(GpsPolicy.acceptable(false,true,false,true,10,0));assertFalse(GpsPolicy.acceptable(true,false,false,true,10,0));assertFalse(GpsPolicy.acceptable(true,true,true,true,10,0));}
 @Test public void missingOrNonFiniteAccuracyIsRejected(){assertFalse(GpsPolicy.acceptable(true,true,false,false,10,0));assertFalse(GpsPolicy.acceptable(true,true,false,true,Float.NaN,0));assertFalse(GpsPolicy.acceptable(true,true,false,true,0,0));}
 @Test public void movementRequiresFifteenSecondsAndEightMeters(){assertTrue(GpsPolicy.captureDue(1,0,0));assertFalse(GpsPolicy.captureDue(15999,1000,100));assertFalse(GpsPolicy.captureDue(16000,1000,7.9f));assertTrue(GpsPolicy.captureDue(16000,1000,8));}
 @Test public void stationaryReferenceIsRetainedEveryMinute(){assertFalse(GpsPolicy.captureDue(60999,1000,0));assertTrue(GpsPolicy.captureDue(61000,1000,0));}
 @Test public void eightHourMovementAndStationaryBudgetsKeepThreeMinuteUploads(){int moving=0,stationary=0;long lastMoving=0,lastStationary=0;for(long t=1000;t<=8*3600000L;t+=1000){if(GpsPolicy.captureDue(t,lastMoving,25)){moving++;lastMoving=t;}if(GpsPolicy.captureDue(t,lastStationary,0)){stationary++;lastStationary=t;}}assertEquals(1920,moving);assertEquals(480,stationary);assertEquals(180000L,GpsPolicy.HEARTBEAT_INTERVAL_MS);assertEquals(12,GpsPolicy.HEARTBEAT_INTERVAL_MS/GpsPolicy.CAPTURE_INTERVAL_MS);}
}
