CREATE OR REPLACE FUNCTION doctor_v2.admin_ruta(p_clave text, p_accion text, p_datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record; r doctor_v2.rutas%ROWTYPE; d jsonb:=coalesce(p_datos,'{}'); lista text[]; anterior jsonb; actual jsonb; v text; nombre text; nueva_fecha date; nuevo_tipo text;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('doctor_v2.asignaciones_ruta_v77',0));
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
;
CREATE OR REPLACE FUNCTION doctor_v2.asignar_ruta(p_clave text, p_solicitud uuid, p_visitador text, p_fecha date, p_sitios text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor record; destino doctor_v2.personal%ROWTYPE; existente doctor_v2.rutas%ROWTYPE; sitio_ids text[]; ruta_id bigint;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('doctor_v2.asignaciones_ruta_v77',0));
 SELECT * INTO actor FROM doctor_v2.contexto_sesion(p_clave,'assignRoute');
 IF NOT FOUND OR actor.rol NOT IN ('admin','supervisor','gerencia','monitoreo') THEN RAISE EXCEPTION 'No tienes permiso para asignar rutas'; END IF;
 IF p_solicitud IS NULL OR p_fecha IS NULL OR NOT isfinite(p_fecha)
   OR p_fecha<(statement_timestamp() AT TIME ZONE 'America/El_Salvador')::date
   OR coalesce(cardinality(p_sitios),0) NOT BETWEEN 1 AND 100
   OR (SELECT count(DISTINCT s) FROM unnest(p_sitios) s)<>cardinality(p_sitios)
 THEN RAISE EXCEPTION 'Selecciona fecha y entre 1 y 100 sitios distintos'; END IF;
 SELECT p.* INTO destino FROM doctor_v2.personal p WHERE p.id=p_visitador AND p.rol IN ('visitador','supervisor') AND p.activo AND p.eliminado_en IS NULL FOR SHARE;
 IF NOT FOUND OR (actor.rol='supervisor' AND NOT ((destino.rol='supervisor' AND destino.id=actor.personal_id) OR (destino.rol='visitador' AND destino.supervisor_id=actor.personal_id)))
 THEN RAISE EXCEPTION 'Solo puedes asignarte tu propia ruta o asignar rutas a visitadores de tu equipo'; END IF;
 IF EXISTS(SELECT FROM unnest(p_sitios) s(id)
     LEFT JOIN doctor_v2.sucursales b ON b.id=s.id AND b.activo AND b.eliminado_en IS NULL
     WHERE b.id IS NULL OR (destino.servicios IS NOT NULL AND NOT b.tipo=ANY(destino.servicios)) OR (actor.rol='supervisor' AND NOT EXISTS(
       SELECT FROM doctor_v2.supervisor_sitios ss WHERE ss.supervisor_id=actor.personal_id AND ss.sucursal_id=s.id) AND NOT (destino.id=actor.personal_id AND destino.rol='supervisor' AND b.departamento_id=destino.departamento_id AND NOT EXISTS(SELECT FROM doctor_v2.supervisor_sitios propios WHERE propios.supervisor_id=actor.personal_id))))
 THEN RAISE EXCEPTION 'Hay sucursales inactivas o fuera de tu asignación'; END IF;
 PERFORM set_config('doctor_v2.actor_id',actor.personal_id,true);
 INSERT INTO doctor_v2.rutas(fecha,asignada_a,asignada_por,solicitud_id)
 VALUES(p_fecha,destino.id,actor.personal_id,p_solicitud)
 ON CONFLICT (asignada_por,solicitud_id) DO NOTHING
 RETURNING id INTO ruta_id;
 IF ruta_id IS NULL THEN
   SELECT r.* INTO STRICT existente FROM doctor_v2.rutas r WHERE r.asignada_por=actor.personal_id AND r.solicitud_id=p_solicitud;
   SELECT array_agg(s.sucursal_id ORDER BY s.orden) INTO sitio_ids FROM doctor_v2.ruta_sitios s WHERE s.ruta_id=existente.id;
   IF existente.asignada_a IS DISTINCT FROM destino.id OR existente.fecha IS DISTINCT FROM p_fecha OR sitio_ids IS DISTINCT FROM p_sitios
   THEN RAISE EXCEPTION 'La solicitud ya fue utilizada para otra ruta'; END IF;
   RETURN jsonb_build_object('ruta_id',existente.id,'sitios',cardinality(sitio_ids),'reintento',true);
 END IF;
 INSERT INTO doctor_v2.ruta_sitios(ruta_id,sucursal_id,orden)
 SELECT ruta_id,s.id,s.pos FROM unnest(p_sitios) WITH ORDINALITY s(id,pos);
 RETURN jsonb_build_object('ruta_id',ruta_id,'sitios',cardinality(p_sitios),'reintento',false);
