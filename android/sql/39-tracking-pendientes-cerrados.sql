-- Los puntos capturados después del cierre se conservan, separados del recorrido oficial.
-- La extracción diaria usa to_jsonb(r) y respalda también este campo en Drive.
ALTER TABLE doctor_v2.tracking_rutas_diarias ADD COLUMN IF NOT EXISTS puntos_fuera_jornada jsonb NOT NULL DEFAULT '[]';
CREATE OR REPLACE FUNCTION public.registrar_batch_gps(p_token text,p_sesion bigint,p_dispositivo text,p_solicitud uuid,puntos_ruta jsonb,p_desde timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $f$
DECLARE a record;s doctor_v2.tracking_sesiones%ROWTYPE;validos jsonb;tardios jsonb;grupo record;r jsonb;mezcla jsonb;
BEGIN
 SELECT * INTO a FROM doctor_v2.actor_web_p4(p_token);
 IF a.rol NOT IN('visitador','supervisor') THEN RAISE EXCEPTION 'Sesión sin tracking propio';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('doctor_v2.campo:'||a.personal_id,0));
 SELECT * INTO s FROM doctor_v2.tracking_sesiones WHERE id=p_sesion AND personal_id=a.personal_id AND dispositivo_id=p_dispositivo FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Tracking o dispositivo ajeno';END IF;
 IF jsonb_typeof(puntos_ruta) IS DISTINCT FROM 'array' OR jsonb_array_length(puntos_ruta)>100 OR octet_length(puntos_ruta::text)>100000 THEN RAISE EXCEPTION 'Lote inválido';END IF;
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
END $f$;
NOTIFY pgrst,'reload schema';
