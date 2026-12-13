package sv.doctor.campo;
import org.junit.Test;import static org.junit.Assert.*;
public class GpsPolicyTest {
 @Test public void sixtyMetersAcceptedButSixtyOneRejected(){assertTrue(GpsPolicy.acceptable(true,true,false,true,60f,14999));assertFalse(GpsPolicy.acceptable(true,true,false,true,61f,1));}
 @Test public void fifteenSecondsIsAlreadyStale(){assertFalse(GpsPolicy.acceptable(true,true,false,true,10,15000));assertFalse(GpsPolicy.acceptable(true,true,false,true,10,-1));}
 @Test public void mockAndDisabledProvidersCannotMark(){assertFalse(GpsPolicy.acceptable(false,true,false,true,10,0));assertFalse(GpsPolicy.acceptable(true,false,false,true,10,0));assertFalse(GpsPolicy.acceptable(true,true,true,true,10,0));}
 @Test public void missingOrNonFiniteAccuracyIsRejected(){assertFalse(GpsPolicy.acceptable(true,true,false,false,10,0));assertFalse(GpsPolicy.acceptable(true,true,false,true,Float.NaN,0));assertFalse(GpsPolicy.acceptable(true,true,false,true,0,0));}
 @Test public void movedFixAfterTwoMinutesOrFortyMetersIsRetained(){assertTrue(GpsPolicy.captureDue(1,0,0));assertFalse(GpsPolicy.captureDue(30999,1000,25));assertFalse(GpsPolicy.captureDue(121000,1000,14.9f));assertTrue(GpsPolicy.captureDue(121000,1000,15));assertTrue(GpsPolicy.captureDue(31000,1000,40));}
 @Test public void stationaryAndFastCallbacksDoNotFloodQueue(){int points=0;long last=0;for(long t=1000;t<=8*3600000L;t+=1000)if(GpsPolicy.captureDue(t,last,25)){points++;last=t;}assertEquals(240,points);assertFalse(GpsPolicy.captureDue(3600000,1,0));assertEquals(180000L,GpsPolicy.HEARTBEAT_INTERVAL_MS);}
}