END $function$
;CREATE OR REPLACE FUNCTION public.cargar_rutas_masivo(p_rutas jsonb, p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;v jsonb;n integer:=0;insertadas integer:=0;actualizadas integer:=0;errores jsonb:='[]';
 persona doctor_v2.personal%ROWTYPE;sitio doctor_v2.sucursales%ROWTYPE;supervisor text;v_fecha date;tipo text;rid bigint;rsid bigint;orden integer;es_nueva boolean;codigo text;detalle text;rutas_previas jsonb;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('doctor_v2.asignaciones_ruta_v77',0));
 SELECT * INTO a FROM doctor_private.actor_v30(p_token);
 IF a.rol NOT IN('admin','monitoreo','supervisor') OR jsonb_typeof(p_rutas) IS DISTINCT FROM 'array'
 OR jsonb_array_length(p_rutas)>500 OR octet_length(p_rutas::text)>1000000 THEN RAISE EXCEPTION 'Lote no autorizado: máximo 500 filas / 1 MB';END IF;
 SELECT coalesce(jsonb_object_agg(r.asignada_a||'|'||r.fecha::text,r.id),'{}') INTO rutas_previas FROM doctor_v2.rutas r WHERE r.estado NOT IN('CANCELADA','ELIMINADA');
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
  IF rutas_previas ? (persona.id||'|'||v_fecha::text) THEN RAISE EXCEPTION 'Ya hay una ruta cargada para % en la fecha %. Modifica la ruta existente o elimínala antes de cargar otra.',persona.id,to_char(v_fecha,'DD/MM/YYYY');END IF;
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
END $function$
;
CREATE OR REPLACE FUNCTION doctor_v2.validar_asignacion_ruta_v77() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE destino doctor_v2.rutas%ROWTYPE;otro record;v_sitio text;v_persona text;v_fecha date;
BEGIN
 IF TG_TABLE_NAME='rutas' THEN
  IF TG_OP='UPDATE' AND NEW.fecha=OLD.fecha AND NEW.asignada_a=OLD.asignada_a AND (NEW.estado IN('CANCELADA','ELIMINADA') OR OLD.estado NOT IN('CANCELADA','ELIMINADA')) THEN RETURN NEW;END IF;
  IF NEW.estado IN('CANCELADA','ELIMINADA') THEN RETURN NEW;END IF;
 ELSE
  IF TG_OP='UPDATE' AND NEW.ruta_id=OLD.ruta_id AND NEW.sucursal_id=OLD.sucursal_id THEN RETURN NEW;END IF;
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('doctor_v2.asignaciones_ruta_v77',0));
 IF TG_TABLE_NAME='rutas' THEN
  IF EXISTS(SELECT FROM doctor_v2.rutas r WHERE r.asignada_a=NEW.asignada_a AND r.fecha=NEW.fecha AND r.estado NOT IN('CANCELADA','ELIMINADA') AND r.id IS DISTINCT FROM NEW.id) THEN RAISE EXCEPTION 'Ya hay una ruta cargada para % en la fecha %.',NEW.asignada_a,to_char(NEW.fecha,'DD/MM/YYYY') USING ERRCODE='23505';END IF;
  SELECT r.asignada_a,s.nombre INTO otro FROM doctor_v2.ruta_sitios propio JOIN doctor_v2.ruta_sitios ajeno ON ajeno.sucursal_id=propio.sucursal_id AND ajeno.ruta_id<>NEW.id JOIN doctor_v2.rutas r ON r.id=ajeno.ruta_id JOIN doctor_v2.sucursales s ON s.id=ajeno.sucursal_id
  WHERE propio.ruta_id=NEW.id AND r.fecha=NEW.fecha AND r.asignada_a<>NEW.asignada_a AND r.estado NOT IN('CANCELADA','ELIMINADA') LIMIT 1;
  IF FOUND THEN RAISE EXCEPTION 'El sitio % ya está asignado a % el %. No se puede asignar a otra persona ese día.',otro.nombre,otro.asignada_a,to_char(NEW.fecha,'DD/MM/YYYY') USING ERRCODE='23505';END IF;
 ELSE
  SELECT * INTO destino FROM doctor_v2.rutas WHERE id=NEW.ruta_id;
  IF destino.estado IN('CANCELADA','ELIMINADA') THEN RETURN NEW;END IF;
  SELECT r.asignada_a,s.nombre INTO otro FROM doctor_v2.ruta_sitios rs JOIN doctor_v2.rutas r ON r.id=rs.ruta_id JOIN doctor_v2.sucursales s ON s.id=rs.sucursal_id
  WHERE rs.sucursal_id=NEW.sucursal_id AND r.fecha=destino.fecha AND r.asignada_a<>destino.asignada_a AND r.estado NOT IN('CANCELADA','ELIMINADA') AND rs.id IS DISTINCT FROM NEW.id LIMIT 1;
  IF FOUND THEN RAISE EXCEPTION 'El sitio % ya está asignado a % el %. No se puede asignar a otra persona ese día.',otro.nombre,otro.asignada_a,to_char(destino.fecha,'DD/MM/YYYY') USING ERRCODE='23505';END IF;
 END IF;
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION doctor_v2.validar_asignacion_ruta_v77() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS validar_asignacion_ruta_v77 ON doctor_v2.rutas;
CREATE TRIGGER validar_asignacion_ruta_v77 BEFORE INSERT OR UPDATE OF fecha,asignada_a,estado ON doctor_v2.rutas FOR EACH ROW EXECUTE FUNCTION doctor_v2.validar_asignacion_ruta_v77();
DROP TRIGGER IF EXISTS validar_asignacion_sitio_v77 ON doctor_v2.ruta_sitios;
CREATE TRIGGER validar_asignacion_sitio_v77 BEFORE INSERT OR UPDATE OF ruta_id,sucursal_id ON doctor_v2.ruta_sitios FOR EACH ROW EXECUTE FUNCTION doctor_v2.validar_asignacion_ruta_v77();
