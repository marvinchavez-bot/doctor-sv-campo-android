CREATE OR REPLACE FUNCTION public.panel_v30_contexto(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;hoy date:=(now() AT TIME ZONE 'America/El_Salvador')::date;sabado date;personal jsonb;sitios jsonb;programacion jsonb;
BEGIN
 SELECT * INTO a FROM doctor_private.actor_v30(p_token);
 sabado:=CASE WHEN extract(isodow FROM hoy)=7 THEN hoy-1 ELSE hoy+((6-extract(isodow FROM hoy)::int+7)%7) END;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'nombre',concat_ws(' ',p.nombres,p.apellidos),'rol',p.rol,'supervisor_id',p.supervisor_id,'departamento_id',p.departamento_id,'servicios',coalesce(p.servicios,(SELECT array_agg(id ORDER BY id) FROM doctor_v2.servicios WHERE activo))) ORDER BY p.id),'[]') INTO personal
 FROM doctor_v2.personal p WHERE p.activo AND p.eliminado_en IS NULL AND p.rol IN('visitador','supervisor','radiologo')
 AND(a.rol IN('admin','monitoreo','gerencia') OR p.id=a.usuario_id OR a.rol='supervisor' AND p.supervisor_id=a.usuario_id);
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'nombre',s.nombre,'codigos_externos',CASE WHEN s.importacion ? 'codigo_externo_rutas' THEN jsonb_build_array(s.importacion->>'codigo_externo_rutas') ELSE '[]'::jsonb END,'nombres_alias',CASE WHEN s.importacion ? 'nombre_externo_rutas' THEN jsonb_build_array(s.importacion->>'nombre_externo_rutas') ELSE '[]'::jsonb END,'servicio',s.tipo,'departamento_id',s.departamento_id,'lat',s.latitud,'lng',s.longitud) ORDER BY s.id),'[]') INTO sitios
 FROM doctor_v2.sucursales s WHERE s.activo AND s.eliminado_en IS NULL AND a.rol IN('admin','monitoreo','supervisor');
 SELECT coalesce(jsonb_agg(jsonb_build_object('usuario_id',p.usuario_id,'fecha',p.fecha,'duracion',p.duracion)),'[]') INTO programacion
 FROM doctor_v2.programacion_fin_semana p WHERE p.fecha IN(sabado,sabado+1)
 AND(a.rol IN('admin','monitoreo') OR p.usuario_id=a.usuario_id OR a.rol='supervisor' AND EXISTS(SELECT FROM doctor_v2.personal x WHERE x.id=p.usuario_id AND x.supervisor_id=a.usuario_id));
 RETURN jsonb_build_object('hoy',hoy,'viernes',extract(isodow FROM hoy)=5,'programacion_disponible',true,'sabado',sabado,'domingo',sabado+1,'actor',jsonb_build_object('id',a.usuario_id,'rol',a.rol),'personal',personal,'sitios',sitios,'programacion',programacion,
 'departamentos',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'nombre',nombre) ORDER BY nombre),'[]') FROM doctor_v2.departamentos),
 'servicios',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'nombre',nombre,'icono',icono) ORDER BY nombre),'[]') FROM doctor_v2.servicios WHERE activo),
 'enlaces',public.formularios_enlaces_operar(p_token,'listar'),
 'archivo_diario',(SELECT jsonb_build_object('worker_habilitado',worker_habilitado,'lector_hibrido_listo',lector_hibrido_listo,'purga_habilitada',purga_habilitada,'endpoint_lector',endpoint_lector,'retencion_horas',retencion_horas)FROM doctor_v2.archivo_diario_config WHERE id));
