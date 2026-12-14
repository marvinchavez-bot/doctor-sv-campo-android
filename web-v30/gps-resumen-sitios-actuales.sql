CREATE OR REPLACE FUNCTION public.obtener_resumen_jornada(p_token text, p_usuario text DEFAULT NULL::text, p_fecha date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;u text;v_fecha date:=coalesce(p_fecha,(now() AT TIME ZONE 'America/El_Salvador')::date);r jsonb;
BEGIN
 SELECT * INTO a FROM doctor_private.actor_v30(p_token);u:=coalesce(p_usuario,a.usuario_id);
 IF NOT(a.rol IN('admin','monitoreo','gerencia') OR u=a.usuario_id OR a.rol='supervisor' AND EXISTS(SELECT FROM doctor_v2.personal WHERE id=u AND supervisor_id=a.usuario_id)) THEN RAISE EXCEPTION 'Personal fuera de alcance';END IF;
 SELECT jsonb_build_object('rol',a.rol,'usuario_id',u,'fecha',v_fecha,'server_time',now(),'refresh_seconds',90,
 'horas_requeridas',doctor_v2.horas_requeridas_v30(u,v_fecha),'tiene_ruta_asignada',EXISTS(SELECT FROM doctor_v2.rutas WHERE asignada_a=u AND fecha=v_fecha AND estado NOT IN('CANCELADA','ELIMINADA')),
 'jornada',(SELECT to_jsonb(j) FROM doctor_v2.jornadas j WHERE j.personal_id=u AND j.fecha=v_fecha),
 'tracking',(SELECT to_jsonb(t) FROM doctor_v2.tracking_sesiones t WHERE t.personal_id=u AND t.inicio>=v_fecha::timestamp AT TIME ZONE 'America/El_Salvador' AND t.inicio<(v_fecha+1)::timestamp AT TIME ZONE 'America/El_Salvador' ORDER BY t.inicio DESC LIMIT 1),
 'ubicacion',(SELECT to_jsonb(x) FROM doctor_v2.tracking_ubicacion_actual x WHERE x.usuario_id=u AND(x.fecha AT TIME ZONE 'America/El_Salvador')::date=v_fecha),
 'sitios',(SELECT coalesce(jsonb_agg(jsonb_build_object('ruta_sitio_id',s.id,'sitio_id',s.sucursal_id,'nombre',b.nombre,'servicio',b.tipo,'codigo_excel',b.codigo_excel,'latitud',b.latitud,'longitud',b.longitud,'activo',b.activo,'tipo_visita',s.tipo_visita,'visitado_en',s.visitado_en) ORDER BY s.orden),'[]') FROM doctor_v2.rutas r JOIN doctor_v2.ruta_sitios s ON s.ruta_id=r.id JOIN doctor_v2.sucursales b ON b.id=s.sucursal_id WHERE r.asignada_a=u AND r.fecha=v_fecha AND r.estado NOT IN('CANCELADA','ELIMINADA'))) INTO r;
 RETURN r;
END $function$

