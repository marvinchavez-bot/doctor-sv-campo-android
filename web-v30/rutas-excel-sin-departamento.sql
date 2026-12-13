CREATE OR REPLACE FUNCTION public.cargar_rutas_masivo(p_rutas jsonb, p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;v jsonb;n integer:=0;insertadas integer:=0;actualizadas integer:=0;errores jsonb:='[]';
 persona doctor_v2.personal%ROWTYPE;sitio doctor_v2.sucursales%ROWTYPE;supervisor text;v_fecha date;tipo text;rid bigint;rsid bigint;orden integer;es_nueva boolean;codigo text;detalle text;
BEGIN
 SELECT * INTO a FROM doctor_private.actor_v30(p_token);
 IF a.rol NOT IN('admin','monitoreo','supervisor') OR jsonb_typeof(p_rutas) IS DISTINCT FROM 'array'
 OR jsonb_array_length(p_rutas)>500 OR octet_length(p_rutas::text)>1000000 THEN RAISE EXCEPTION 'Lote no autorizado: máximo 500 filas / 1 MB';END IF;
 FOR v IN SELECT value FROM jsonb_array_elements(p_rutas) LOOP
 n:=n+1;
 BEGIN
  codigo:=upper(btrim(coalesce(v->>'sitio_id',v->>'IDENTIFICADOR INTERNO SUCURSAL')));
  IF (SELECT count(*) FROM doctor_v2.sucursales s WHERE (s.id=codigo OR s.importacion->>'codigo_externo_rutas'=codigo) AND s.activo AND s.eliminado_en IS NULL AND (codigo=s.id OR nullif(btrim(coalesce(v->>'SUCURSAL',v->>'sucursal')),'') IS NULL OR doctor_private.nombre_sitio_rutas(coalesce(v->>'SUCURSAL',v->>'sucursal')) IN(doctor_private.nombre_sitio_rutas(s.nombre),doctor_private.nombre_sitio_rutas(s.importacion->>'nombre_externo_rutas'))))>1 THEN RAISE EXCEPTION 'Código de sucursal ambiguo';END IF;
  SELECT * INTO sitio FROM doctor_v2.sucursales s WHERE (s.id=codigo OR s.importacion->>'codigo_externo_rutas'=codigo) AND s.activo AND s.eliminado_en IS NULL AND (codigo=s.id OR nullif(btrim(coalesce(v->>'SUCURSAL',v->>'sucursal')),'') IS NULL OR doctor_private.nombre_sitio_rutas(coalesce(v->>'SUCURSAL',v->>'sucursal')) IN(doctor_private.nombre_sitio_rutas(s.nombre),doctor_private.nombre_sitio_rutas(s.importacion->>'nombre_externo_rutas')));
  IF NOT FOUND THEN RAISE EXCEPTION 'Sucursal inexistente o inactiva: %',codigo;END IF;
  IF nullif(btrim(coalesce(v->>'SUCURSAL',v->>'sucursal')),'') IS NOT NULL AND doctor_private.nombre_sitio_rutas(coalesce(v->>'SUCURSAL',v->>'sucursal')) IS DISTINCT FROM doctor_private.nombre_sitio_rutas(sitio.nombre) AND doctor_private.nombre_sitio_rutas(coalesce(v->>'SUCURSAL',v->>'sucursal')) IS DISTINCT FROM doctor_private.nombre_sitio_rutas(sitio.importacion->>'nombre_externo_rutas') THEN RAISE EXCEPTION 'SUCURSAL no corresponde al código';END IF;
  SELECT * INTO persona FROM doctor_v2.personal WHERE id=upper(btrim(coalesce(v->>'visitador_id',v->>'NÚMERO DE VISITADOR'))) AND activo AND eliminado_en IS NULL;
  IF NOT FOUND OR persona.rol NOT IN('visitador','supervisor') THEN RAISE EXCEPTION 'Código de personal inexistente, inactivo o sin rol de campo';END IF;
  supervisor:=coalesce(nullif(upper(btrim(coalesce(v->>'supervisor_id',v->>'Identificación del supervisor'))),''),persona.supervisor_id,CASE WHEN persona.rol='supervisor' THEN persona.id END);
  IF supervisor IS NULL OR NOT EXISTS(SELECT FROM doctor_v2.personal WHERE id=supervisor AND rol='supervisor' AND activo) THEN RAISE EXCEPTION 'Supervisor inválido';END IF;
  IF persona.rol='visitador' AND persona.supervisor_id IS DISTINCT FROM supervisor THEN RAISE EXCEPTION 'El supervisor no corresponde al personal';END IF;
  IF a.rol='supervisor' AND (persona.id=a.usuario_id OR persona.supervisor_id=a.usuario_id) IS DISTINCT FROM true THEN RAISE EXCEPTION 'El personal no pertenece a este supervisor';END IF;
  IF coalesce(v->>'fecha_visita',v->>'FECHA VISITA IDEAL','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE EXCEPTION 'Fecha requerida en formato YYYY-MM-DD';END IF;
  v_fecha:=coalesce(v->>'fecha_visita',v->>'FECHA VISITA IDEAL')::date;
  IF to_char(v_fecha,'YYYY-MM-DD')<>coalesce(v->>'fecha_visita',v->>'FECHA VISITA IDEAL') THEN RAISE EXCEPTION 'Fecha inválida';END IF;
  tipo:=upper(btrim(coalesce(v->>'tipo_visita',v->>'TIPO DE VISITA','VISITA ORDINARIA')));
  IF length(tipo) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Tipo de visita inválido';END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('ruta-v30:'||persona.id||':'||v_fecha,0));
  PERFORM set_config('doctor_v2.actor_id',a.usuario_id,true);
  SELECT r.id INTO rid FROM doctor_v2.rutas r WHERE r.asignada_a=persona.id AND r.fecha=v_fecha AND r.estado NOT IN('CANCELADA','ELIMINADA') ORDER BY r.id LIMIT 1 FOR UPDATE;
  IF rid IS NULL THEN INSERT INTO doctor_v2.rutas(fecha,asignada_a,asignada_por)VALUES(v_fecha,persona.id,a.usuario_id) RETURNING id INTO rid;END IF;
  SELECT s.id INTO rsid FROM doctor_v2.ruta_sitios s JOIN doctor_v2.rutas r ON r.id=s.ruta_id
  WHERE r.asignada_a=persona.id AND r.fecha=v_fecha AND s.sucursal_id=sitio.id AND r.estado NOT IN('CANCELADA','ELIMINADA') ORDER BY s.id LIMIT 1 FOR UPDATE OF s;
  es_nueva:=rsid IS NULL;
  IF es_nueva THEN
   SELECT coalesce(max(s.orden),0)+1 INTO orden FROM doctor_v2.ruta_sitios s WHERE s.ruta_id=rid;
   INSERT INTO doctor_v2.ruta_sitios(ruta_id,sucursal_id,orden,supervisor_id,tipo_visita,creado_por_rol)VALUES(rid,sitio.id,orden,supervisor,tipo,a.rol) RETURNING id INTO rsid;
  ELSE UPDATE doctor_v2.ruta_sitios SET supervisor_id=supervisor,tipo_visita=tipo,creado_por_rol=a.rol,actualizado_en=clock_timestamp() WHERE id=rsid;END IF;
  INSERT INTO doctor_v2.rutas_importacion_v30(visitador_id,fecha_visita,sitio_id,ruta_sitio_id,supervisor_id,tipo_visita,departamento,servicio,creado_por_rol)
  VALUES(persona.id,v_fecha,sitio.id,rsid,supervisor,tipo,sitio.departamento_id,sitio.tipo,a.rol)
  ON CONFLICT(visitador_id,fecha_visita,sitio_id) DO UPDATE SET ruta_sitio_id=excluded.ruta_sitio_id,supervisor_id=excluded.supervisor_id,tipo_visita=excluded.tipo_visita,departamento=excluded.departamento,servicio=excluded.servicio,creado_por_rol=excluded.creado_por_rol,actualizado_en=clock_timestamp();
  IF es_nueva THEN insertadas:=insertadas+1;ELSE actualizadas:=actualizadas+1;END IF;
 EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS codigo=RETURNED_SQLSTATE,detalle=MESSAGE_TEXT;
  errores:=errores||jsonb_build_array(jsonb_build_object('fila',n,'sitio_id',coalesce(v->>'sitio_id',v->>'IDENTIFICADOR INTERNO SUCURSAL'),'visitador_id',coalesce(v->>'visitador_id',v->>'NÚMERO DE VISITADOR'),'codigo',codigo,'error',detalle));
 END;
 END LOOP;
 RETURN jsonb_build_object('procesadas',n,'insertadas',insertadas,'actualizadas',actualizadas,'errores',errores);
END $function$;
