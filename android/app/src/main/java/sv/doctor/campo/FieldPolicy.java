package sv.doctor.campo;

/** Pure rules shared by UI admission, service recovery and tests. SQL remains authoritative. */
final class FieldPolicy {
 static boolean continuous(String role){return "visitador".equals(role)||"supervisor".equals(role);}
 static boolean capture(String role,boolean started,boolean finished){return continuous(role)&&started&&!finished;}
 static long retryDelay(int failures){return Math.min(30*60_000L,30_000L*(1L<<Math.min(6,Math.max(0,failures-1))));}
 static boolean finishTime(long elapsed,boolean approved,int hours){return approved||elapsed>=(hours==4?4:8)*3_600_000L;}
 private FieldPolicy(){}
}
