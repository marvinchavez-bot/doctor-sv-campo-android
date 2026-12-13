CREATE OR REPLACE FUNCTION public.doctor_apk_campo(p_token text, p_accion text, p_solicitud uuid, p_datos jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;g jsonb:=p_datos->'gps';r jsonb;j doctor_v2.jornadas%ROWTYPE;t doctor_v2.tracking_sesiones%ROWTYPE;
BEGIN
 SELECT * INTO a FROM doctor_v2.actor_web_p4(p_token);
 IF a.rol NOT IN('visitador','supervisor','radiologo') THEN RAISE EXCEPTION 'Operación exclusiva de campo';END IF;
 IF p_accion='stopTrack' AND nullif(p_datos->>'sesion_id','') IS NOT NULL THEN
 SELECT * INTO t FROM doctor_v2.tracking_sesiones WHERE id=(p_datos->>'sesion_id')::bigint AND personal_id=a.personal_id;
 IF FOUND AND t.fin IS NOT NULL THEN RETURN jsonb_build_object('sesion_id',t.id,'fin',t.fin,'ya_finalizado',true,'_server_time',clock_timestamp());END IF;END IF;
 IF NOT EXISTS(SELECT FROM doctor_v2.recibos_campo WHERE personal_id=a.personal_id AND solicitud=p_solicitud)
 AND p_accion IN('mark','startTrack','stopTrack') AND NOT coalesce(
 (g->>'accuracy')::double precision>0 AND (g->>'accuracy')::double precision<=60
 AND coalesce((g->>'mock')::boolean,false)=false
 AND (g->>'at')::timestamptz>clock_timestamp()-interval '15 seconds'
 AND (g->>'at')::timestamptz<=clock_timestamp()+interval '3 seconds',false) THEN
 RAISE EXCEPTION 'Se requiere GPS real de menos de 15 segundos y precisión de hasta 60 metros';END IF;
 r:=doctor_v2.campo(encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex'),p_accion,p_solicitud,p_datos);
 IF p_accion='mark' AND p_datos->>'paso'='fin' THEN
 SELECT * INTO j FROM doctor_v2.jornadas WHERE personal_id=a.personal_id AND fecha=(now() AT TIME ZONE 'America/El_Salvador')::date;
 IF j.fin IS NOT NULL THEN PERFORM set_config('doctor_v2.cierre_gps',g::text,true);UPDATE doctor_v2.tracking_sesiones SET fin=j.fin WHERE personal_id=a.personal_id AND fin IS NULL;END IF;
 END IF;
 IF p_accion='startTrack' AND NOT EXISTS(SELECT FROM doctor_v2.tracking_sesiones WHERE id=(r->>'sesion_id')::bigint AND personal_id=a.personal_id AND fin IS NULL) THEN RAISE EXCEPTION 'No se confirmó un tracking activo; vuelve a iniciar';END IF;
 IF p_accion='startTrack' THEN UPDATE doctor_v2.sesiones SET expira_en=greatest(expira_en,(SELECT inicio+interval '16 hours' FROM doctor_v2.tracking_sesiones WHERE id=(r->>'sesion_id')::bigint AND personal_id=a.personal_id)) WHERE clave=encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex');END IF;
 RETURN r||jsonb_build_object('_server_time',clock_timestamp());
END $function$
;