END $function$
;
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
  IF a.rol='supervisor' AND(sitio.departamento_id IS DISTINCT FROM persona.departamento_id OR (persona.servicios IS NOT NULL AND NOT sitio.tipo=ANY(persona.servicios))) THEN RAISE EXCEPTION 'Sitio fuera del departamento o servicios asignados';END IF;
  IF coalesce(v->>'fecha_visita',v->>'FECHA VISITA IDEAL','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE EXCEPTION 'Fecha requerida en formato YYYY-MM-DD';END IF;
  v_fecha:=coalesce(v->>'fecha_visita',v->>'FECHA VISITA IDEAL')::date;
  IF to_char(v_fecha,'YYYY-MM-DD')<>coalesce(v->>'fecha_visita',v->>'FECHA VISITA IDEAL') THEN RAISE EXCEPTION 'Fecha inválida';END IF;
  IF v ? 'departamento' AND v->>'departamento' NOT IN(sitio.departamento_id,(SELECT nombre FROM doctor_v2.departamentos WHERE id=sitio.departamento_id)) THEN RAISE EXCEPTION 'Departamento no corresponde al sitio';END IF;
  IF v ? 'servicio' AND v->>'servicio' NOT IN(sitio.tipo,(SELECT nombre FROM doctor_v2.servicios WHERE id=sitio.tipo)) THEN RAISE EXCEPTION 'Servicio no corresponde al sitio';END IF;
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
CREATE OR REPLACE FUNCTION public.programar_fin_semana(p_token text, p_usuario text, p_fecha date, p_duracion text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;p doctor_v2.personal%ROWTYPE;hoy date:=(now() AT TIME ZONE 'America/El_Salvador')::date;r jsonb;
BEGIN
 SELECT * INTO a FROM doctor_private.actor_v30(p_token);SELECT * INTO p FROM doctor_v2.personal WHERE id=upper(btrim(p_usuario)) AND activo;
 IF NOT FOUND OR p.rol NOT IN('visitador','supervisor') THEN RAISE EXCEPTION 'Personal de campo inválido';END IF;
 IF (a.rol IN('admin','monitoreo') OR a.rol='supervisor' AND(p.id=a.usuario_id OR p.supervisor_id=a.usuario_id)) IS DISTINCT FROM true THEN RAISE EXCEPTION 'Personal fuera de alcance';END IF;
 IF p_fecha IS NULL OR extract(isodow FROM p_fecha) NOT IN(6,7) OR p_fecha<hoy THEN RAISE EXCEPTION 'Solo sábado o domingo desde hoy; selecciona la fecha del fin de semana';END IF;
 IF p_duracion IS NULL OR p_duracion NOT IN('4_horas','8_horas') THEN RAISE EXCEPTION 'Duración válida: 4_horas u 8_horas';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('doctor_v2.campo:'||p.id,0));
 IF EXISTS(SELECT FROM doctor_v2.jornadas WHERE personal_id=p.id AND fecha=p_fecha AND inicio IS NOT NULL) THEN RAISE EXCEPTION 'No puede cambiarse la duración de una jornada iniciada';END IF;
 INSERT INTO doctor_v2.programacion_fin_semana(usuario_id,fecha,duracion,creado_por)VALUES(p.id,p_fecha,p_duracion,a.usuario_id)
 ON CONFLICT(usuario_id,fecha) DO UPDATE SET duracion=excluded.duracion,creado_por=excluded.creado_por,actualizado_en=clock_timestamp()
 RETURNING to_jsonb(programacion_fin_semana.*) INTO r;RETURN r;
END $function$
;
CREATE OR REPLACE FUNCTION doctor_v2.reglas_jornada_v30()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor text:=nullif(current_setting('doctor_v2.actor_id',true),'');i integer;pasos text[]:=ARRAY['inicio','inicio_almuerzo','fin_almuerzo','fin'];
 nuevos timestamptz[]:=ARRAY[NEW.inicio,NEW.inicio_almuerzo,NEW.fin_almuerzo,NEW.fin];anteriores timestamptz[];g jsonb;
BEGIN
 IF TG_OP='UPDATE' AND OLD.fin IS NULL AND NEW.fin IS NOT NULL AND NEW.inicio IS NOT DISTINCT FROM OLD.inicio AND NEW.inicio_almuerzo IS NOT DISTINCT FROM OLD.inicio_almuerzo AND NEW.fin_almuerzo IS NOT DISTINCT FROM OLD.fin_almuerzo AND current_setting('doctor_v2.cierre_administrativo',true)='confirmado-v68' AND length(coalesce(current_setting('doctor_v2.motivo_cierre_tracking',true),''))>=10 AND EXISTS(SELECT FROM doctor_v2.personal WHERE id=actor AND rol IN('admin','monitoreo') AND activo) THEN RETURN NEW;END IF;
 -- La corrección forense Admin conserva el GPS original; no finge una visita.
 IF NEW.editado_por_admin AND length(btrim(coalesce(NEW.motivo_edicion,'')))>0
 AND EXISTS(SELECT FROM doctor_v2.personal WHERE id=actor AND rol='admin' AND activo) THEN RETURN NEW;END IF;
 IF TG_OP='INSERT' THEN anteriores:=ARRAY[NULL,NULL,NULL,NULL]::timestamptz[];
 ELSE anteriores:=ARRAY[OLD.inicio,OLD.inicio_almuerzo,OLD.fin_almuerzo,OLD.fin];END IF;
 IF TG_OP='UPDATE' AND OLD.fin IS NULL AND NEW.fin IS NOT NULL AND NEW.salida_anticipada_aprobada AND actor=NEW.personal_id AND EXISTS(SELECT FROM doctor_v2.tracking_sesiones t WHERE t.personal_id=NEW.personal_id AND t.fin IS NULL) THEN RAISE EXCEPTION 'Cierre autorizado: primero pulsa Finalizar tracking y después marca Fin de jornada en sitio verificado';END IF;
 FOR i IN 1..4 LOOP
 IF nuevos[i] IS NOT NULL AND nuevos[i] IS DISTINCT FROM anteriores[i] THEN
  g:=doctor_v2.exigir_marcacion_v30(NEW.personal_id,CASE i WHEN 1 THEN 'INICIO_JORNADA' WHEN 2 THEN 'INICIO_ALMUERZO' WHEN 3 THEN 'FIN_ALMUERZO' ELSE 'FIN_JORNADA' END,NEW.ubicaciones->pasos[i],NEW.fecha);
  IF i=1 AND EXISTS(SELECT FROM doctor_v2.personal WHERE id=NEW.personal_id AND rol<>'radiologo')
  AND NOT EXISTS(SELECT FROM doctor_v2.tracking_sesiones WHERE personal_id=NEW.personal_id AND fin IS NULL AND(inicio AT TIME ZONE 'America/El_Salvador')::date=NEW.fecha) THEN RAISE EXCEPTION 'Activa tracking antes de iniciar jornada';END IF;
 END IF;
 END LOOP;RETURN NEW;
END $function$
;
NOTIFY pgrst,'reload schema';
