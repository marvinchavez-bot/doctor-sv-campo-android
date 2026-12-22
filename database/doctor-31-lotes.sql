-- Lotes GPS de hasta 200 puntos; se mantienen los límites de tamaño en bytes.
BEGIN;
CREATE OR REPLACE FUNCTION public.doctor_v2_heartbeat(p_token text, p_sesion bigint, p_dispositivo text, p_solicitud uuid, puntos_ruta jsonb DEFAULT '[]'::jsonb, p_desde timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;s doctor_v2.tracking_sesiones%ROWTYPE;h text;prev text;dia record;mezcla jsonb;n integer;ultimo record;
 permisos jsonb;alertas jsonb;repetido boolean:=false;ubicado boolean:=true;v_desde timestamptz;ahora timestamptz:=clock_timestamp();
BEGIN
 IF p_token IS NULL OR p_token!~'^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Sesión inválida';END IF;
 SELECT * INTO a FROM doctor_v2.contexto_sesion(encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex'),'boot');
 IF NOT FOUND OR a.cambio_obligatorio OR a.rol NOT IN('visitador','supervisor') THEN RAISE EXCEPTION 'Inicia sesión y completa tu acceso';END IF;
 IF p_solicitud IS NULL OR jsonb_typeof(puntos_ruta) IS DISTINCT FROM 'array' OR jsonb_array_length(puntos_ruta)>200 OR octet_length(puntos_ruta::text)>100000 THEN RAISE EXCEPTION 'Lote inválido: máximo 100 puntos';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('doctor_v2.campo:'||a.personal_id,0));
 SELECT * INTO s FROM doctor_v2.tracking_sesiones WHERE id=p_sesion AND personal_id=a.personal_id AND dispositivo_id=p_dispositivo FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Tracking o dispositivo ajeno';END IF;
 IF EXISTS(SELECT FROM jsonb_array_elements(puntos_ruta) x WHERE coalesce(x->>'mock','false')<>'false' OR coalesce(x->>'simulada','false')<>'false') THEN RAISE EXCEPTION 'No se permiten ubicaciones simuladas';END IF;
 IF EXISTS(SELECT FROM jsonb_to_recordset(puntos_ruta) AS x(id text,at timestamptz,lat double precision,lng double precision,accuracy double precision)
 WHERE NOT coalesce(length(x.id) BETWEEN 1 AND 120 AND x.lat BETWEEN -90 AND 90 AND x.lng BETWEEN -180 AND 180 AND x.accuracy BETWEEN 0 AND 250
 AND x.at BETWEEN s.inicio-interval '30 seconds' AND least(coalesce(s.fin,ahora+interval '1 minute'),ahora+interval '1 minute'),false)) THEN RAISE EXCEPTION 'El lote contiene puntos GPS inválidos o fuera del turno';END IF;
 h:=encode(extensions.digest(convert_to(puntos_ruta::text,'UTF8'),'sha256'),'hex');
 SELECT huella INTO prev FROM doctor_v2.heartbeat_recibos_p3 WHERE sesion_id=s.id AND solicitud=p_solicitud;
 IF FOUND THEN
 IF prev<>h THEN RAISE EXCEPTION 'Solicitud reutilizada con otros puntos';END IF;repetido:=true;
 ELSE
 FOR dia IN SELECT DISTINCT (x.at AT TIME ZONE 'America/El_Salvador')::date fecha FROM jsonb_to_recordset(puntos_ruta) AS x(at timestamptz) LOOP
 PERFORM pg_advisory_xact_lock(hashtextextended('compactar-p1:'||a.personal_id||':'||dia.fecha,0));
 WITH conjunto AS(
 SELECT p FROM doctor_v2.tracking_rutas_diarias r CROSS JOIN LATERAL jsonb_array_elements(r.puntos) p WHERE r.usuario_id=a.personal_id AND r.fecha=dia.fecha
 UNION SELECT jsonb_build_object('t',round(extract(epoch FROM x.at)::numeric,3),'la',round(x.lat::numeric,5),'lo',round(x.lng::numeric,5))
 FROM jsonb_to_recordset(puntos_ruta) AS x(at timestamptz,lat double precision,lng double precision) WHERE(x.at AT TIME ZONE 'America/El_Salvador')::date=dia.fecha)
 SELECT coalesce(jsonb_agg(p ORDER BY(p->>'t')::numeric,(p->>'la')::numeric,(p->>'lo')::numeric),'[]') INTO mezcla FROM conjunto;
 n:=jsonb_array_length(mezcla);
 IF n>20000 THEN RAISE EXCEPTION 'Ruta diaria supera 20000 puntos; conserva el lote local y solicita revisión';END IF;
 INSERT INTO doctor_v2.tracking_rutas_diarias(usuario_id,fecha,puntos,numero_puntos,desde,hasta,huella)
 VALUES(a.personal_id,dia.fecha,mezcla,n,to_timestamp((mezcla->0->>'t')::double precision),to_timestamp((mezcla->(n-1)->>'t')::double precision),encode(extensions.digest(convert_to(mezcla::text,'UTF8'),'sha256'),'hex'))
 ON CONFLICT(usuario_id,fecha) DO UPDATE SET puntos=excluded.puntos,numero_puntos=excluded.numero_puntos,desde=excluded.desde,hasta=excluded.hasta,huella=excluded.huella,actualizado_en=ahora
 WHERE tracking_rutas_diarias.puntos IS DISTINCT FROM excluded.puntos;
 END LOOP;
 SELECT * INTO ultimo FROM jsonb_to_recordset(puntos_ruta) AS x(id text,at timestamptz,lat double precision,lng double precision,accuracy double precision) ORDER BY at DESC,id DESC LIMIT 1;
 IF ultimo.id IS NOT NULL THEN
 PERFORM pg_advisory_xact_lock(hashtextextended('ubicacion-capacidad-p3',0));
 IF NOT EXISTS(SELECT FROM doctor_v2.tracking_ubicacion_actual WHERE usuario_id=a.personal_id) AND(SELECT count(*) FROM doctor_v2.tracking_ubicacion_actual)>=100 THEN
 DELETE FROM doctor_v2.tracking_ubicacion_actual u WHERE NOT EXISTS(SELECT FROM doctor_v2.tracking_sesiones t WHERE t.personal_id=u.usuario_id AND t.fin IS NULL);
 END IF;
 IF EXISTS(SELECT FROM doctor_v2.tracking_ubicacion_actual WHERE usuario_id=a.personal_id) OR(SELECT count(*) FROM doctor_v2.tracking_ubicacion_actual)<100 THEN
 INSERT INTO doctor_v2.tracking_ubicacion_actual(usuario_id,fecha,sesion_id,punto_id,latitud,longitud,precision_m)
 VALUES(a.personal_id,ultimo.at,s.id,ultimo.id,ultimo.lat,ultimo.lng,ultimo.accuracy)
 ON CONFLICT(usuario_id) DO UPDATE SET fecha=excluded.fecha,sesion_id=excluded.sesion_id,punto_id=excluded.punto_id,latitud=excluded.latitud,longitud=excluded.longitud,precision_m=excluded.precision_m
 WHERE (tracking_ubicacion_actual.fecha,tracking_ubicacion_actual.punto_id)<(excluded.fecha,excluded.punto_id);
 ELSE ubicado:=false;END IF;
 END IF;
 INSERT INTO doctor_v2.heartbeat_recibos_p3(sesion_id,solicitud,huella) VALUES(s.id,p_solicitud,h);
 END IF;
 INSERT INTO doctor_v2.heartbeat_estado_p3(usuario_id,ultimo_en,ultimo_batch) VALUES(a.personal_id,ahora,p_solicitud)
 ON CONFLICT(usuario_id) DO UPDATE SET ultimo_en=excluded.ultimo_en,ultimo_batch=excluded.ultimo_batch;
 v_desde:=greatest(coalesce(p_desde,ahora-interval '7 days'),ahora-interval '7 days');
 SELECT coalesce(jsonb_agg(jsonb_build_object('folio',p.folio,'estado',p.estado,'tipo',p.tipo,'resuelto_en',p.resuelto_en,'motivo',p.motivo_resolucion) ORDER BY p.resuelto_en,p.folio),'[]') INTO permisos
 FROM doctor_v2.permisos p WHERE p.personal_id=a.personal_id AND p.resuelto_en>=v_desde;
 alertas:=public.doctor_v2_notificaciones_gestion(encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex'),'listar',NULL,NULL);
 RETURN jsonb_build_object('ok',true,'repetido',repetido,'accepted',(SELECT coalesce(jsonb_agg(x->>'id'),'[]') FROM jsonb_array_elements(puntos_ruta)x),
 'jornada',(SELECT jsonb_build_object('inicio',j.inicio,'fin',j.fin,'salida_anticipada_aprobada',j.salida_anticipada_aprobada) FROM doctor_v2.jornadas j WHERE j.personal_id=a.personal_id AND j.fecha BETWEEN(s.inicio AT TIME ZONE 'America/El_Salvador')::date AND(ahora AT TIME ZONE 'America/El_Salvador')::date ORDER BY j.fecha DESC LIMIT 1),'server_time',ahora,'heartbeat_seconds',180,'ubicacion_actualizada',ubicado,'permisos',permisos,'alertas',alertas,'closed',s.fin IS NOT NULL);
END $function$;
CREATE OR REPLACE FUNCTION public.registrar_batch_gps(p_token text, p_sesion bigint, p_dispositivo text, p_solicitud uuid, puntos_ruta jsonb, p_desde timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;s doctor_v2.tracking_sesiones%ROWTYPE;validos jsonb;tardios jsonb;grupo record;r jsonb;mezcla jsonb;
BEGIN
 SELECT * INTO a FROM doctor_v2.actor_web_p4(p_token);
 IF a.rol NOT IN('visitador','supervisor') THEN RAISE EXCEPTION 'Sesión sin tracking propio';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('doctor_v2.campo:'||a.personal_id,0));
 SELECT * INTO s FROM doctor_v2.tracking_sesiones WHERE id=p_sesion AND personal_id=a.personal_id AND dispositivo_id=p_dispositivo FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Tracking o dispositivo ajeno';END IF;
 IF jsonb_typeof(puntos_ruta) IS DISTINCT FROM 'array' OR jsonb_array_length(puntos_ruta)>200 OR octet_length(puntos_ruta::text)>100000 THEN RAISE EXCEPTION 'Lote inválido';END IF;
 IF s.fin IS NULL OR jsonb_array_length(puntos_ruta)=0 THEN RETURN public.doctor_v2_heartbeat(p_token,p_sesion,p_dispositivo,p_solicitud,puntos_ruta,p_desde);END IF;
 IF EXISTS(SELECT FROM jsonb_to_recordset(puntos_ruta) AS p(id text,at timestamptz,lat double precision,lng double precision,accuracy double precision,mock boolean)
 WHERE NOT coalesce(length(p.id) BETWEEN 1 AND 120 AND p.at BETWEEN s.inicio-interval '30 seconds' AND now()+interval '1 minute' AND p.lat BETWEEN -90 AND 90 AND p.lng BETWEEN -180 AND 180 AND p.accuracy>0 AND p.accuracy<=250 AND NOT coalesce(p.mock,false),false)) THEN RAISE EXCEPTION 'Puntos GPS inválidos';END IF;
 SELECT coalesce(jsonb_agg(x),'[]') INTO validos FROM jsonb_array_elements(puntos_ruta)x WHERE (x->>'at')::timestamptz<=s.fin;
 SELECT coalesce(jsonb_agg(x),'[]') INTO tardios FROM jsonb_array_elements(puntos_ruta)x WHERE (x->>'at')::timestamptz>s.fin;
 r:=public.doctor_v2_heartbeat(p_token,p_sesion,p_dispositivo,p_solicitud,validos,p_desde);
 FOR grupo IN SELECT ((x->>'at')::timestamptz AT TIME ZONE 'America/El_Salvador')::date dia,jsonb_agg(x||jsonb_build_object('sesion_id',s.id,'motivo','CAPTURADO_DESPUES_DE_CIERRE','fin_jornada',s.fin)) puntos FROM jsonb_array_elements(tardios)x GROUP BY 1 LOOP
  INSERT INTO doctor_v2.tracking_rutas_diarias(usuario_id,fecha,puntos,numero_puntos,huella,desde,hasta)
  VALUES(a.personal_id,grupo.dia,'[]',0,encode(extensions.digest(convert_to('[]','UTF8'),'sha256'),'hex'),s.inicio,s.fin) ON CONFLICT(usuario_id,fecha) DO NOTHING;
  SELECT coalesce(jsonb_agg(v ORDER BY v->>'at',v->>'id'),'[]') INTO mezcla FROM(SELECT DISTINCT ON(x->>'id') x v FROM jsonb_array_elements((SELECT puntos_fuera_jornada FROM doctor_v2.tracking_rutas_diarias WHERE usuario_id=a.personal_id AND fecha=grupo.dia)||grupo.puntos)x ORDER BY x->>'id') dedup;
  UPDATE doctor_v2.tracking_rutas_diarias SET puntos_fuera_jornada=mezcla,actualizado_en=clock_timestamp() WHERE usuario_id=a.personal_id AND fecha=grupo.dia AND puntos_fuera_jornada IS DISTINCT FROM mezcla;
 END LOOP;
 RETURN r||jsonb_build_object('accepted',(SELECT coalesce(jsonb_agg(x->>'id'),'[]') FROM jsonb_array_elements(puntos_ruta)x),'closed',true,'fin',s.fin,'fuera_de_jornada_guardados',jsonb_array_length(tardios));
END $function$;
COMMIT;
