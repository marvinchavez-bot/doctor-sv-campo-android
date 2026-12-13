package sv.doctor.campo;
import org.junit.Test;import static org.junit.Assert.*;
public class FieldPolicyTest {
 @Test public void radiologistNeverCapturesContinuously(){assertFalse(FieldPolicy.capture("radiologo",true,false));assertFalse(FieldPolicy.continuous("radiologo"));assertFalse(FieldPolicy.continuous("admin"));}
 @Test public void shiftMustBeStartedAndOpen(){assertFalse(FieldPolicy.capture("visitador",false,false));assertFalse(FieldPolicy.capture("supervisor",true,true));assertTrue(FieldPolicy.capture("visitador",true,false));assertTrue(FieldPolicy.capture("supervisor",true,false));}
 @Test public void weekendFourHoursAndApprovalUseSameFinishGate(){assertTrue(FieldPolicy.finishTime(4*3600000L,false,4));assertFalse(FieldPolicy.finishTime(4*3600000L-1,false,4));assertFalse(FieldPolicy.finishTime(7*3600000L,false,8));assertTrue(FieldPolicy.finishTime(8*3600000L,false,8));assertTrue(FieldPolicy.finishTime(1,true,8));}
 @Test public void retriesIncreaseAndCapAtThirtyMinutes(){assertEquals(30000,FieldPolicy.retryDelay(1));assertEquals(60000,FieldPolicy.retryDelay(2));assertEquals(120000,FieldPolicy.retryDelay(3));assertEquals(1800000,FieldPolicy.retryDelay(99));}
}
