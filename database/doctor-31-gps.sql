BEGIN;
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
 IF NOT(a.rol IN('admin','monitoreo','gerencia') OR a.personal_id=p_usuario OR (a.rol='supervisor' AND EXISTS(SELECT FROM doctor_v2.personal p WHERE p.id=p_usuario AND p.supervisor_id=a.personal_id AND p.activo AND p.eliminado_en IS NULL))) THEN RAISE EXCEPTION 'Persona fuera de tu alcance';END IF;
 IF p_fecha IS NULL OR p_fecha>(now() AT TIME ZONE 'America/El_Salvador')::date THEN RAISE EXCEPTION 'Fecha inválida';END IF;
 WITH raw AS(
  SELECT v p,0 prioridad FROM doctor_v2.tracking_rutas_diarias r CROSS JOIN LATERAL jsonb_array_elements(r.puntos) v WHERE r.usuario_id=p_usuario AND r.fecha=p_fecha
  UNION ALL
  SELECT jsonb_build_object('t',round(extract(epoch FROM pt.capturado_en)::numeric,3),'la',round(pt.latitud::numeric,5),'lo',round(pt.longitud::numeric,5),'accuracy',pt.precision_m,'sesion_id',s.id,'source','GPS'),2
  FROM doctor_v2.tracking_sesiones s JOIN doctor_v2.tracking_puntos pt ON pt.sesion_id=s.id
  WHERE s.personal_id=p_usuario AND pt.capturado_en>=p_fecha::timestamp AT TIME ZONE 'America/El_Salvador' AND pt.capturado_en<(p_fecha+1)::timestamp AT TIME ZONE 'America/El_Salvador'
  UNION ALL
  SELECT jsonb_build_object('t',round(extract(epoch FROM v.at)::numeric,3),'la',round((v.gps->>'lat')::numeric,5),'lo',round((v.gps->>'lng')::numeric,5),'accuracy',CASE WHEN v.gps->>'accuracy' ~ '^[0-9]+([.][0-9]+)?$' THEN (v.gps->>'accuracy')::numeric ELSE 0 END,'sesion_id',s.id,'source','MARCACION'),1
  FROM doctor_v2.tracking_sesiones s CROSS JOIN LATERAL (VALUES(s.inicio,s.ubicacion_inicio),(s.fin,s.ubicacion_fin)) v(at,gps)
  WHERE s.personal_id=p_usuario AND v.at>=p_fecha::timestamp AT TIME ZONE 'America/El_Salvador' AND v.at<(p_fecha+1)::timestamp AT TIME ZONE 'America/El_Salvador' AND v.gps->>'lat' IS NOT NULL AND v.gps->>'lng' IS NOT NULL AND coalesce(v.gps->>'sin_nueva_captura_gps','false')<>'true' AND coalesce(v.gps->>'tipo','')<>'CIERRE_ADMINISTRATIVO'
 ), puntos AS(
  SELECT DISTINCT ON ((p->>'t')::numeric,(p->>'la')::numeric,(p->>'lo')::numeric) p FROM raw
  ORDER BY (p->>'t')::numeric,(p->>'la')::numeric,(p->>'lo')::numeric,prioridad DESC
 ) SELECT coalesce(jsonb_agg(p ORDER BY (p->>'t')::numeric,(p->>'la')::numeric,(p->>'lo')::numeric),'[]') INTO conjunto FROM puntos;
 cantidad:=jsonb_array_length(conjunto);
 d:=jsonb_build_object('usuario_id',p_usuario,'fecha',p_fecha,'puntos',conjunto,'numero_puntos',cantidad);
 RETURN jsonb_build_object('sesiones',coalesce((SELECT jsonb_agg(jsonb_build_object('id',s.id,'inicio',s.inicio,'fin',s.fin,'ubicacion_inicio',s.ubicacion_inicio,'ubicacion_fin',s.ubicacion_fin) ORDER BY s.inicio) FROM doctor_v2.tracking_sesiones s WHERE s.personal_id=p_usuario AND s.inicio<(p_fecha+1)::timestamp AT TIME ZONE 'America/El_Salvador' AND coalesce(s.fin,now())>=p_fecha::timestamp AT TIME ZONE 'America/El_Salvador'),'[]'::jsonb),'ruta',d,'unidad_t','unix_segundos','decimales_coordenadas',5,'actual',(SELECT to_jsonb(u) FROM doctor_v2.tracking_ubicacion_actual u WHERE u.usuario_id=p_usuario),'archivo_drive',coalesce((SELECT jsonb_agg(jsonb_build_object('id',b.id,'huella',b.huella,'desde',b.desde,'hasta',b.hasta)) FROM doctor_v2.archivo_drive_lotes b WHERE b.tipo='tracking' AND b.estado='VERIFICADO' AND b.sesiones && ARRAY(SELECT s.id FROM doctor_v2.tracking_sesiones s WHERE s.personal_id=p_usuario) AND (b.desde IS NULL OR b.desde<(p_fecha+1)::timestamp AT TIME ZONE 'America/El_Salvador') AND (b.hasta IS NULL OR b.hasta>=p_fecha::timestamp AT TIME ZONE 'America/El_Salvador')),'[]'::jsonb));
END $function$;
COMMIT;
