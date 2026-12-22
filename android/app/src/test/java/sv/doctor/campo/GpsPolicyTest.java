package sv.doctor.campo;
import org.junit.Test;import static org.junit.Assert.*;
public class GpsPolicyTest {
 @Test public void preciseFreshNonMockFixOnly(){assertTrue(GpsPolicy.acceptable(true,true,false,true,60,14999));assertFalse(GpsPolicy.acceptable(true,true,false,true,61,0));assertFalse(GpsPolicy.acceptable(true,true,false,true,10,15000));assertFalse(GpsPolicy.acceptable(true,true,true,true,10,0));assertFalse(GpsPolicy.acceptable(false,true,false,true,10,0));assertFalse(GpsPolicy.acceptable(true,true,false,false,10,0));assertFalse(GpsPolicy.acceptable(true,true,false,true,Float.NaN,0));}
 @Test public void everyNewValidFixCanBeStored(){assertTrue(GpsPolicy.newer(5001,1));assertFalse(GpsPolicy.newer(1,1));assertFalse(GpsPolicy.newer(0,1));}
 @Test public void impossibleJumpsRejected(){assertFalse(GpsPolicy.plausible(1000,5000,10,10));assertTrue(GpsPolicy.plausible(100,5000,10,10));assertFalse(GpsPolicy.plausible(Float.NaN,5000,10,10));}
 @Test public void normalTenMinuteBatchFitsServerLimit(){assertEquals(5000L,GpsPolicy.CAPTURE_INTERVAL_MS);assertEquals(600000L,GpsPolicy.HEARTBEAT_INTERVAL_MS);assertEquals(120,GpsPolicy.HEARTBEAT_INTERVAL_MS/GpsPolicy.CAPTURE_INTERVAL_MS);assertTrue(GpsPolicy.HEARTBEAT_INTERVAL_MS/GpsPolicy.CAPTURE_INTERVAL_MS<=200);}
}
