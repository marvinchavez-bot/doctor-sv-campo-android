CREATE OR REPLACE FUNCTION doctor_v2.admin_ruta(p_clave text, p_accion text, p_datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record; r doctor_v2.rutas%ROWTYPE; d jsonb:=coalesce(p_datos,'{}'); lista text[]; anterior jsonb; actual jsonb; v text; nombre text; nueva_fecha date; nuevo_tipo text;
BEGIN
 SELECT * INTO a FROM doctor_v2.contexto_sesion(p_clave,'adminRouteSites');
 IF NOT FOUND OR a.rol NOT IN ('admin','gerencia','monitoreo') THEN RAISE EXCEPTION 'Sólo Admin puede modificar las rutas del personal'; END IF;
 IF jsonb_typeof(d) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Solicitud inválida'; END IF;
 IF p_accion='panel' THEN
  RETURN jsonb_build_object('routes',coalesce((SELECT jsonb_agg(jsonb_build_object('id',rt.id,'employeeId',rt.asignada_a,'employee',p.nombres||' '||p.apellidos,'date',rt.fecha,'assignedBy',s.nombres||' '||s.apellidos,'status',rt.estado,'version',md5(coalesce((SELECT jsonb_agg(to_jsonb(rs) ORDER BY rs.orden,rs.id)::text FROM doctor_v2.ruta_sitios rs WHERE rs.ruta_id=rt.id),'[]')),'sites',coalesce((SELECT jsonb_agg(jsonb_build_object('id',rs.sucursal_id,'name',b.nombre,'type',b.tipo,'visited',rs.visitado_en IS NOT NULL) ORDER BY rs.orden) FROM doctor_v2.ruta_sitios rs JOIN doctor_v2.sucursales b ON b.id=rs.sucursal_id WHERE rs.ruta_id=rt.id),'[]'::jsonb)) ORDER BY rt.fecha DESC,rt.id DESC)
    FROM doctor_v2.rutas rt JOIN doctor_v2.personal p ON p.id=rt.asignada_a JOIN doctor_v2.personal s ON s.id=rt.asignada_por
    WHERE rt.fecha=coalesce(nullif(d->>'date','')::date,(statement_timestamp() AT TIME ZONE 'America/El_Salvador')::date) AND (nullif(d->>'employeeId','') IS NULL OR rt.asignada_a=d->>'employeeId')),'[]'::jsonb),
   'branches',coalesce((SELECT jsonb_agg(jsonb_build_object('id',b.id,'name',b.nombre,'type',b.tipo,'department',dp.nombre) ORDER BY b.nombre) FROM doctor_v2.sucursales b JOIN doctor_v2.departamentos dp ON dp.id=b.departamento_id WHERE b.activo),'[]'::jsonb));
 END IF;

 IF a.rol<>'admin' THEN RAISE EXCEPTION 'Sólo Admin puede modificar o eliminar rutas';END IF;
 IF p_accion='eliminar' THEN
  SELECT * INTO r FROM doctor_v2.rutas WHERE id=(d->>'id')::bigint FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Ruta inexistente';END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(rs) ORDER BY rs.orden,rs.id),'[]'::jsonb) INTO anterior FROM doctor_v2.ruta_sitios rs WHERE rs.ruta_id=r.id;
  IF d->>'version' IS DISTINCT FROM md5(anterior::text) THEN RAISE EXCEPTION 'La ruta cambió. Actualiza antes de eliminar';END IF;
  PERFORM set_config('doctor_v2.actor_id',a.personal_id,true);
  UPDATE doctor_v2.rutas SET estado='ELIMINADA' WHERE id=r.id;
  INSERT INTO doctor_v2.bitacora(actor_id,actor_nombre,tabla,movimiento,anterior,nuevo)
  VALUES(a.personal_id,(SELECT concat_ws(' ',nombres,apellidos) FROM doctor_v2.personal WHERE id=a.personal_id),'rutas','ELIMINAR_RUTA_ADMIN',
   jsonb_build_object('ruta',to_jsonb(r),'sitios',anterior),jsonb_build_object('ruta_id',r.id,'estado','ELIMINADA','motivo',coalesce(nullif(trim(d->>'motivo'),''),'Ruta retirada por Admin')));
  RETURN jsonb_build_object('ok',true,'id',r.id,'estado','ELIMINADA','historial_conservado',true);
 END IF;
 IF p_accion<>'guardar' OR jsonb_typeof(d->'sites') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Acción inválida'; END IF;
 SELECT * INTO r FROM doctor_v2.rutas WHERE id=(d->>'id')::bigint FOR UPDATE;
 IF NOT FOUND OR r.fecha<(statement_timestamp() AT TIME ZONE 'America/El_Salvador')::date OR r.estado IN ('CANCELADA','ELIMINADA') THEN RAISE EXCEPTION 'La ruta no está disponible para cambios'; END IF;
 IF EXISTS(SELECT FROM doctor_v2.jornadas j WHERE j.personal_id=r.asignada_a AND j.fecha=r.fecha AND j.fin IS NOT NULL) THEN RAISE EXCEPTION 'La jornada ya está cerrada'; END IF;
 PERFORM 1 FROM doctor_v2.ruta_sitios rs WHERE rs.ruta_id=r.id ORDER BY rs.id FOR UPDATE;
 SELECT coalesce(jsonb_agg(to_jsonb(rs) ORDER BY rs.orden,rs.id),'[]'::jsonb) INTO anterior FROM doctor_v2.ruta_sitios rs WHERE rs.ruta_id=r.id;
 v:=md5(anterior::text);
 IF d->>'version' IS DISTINCT FROM v THEN RAISE EXCEPTION 'La ruta cambió. Actualiza antes de guardar'; END IF;
 SELECT coalesce(array_agg(x),ARRAY[]::text[]) INTO lista FROM jsonb_array_elements_text(d->'sites') x;
 IF cardinality(lista)>100 OR cardinality(lista)<>(SELECT count(DISTINCT x) FROM unnest(lista)x) OR EXISTS(SELECT FROM unnest(lista)x LEFT JOIN doctor_v2.sucursales b ON b.id=x WHERE b.id IS NULL OR NOT b.activo) THEN RAISE EXCEPTION 'Selecciona hasta 100 sitios activos distintos'; END IF;
 IF EXISTS(SELECT FROM unnest(lista)x JOIN doctor_v2.sucursales b ON b.id=x JOIN doctor_v2.personal p ON p.id=r.asignada_a WHERE p.servicios IS NOT NULL AND NOT b.tipo=ANY(p.servicios)) THEN RAISE EXCEPTION 'Hay sitios de servicios no asignados al visitador';END IF;
 IF EXISTS(SELECT FROM doctor_v2.ruta_sitios rs WHERE rs.ruta_id=r.id AND rs.visitado_en IS NOT NULL AND NOT rs.sucursal_id=ANY(lista)) THEN RAISE EXCEPTION 'No puedes quitar sitios que ya fueron visitados'; END IF;

 nueva_fecha:=coalesce(nullif(d->>'fecha','')::date,r.fecha);
 IF nueva_fecha<(statement_timestamp() AT TIME ZONE 'America/El_Salvador')::date THEN RAISE EXCEPTION 'Selecciona una fecha de hoy en adelante';END IF;
 IF nueva_fecha<>r.fecha AND EXISTS(SELECT FROM doctor_v2.ruta_sitios WHERE ruta_id=r.id AND visitado_en IS NOT NULL) THEN RAISE EXCEPTION 'No puedes mover la fecha de una ruta que ya tiene visitas';END IF;
 IF nueva_fecha<>r.fecha AND EXISTS(SELECT FROM doctor_v2.rutas WHERE asignada_a=r.asignada_a AND fecha=nueva_fecha AND id<>r.id AND estado NOT IN('CANCELADA','ELIMINADA')) THEN RAISE EXCEPTION 'El personal ya tiene ruta en la fecha elegida';END IF;
 nuevo_tipo:=nullif(upper(trim(d->>'tipo_visita')),'');
 IF length(nuevo_tipo)>120 THEN RAISE EXCEPTION 'Tipo de visita demasiado largo';END IF;
 PERFORM set_config('doctor_v2.actor_id',a.personal_id,true);
 DELETE FROM doctor_v2.rutas_importacion_v30 m USING doctor_v2.ruta_sitios rs WHERE m.ruta_sitio_id=rs.id AND rs.ruta_id=r.id AND NOT rs.sucursal_id=ANY(lista);
 DELETE FROM doctor_v2.ruta_sitios rs WHERE rs.ruta_id=r.id AND NOT rs.sucursal_id=ANY(lista);
 UPDATE doctor_v2.ruta_sitios rs SET orden=orden+100000 WHERE rs.ruta_id=r.id;
 UPDATE doctor_v2.ruta_sitios rs SET orden=x.pos FROM unnest(lista) WITH ORDINALITY x(id,pos) WHERE rs.ruta_id=r.id AND rs.sucursal_id=x.id;
 INSERT INTO doctor_v2.ruta_sitios(ruta_id,sucursal_id,orden) SELECT r.id,x.id,x.pos FROM unnest(lista) WITH ORDINALITY x(id,pos) WHERE NOT EXISTS(SELECT FROM doctor_v2.ruta_sitios rs WHERE rs.ruta_id=r.id AND rs.sucursal_id=x.id);
 UPDATE doctor_v2.rutas SET estado=CASE WHEN cardinality(lista)=0 THEN 'CANCELADA' WHEN NOT EXISTS(SELECT FROM doctor_v2.ruta_sitios rs WHERE rs.ruta_id=r.id AND rs.visitado_en IS NULL) THEN 'COMPLETA' ELSE 'ASIGNADA' END WHERE id=r.id;
 UPDATE doctor_v2.rutas SET fecha=nueva_fecha WHERE id=r.id;
 UPDATE doctor_v2.ruta_sitios SET tipo_visita=coalesce(nuevo_tipo,tipo_visita),actualizado_en=clock_timestamp() WHERE ruta_id=r.id;
 UPDATE doctor_v2.rutas_importacion_v30 m SET fecha_visita=nueva_fecha,tipo_visita=coalesce(nuevo_tipo,m.tipo_visita),actualizado_en=clock_timestamp() FROM doctor_v2.ruta_sitios rs WHERE rs.id=m.ruta_sitio_id AND rs.ruta_id=r.id;
 SELECT coalesce(jsonb_agg(to_jsonb(rs) ORDER BY rs.orden,rs.id),'[]'::jsonb) INTO actual FROM doctor_v2.ruta_sitios rs WHERE rs.ruta_id=r.id;
 SELECT p.nombres||' '||p.apellidos INTO nombre FROM doctor_v2.personal p WHERE p.id=a.personal_id;
 INSERT INTO doctor_v2.bitacora(actor_id,actor_nombre,tabla,movimiento,anterior,nuevo) VALUES(a.personal_id,nombre,'rutas','EDITAR_SITIOS_RUTA',jsonb_build_object('ruta',r.id,'personal',r.asignada_a,'sitios',anterior),jsonb_build_object('ruta',r.id,'personal',r.asignada_a,'sitios',actual));
 RETURN jsonb_build_object('ok',true,'id',r.id,'sites',cardinality(lista));
END $function$
