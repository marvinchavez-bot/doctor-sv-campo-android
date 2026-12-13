-- Códigos originales contrastados con el catálogo maestro; conserva las claves internas.
CREATE OR REPLACE FUNCTION doctor_private.nombre_sitio_rutas(p_nombre text) RETURNS text LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $f$
 SELECT btrim(regexp_replace(replace(translate(upper(p_nombre),'ÁÉÍÓÚÜÑ','AEIOUUN'),'FARMACIAS','FARMACIA'),'[[:space:]]+',' ','g'));
$f$;
REVOKE ALL ON FUNCTION doctor_private.nombre_sitio_rutas(text) FROM PUBLIC;
DO $f$
DECLARE r jsonb; sid text; n integer;
BEGIN
 FOR r IN SELECT value FROM jsonb_array_elements('[{"codigo":"E10F2262","nombre":"FARMACIA LA BUENA N° 41","tipo":"Farmacia","lat":13.48680591,"lng":-89.31262739},{"codigo":"E10F80961","nombre":"FARMACIA LA BUENA N° 93","tipo":"Farmacia","lat":13.6782901769042,"lng":-89.250994035874},{"codigo":"E10F2989","nombre":"FARMACIAS ECONOMICAS MULTIPLAZA","tipo":"Farmacia","lat":13.6796126,"lng":-89.2481348},{"codigo":"E10F3592","nombre":"FARMACIAS ECONOMICAS ENCUENTRO - OPICO","tipo":"Farmacia","lat":13.7751789878586,"lng":-89.3718003233004},{"codigo":"E10F0267","nombre":"FARMACIAS ECONOMICAS COL. QUEZALTEPEC","tipo":"Farmacia","lat":13.680364,"lng":-89.3046641},{"codigo":"E10F2229","nombre":"FARMACIAS ECONOMICAS LA JOYA","tipo":"Farmacia","lat":13.656655,"lng":-89.2795198},{"codigo":"E10F11123","nombre":"FARMACIAS ECONOMICAS DISTRITO ZARAGOZA","tipo":"Farmacia","lat":13.5914240828775,"lng":-89.2866365380406},{"codigo":"E10F2346","nombre":"FARMACIAS ECONOMICAS PUMA SAN ANDRES","tipo":"Farmacia","lat":13.765681,"lng":-89.3731364},{"codigo":"E10F81246","nombre":"FARMACIAS ECONOMICAS DISTRITO SANTA ROSA","tipo":"Farmacia","lat":13.678111,"lng":-89.301},{"codigo":"E10F3176","nombre":"FARMACIA SAN NICOLAS TUSCANIA","tipo":"Farmacia","lat":13.6121,"lng":-89.2858},{"codigo":"E10F1473","nombre":"FARMACIAS UNO EL ENCUENTRO OPICO","tipo":"Farmacia","lat":13.7751839,"lng":-89.3707538},{"codigo":"E10F1777","nombre":"FARMACIAS UNO GARDEN PLAZA","tipo":"Farmacia","lat":13.6789997,"lng":-89.2700677},{"codigo":"E10F81680","nombre":"FARMACIAS BRASIL N° 91","tipo":"Farmacia","lat":13.4882839,"lng":-89.34660214},{"codigo":"E10F2584","nombre":"FARMACIA SAN NICOLAS LAS PALMAS","tipo":"Farmacia","lat":13.6542,"lng":-89.2809},{"codigo":"E10F2343","nombre":"FARMACIAS CAMILA SPOT SURF CITY","tipo":"Farmacia","lat":13.4865418826797,"lng":-89.3439678177093},{"codigo":"E10F3030","nombre":"FARMACIAS CAMILA TEXACO BRITANICA","tipo":"Farmacia","lat":13.6719550088932,"lng":-89.275066333051},{"codigo":"2428","nombre":"LABORATORIO ANALIZA PLAZA SUR","tipo":"Laboratorio","lat":13.67071,"lng":-89.29563},{"codigo":"2434","nombre":"LABORATORIO ANALIZA C.C.E. OPICO","tipo":"Laboratorio","lat":13.77524,"lng":-89.37127},{"codigo":"2008","nombre":"LABORATORIO ANALIZA MERLIOT 2","tipo":"Laboratorio","lat":13.67878,"lng":-89.26978},{"codigo":"2625FC","nombre":"AVANTE UNIDAD MEDICA SATELITAL SURF CITY","tipo":"Laboratorio","lat":13.48789,"lng":-89.34737}]'::jsonb) LOOP
  SELECT count(*),min(id) INTO n,sid FROM doctor_v2.sucursales WHERE nombre=r->>'nombre' AND tipo=r->>'tipo' AND departamento_id='LL' AND eliminado_en IS NULL;
  IF n=0 AND r->>'codigo'='2625FC' THEN
   INSERT INTO doctor_v2.sucursales(id,nombre,cadena,tipo,departamento_id,direccion,telefono,latitud,longitud,radio_m,activo,horarios,importacion)
   VALUES(r->>'codigo',r->>'nombre','AVANTE COMPLEJO HOSPITALARIO','Laboratorio','LL','Centro Comercial The Point Local 12, Distrito de La Libertad, Municipio de La Libertad Costa, La Libertad.','61049264',(r->>'lat')::float8,(r->>'lng')::float8,100,true,jsonb_build_object('lunes_viernes','07:00 AM A 06:00 PM','sabado','07:00 AM A 06:00 PM','domingo','07:00 AM A 06:00 PM'),jsonb_build_object('archivo','Sucursales para Roll Out con horarios v2 2.xlsx','hoja','Laboratorios','codigo_original',r->>'codigo'));
   sid:=r->>'codigo';n:=1;
  END IF;
  IF n<>1 THEN RAISE EXCEPTION 'Correspondencia no única para %',r->>'codigo';END IF;
  IF EXISTS(SELECT FROM doctor_v2.sucursales WHERE id<>sid AND(id=r->>'codigo' OR importacion->>'codigo_externo_rutas'=r->>'codigo')) THEN RAISE EXCEPTION 'Código externo en conflicto: %',r->>'codigo';END IF;
  UPDATE doctor_v2.sucursales SET importacion=importacion||jsonb_build_object('codigo_externo_rutas',r->>'codigo','nombre_externo_rutas',r->>'nombre','fuente_codigo_rutas','Sucursales para Roll Out con horarios v2 2.xlsx') WHERE id=sid;
 END LOOP;
