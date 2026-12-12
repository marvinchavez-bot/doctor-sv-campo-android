CREATE OR REPLACE FUNCTION public.doctor_apk_ubicaciones(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;r jsonb;dia date:=(now() AT TIME ZONE 'America/El_Salvador')::date;
desde timestamptz:=dia::timestamp AT TIME ZONE 'America/El_Salvador';
hasta timestamptz:=(dia+1)::timestamp AT TIME ZONE 'America/El_Salvador';
BEGIN
 SELECT * INTO a FROM doctor_v2.actor_web_p4(p_token);
 IF a.rol NOT IN('admin','monitoreo','gerencia') THEN RAISE EXCEPTION 'Sin acceso al mapa del personal';END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]') INTO r FROM(
 SELECT u.*,concat_ws(' ',p.nombres,p.apellidos) nombre,p.rol
 FROM doctor_v2.tracking_ubicacion_actual u
 JOIN doctor_v2.personal p ON p.id=u.usuario_id
 JOIN doctor_v2.tracking_sesiones s ON s.id=u.sesion_id AND s.personal_id=u.usuario_id
 WHERE p.activo AND p.eliminado_en IS NULL AND s.fin IS NULL
 AND s.inicio>=desde AND s.inicio<hasta AND u.fecha>=desde AND u.fecha<hasta
 AND NOT EXISTS(SELECT FROM doctor_v2.jornadas j WHERE j.personal_id=p.id AND j.fecha=dia AND j.fin IS NOT NULL)
 AND(a.rol IN('admin','monitoreo','gerencia'))
 ORDER BY u.fecha DESC LIMIT 100)x;
 RETURN jsonb_build_object('rows',r,'refresh_seconds',90,'server_time',now(),'fecha',dia,'zona_horaria','America/El_Salvador','solo_activos',true);
END $function$
;
