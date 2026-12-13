CREATE OR REPLACE FUNCTION public.doctor_apk_estado(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;j doctor_v2.jornadas%ROWTYPE;t doctor_v2.tracking_sesiones%ROWTYPE;h integer;hoy date:=(now() AT TIME ZONE 'America/El_Salvador')::date;
BEGIN SELECT * INTO a FROM doctor_v2.actor_web_p4(p_token);
 SELECT * INTO j FROM doctor_v2.jornadas WHERE personal_id=a.personal_id AND fecha=hoy;
 SELECT * INTO t FROM doctor_v2.tracking_sesiones WHERE personal_id=a.personal_id AND fin IS NULL ORDER BY inicio DESC LIMIT 1;
 h:=doctor_v2.horas_requeridas_v30(a.personal_id,hoy);
 RETURN jsonb_build_object('rol',a.rol,'personal_id',a.personal_id,'jornada',to_jsonb(j),'tracking',to_jsonb(t),'horas_requeridas',h,'puede_finalizar_tiempo',j.inicio IS NOT NULL AND j.fin IS NULL AND(now()-j.inicio>=make_interval(hours=>h) OR j.salida_anticipada_aprobada),'requiere_sitio_fin',a.rol<>'radiologo','server_time',now());
END $function$

