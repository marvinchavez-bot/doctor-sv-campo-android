CREATE OR REPLACE FUNCTION public.doctor_apk_campo(p_token text, p_accion text, p_solicitud uuid, p_datos jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;g jsonb:=p_datos->'gps';r jsonb;j doctor_v2.jornadas%ROWTYPE;
BEGIN
 SELECT * INTO a FROM doctor_v2.actor_web_p4(p_token);
 IF a.rol NOT IN('visitador','supervisor') THEN RAISE EXCEPTION 'Operación exclusiva de campo';END IF;
 IF NOT EXISTS(SELECT FROM doctor_v2.recibos_campo WHERE personal_id=a.personal_id AND solicitud=p_solicitud)
 AND p_accion IN('mark','startTrack','stopTrack') AND NOT coalesce(
 (g->>'accuracy')::double precision>0 AND (g->>'accuracy')::double precision<=60
 AND coalesce((g->>'mock')::boolean,false)=false
 AND (g->>'at')::timestamptz>clock_timestamp()-interval '15 seconds'
 AND (g->>'at')::timestamptz<=clock_timestamp()+interval '3 seconds',false) THEN
 RAISE EXCEPTION 'Se requiere GPS real de menos de 15 segundos y precisión de hasta 60 metros';END IF;
 r:=public.doctor_directo_operar('campo',p_token,jsonb_build_object('p_accion',p_accion,'p_solicitud',p_solicitud,'p_datos',p_datos));
 IF p_accion='mark' AND p_datos->>'paso'='fin' THEN
 SELECT * INTO j FROM doctor_v2.jornadas WHERE personal_id=a.personal_id AND fecha=(now() AT TIME ZONE 'America/El_Salvador')::date;
 IF j.fin IS NOT NULL THEN PERFORM set_config('doctor_v2.cierre_gps',g::text,true);UPDATE doctor_v2.tracking_sesiones SET fin=j.fin WHERE personal_id=a.personal_id AND fin IS NULL;END IF;
 END IF;
 IF p_accion='startTrack' THEN UPDATE doctor_v2.sesiones SET expira_en=greatest(expira_en,(SELECT inicio+interval '16 hours' FROM doctor_v2.tracking_sesiones WHERE id=(r->>'sesion_id')::bigint AND personal_id=a.personal_id)) WHERE clave=encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex');END IF;
 RETURN r||jsonb_build_object('_server_time',clock_timestamp());
END $function$
;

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
 IF EXISTS(SELECT FROM doctor_v2.sesiones_apk WHERE sesion_clave=encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex')) THEN RAISE EXCEPTION 'El mapa del personal se consulta desde la web';END IF;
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

CREATE OR REPLACE FUNCTION public.doctor_apk_vincular(p_token text, p_dispositivo text, p_info jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;hash text:=encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex');expires timestamptz;
BEGIN
 IF p_token IS NULL OR p_token!~'^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Sesión inválida';END IF;
 SELECT * INTO a FROM doctor_v2.contexto_sesion(hash,'boot');IF NOT FOUND THEN RAISE EXCEPTION 'Sesión vencida';END IF;
 PERFORM doctor_v2.vincular_apk(hash,p_dispositivo);
 UPDATE doctor_v2.sesiones SET expira_en=greatest(expira_en,coalesce((SELECT creada_en FROM doctor_v2.sesiones_apk WHERE sesion_clave=hash),now())+interval '16 hours') WHERE clave=hash RETURNING expira_en INTO expires;
 RETURN jsonb_build_object('ok',true,'version','1.0.0.29','expires',expires,'heartbeat_seconds',180,'capture_seconds',30,'capture_distance_m',20);
END $function$
;

CREATE OR REPLACE FUNCTION public.doctor_directo_ruta_dia(p_token text, p_usuario text, p_fecha date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;d jsonb;conjunto jsonb;cantidad int;
BEGIN
 IF p_token IS NULL OR p_token!~'^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Sesión inválida';END IF;
 SELECT * INTO a FROM doctor_v2.contexto_sesion(encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex'),'interfaz');
 IF NOT FOUND OR a.cambio_obligatorio THEN RAISE EXCEPTION 'Sesión vencida';END IF;
 IF NOT(a.rol IN('admin','monitoreo','gerencia') OR a.personal_id=p_usuario) THEN RAISE EXCEPTION 'Persona fuera de tu alcance';END IF;
 IF p_fecha IS NULL OR p_fecha>(now() AT TIME ZONE 'America/El_Salvador')::date THEN RAISE EXCEPTION 'Fecha inválida';END IF;
 WITH puntos AS(
  SELECT v p FROM doctor_v2.tracking_rutas_diarias r CROSS JOIN LATERAL jsonb_array_elements(r.puntos) v WHERE r.usuario_id=p_usuario AND r.fecha=p_fecha
  UNION
  SELECT jsonb_build_object('t',round(extract(epoch FROM pt.capturado_en)::numeric,3),'la',round(pt.latitud::numeric,5),'lo',round(pt.longitud::numeric,5))
  FROM doctor_v2.tracking_sesiones s JOIN doctor_v2.tracking_puntos pt ON pt.sesion_id=s.id
  WHERE s.personal_id=p_usuario AND pt.capturado_en>=p_fecha::timestamp AT TIME ZONE 'America/El_Salvador' AND pt.capturado_en<(p_fecha+1)::timestamp AT TIME ZONE 'America/El_Salvador'
 ) SELECT coalesce(jsonb_agg(p ORDER BY (p->>'t')::numeric,(p->>'la')::numeric,(p->>'lo')::numeric),'[]') INTO conjunto FROM puntos;
 cantidad:=jsonb_array_length(conjunto);
 d:=jsonb_build_object('usuario_id',p_usuario,'fecha',p_fecha,'puntos',conjunto,'numero_puntos',cantidad);
 RETURN jsonb_build_object('sesiones',coalesce((SELECT jsonb_agg(jsonb_build_object('id',s.id,'inicio',s.inicio,'fin',s.fin,'ubicacion_inicio',s.ubicacion_inicio,'ubicacion_fin',s.ubicacion_fin) ORDER BY s.inicio) FROM doctor_v2.tracking_sesiones s WHERE s.personal_id=p_usuario AND s.inicio<(p_fecha+1)::timestamp AT TIME ZONE 'America/El_Salvador' AND coalesce(s.fin,now())>=p_fecha::timestamp AT TIME ZONE 'America/El_Salvador'),'[]'::jsonb),'ruta',d,'unidad_t','unix_segundos','decimales_coordenadas',5,'actual',(SELECT to_jsonb(u) FROM doctor_v2.tracking_ubicacion_actual u WHERE u.usuario_id=p_usuario),'archivo_drive',coalesce((SELECT jsonb_agg(jsonb_build_object('id',b.id,'huella',b.huella,'desde',b.desde,'hasta',b.hasta)) FROM doctor_v2.archivo_drive_lotes b WHERE b.tipo='tracking' AND b.estado='VERIFICADO' AND b.sesiones && ARRAY(SELECT s.id FROM doctor_v2.tracking_sesiones s WHERE s.personal_id=p_usuario) AND (b.desde IS NULL OR b.desde<(p_fecha+1)::timestamp AT TIME ZONE 'America/El_Salvador') AND (b.hasta IS NULL OR b.hasta>=p_fecha::timestamp AT TIME ZONE 'America/El_Salvador')),'[]'::jsonb));
END $function$
;