END $f$;
CREATE UNIQUE INDEX IF NOT EXISTS sucursales_codigo_externo_rutas ON doctor_v2.sucursales((importacion->>'codigo_externo_rutas')) WHERE importacion ? 'codigo_externo_rutas';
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
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'nombre',concat_ws(' ',p.nombres,p.apellidos),'rol',p.rol,'supervisor_id',p.supervisor_id,'departamento_id',p.departamento_id,'servicios',p.servicios) ORDER BY p.id),'[]') INTO personal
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
  IF (SELECT count(*) FROM doctor_v2.sucursales s WHERE (s.id=codigo OR s.importacion->>'codigo_externo_rutas'=codigo) AND s.activo AND s.eliminado_en IS NULL)>1 THEN RAISE EXCEPTION 'Código de sucursal ambiguo';END IF;
  SELECT * INTO sitio FROM doctor_v2.sucursales s WHERE (s.id=codigo OR s.importacion->>'codigo_externo_rutas'=codigo) AND s.activo AND s.eliminado_en IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sucursal inexistente o inactiva: %',codigo;END IF;
  IF nullif(btrim(coalesce(v->>'SUCURSAL',v->>'sucursal')),'') IS NOT NULL AND doctor_private.nombre_sitio_rutas(coalesce(v->>'SUCURSAL',v->>'sucursal')) IS DISTINCT FROM doctor_private.nombre_sitio_rutas(sitio.nombre) AND doctor_private.nombre_sitio_rutas(coalesce(v->>'SUCURSAL',v->>'sucursal')) IS DISTINCT FROM doctor_private.nombre_sitio_rutas(sitio.importacion->>'nombre_externo_rutas') THEN RAISE EXCEPTION 'SUCURSAL no corresponde al código';END IF;
  SELECT * INTO persona FROM doctor_v2.personal WHERE id=upper(btrim(coalesce(v->>'visitador_id',v->>'NÚMERO DE VISITADOR'))) AND activo AND eliminado_en IS NULL;
  IF NOT FOUND OR persona.rol NOT IN('visitador','supervisor') THEN RAISE EXCEPTION 'Código de personal inexistente, inactivo o sin rol de campo';END IF;
  supervisor:=coalesce(nullif(upper(btrim(coalesce(v->>'supervisor_id',v->>'Identificación del supervisor'))),''),persona.supervisor_id,CASE WHEN persona.rol='supervisor' THEN persona.id END);
  IF supervisor IS NULL OR NOT EXISTS(SELECT FROM doctor_v2.personal WHERE id=supervisor AND rol='supervisor' AND activo) THEN RAISE EXCEPTION 'Supervisor inválido';END IF;
  IF persona.rol='visitador' AND persona.supervisor_id IS DISTINCT FROM supervisor THEN RAISE EXCEPTION 'El supervisor no corresponde al personal';END IF;
  IF a.rol='supervisor' AND (persona.id=a.usuario_id OR persona.supervisor_id=a.usuario_id) IS DISTINCT FROM true THEN RAISE EXCEPTION 'El personal no pertenece a este supervisor';END IF;
  IF a.rol='supervisor' AND(sitio.departamento_id IS DISTINCT FROM persona.departamento_id OR persona.servicios IS NULL OR NOT sitio.tipo=ANY(persona.servicios)) THEN RAISE EXCEPTION 'Sitio fuera del departamento o servicios asignados';END IF;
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
NOTIFY pgrst,'reload schema';
