CREATE OR REPLACE FUNCTION doctor_v2.autorizar_geocerca_qa(p_clave text, p_personal text, p_accion text, p_motivo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;p doctor_v2.personal%rowtype;x doctor_v2.geocerca_autorizaciones%rowtype;nombre text;
BEGIN
 SELECT * INTO a FROM doctor_v2.contexto_sesion(p_clave,'mark');
 IF NOT FOUND OR a.rol<>'admin' OR a.cambio_obligatorio THEN RAISE EXCEPTION 'Solo Admin puede autorizar una excepción fuera de sitio';END IF;
 SELECT * INTO p FROM doctor_v2.personal WHERE id=p_personal AND activo AND rol IN('visitador','supervisor');
 IF NOT FOUND THEN RAISE EXCEPTION 'No puedes autorizar a esta persona';END IF;
 IF p_accion NOT IN('mark','startTrack','startShift','visit') OR length(btrim(coalesce(p_motivo,''))) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'Selecciona una acción e indica un motivo de 10 a 1000 caracteres';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('doctor_v2.campo:'||p.id,0));
 IF p_accion<>'visit' AND EXISTS(SELECT FROM doctor_v2.jornadas j WHERE j.personal_id=p.id AND j.fecha=(clock_timestamp() AT TIME ZONE 'America/El_Salvador')::date AND j.inicio IS NOT NULL) THEN RAISE EXCEPTION 'La jornada de hoy ya inició. Esta excepción solo autoriza el inicio';END IF;
 IF p_accion='startShift' THEN
  RETURN jsonb_build_object('personal_id',p.id,'accion',p_accion,'hasta_inicio_jornada',true,'autorizaciones',jsonb_build_array(
   doctor_v2.autorizar_geocerca_qa(p_clave,p.id,'startTrack',p_motivo),doctor_v2.autorizar_geocerca_qa(p_clave,p.id,'mark',p_motivo)));
 END IF;
 -- One outstanding authorization per action; renewing must not leave duplicates reusable later.
 UPDATE doctor_v2.geocerca_autorizaciones SET usado_en=clock_timestamp() WHERE personal_id=p.id AND accion=p_accion AND usado_en IS NULL;
 INSERT INTO doctor_v2.geocerca_autorizaciones(personal_id,accion,autorizado_por,motivo,vence_en,hasta_inicio_jornada)
 VALUES(p.id,p_accion,a.personal_id,btrim(p_motivo),CASE WHEN p_accion IN('mark','startTrack') THEN 'infinity'::timestamptz ELSE clock_timestamp()+interval '20 minutes' END,p_accion IN('mark','startTrack')) RETURNING * INTO x;
 SELECT nombres||' '||apellidos INTO nombre FROM doctor_v2.personal WHERE id=a.personal_id;
 INSERT INTO doctor_v2.bitacora(actor_id,actor_nombre,tabla,movimiento,nuevo) VALUES(a.personal_id,nombre,'geocerca_autorizaciones','AUTORIZAR_EXCEPCION',to_jsonb(x));
 RETURN jsonb_build_object('id',x.id,'personal_id',p.id,'accion',p_accion,'vence_en',CASE WHEN x.hasta_inicio_jornada THEN NULL ELSE x.vence_en END,'hasta_inicio_jornada',x.hasta_inicio_jornada);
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
 IF p_fecha IS NULL OR extract(isodow FROM p_fecha) NOT IN(6,7) OR p_fecha<hoy OR p_fecha>hoy+14 THEN RAISE EXCEPTION 'Solo sábado o domingo desde hoy y hasta los próximos 14 días';END IF;
 IF p_duracion IS NULL OR p_duracion NOT IN('4_horas','8_horas') THEN RAISE EXCEPTION 'Duración válida: 4_horas u 8_horas';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('doctor_v2.campo:'||p.id,0));
 IF EXISTS(SELECT FROM doctor_v2.jornadas WHERE personal_id=p.id AND fecha=p_fecha AND inicio IS NOT NULL) THEN RAISE EXCEPTION 'No puede cambiarse la duración de una jornada iniciada';END IF;
 INSERT INTO doctor_v2.programacion_fin_semana(usuario_id,fecha,duracion,creado_por)VALUES(p.id,p_fecha,p_duracion,a.usuario_id)
 ON CONFLICT(usuario_id,fecha) DO UPDATE SET duracion=excluded.duracion,creado_por=excluded.creado_por,actualizado_en=clock_timestamp()
 RETURNING to_jsonb(programacion_fin_semana.*) INTO r;RETURN r;
END $function$
;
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
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'nombre',s.nombre,'servicio',s.tipo,'departamento_id',s.departamento_id,'lat',s.latitud,'lng',s.longitud) ORDER BY s.id),'[]') INTO sitios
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
CREATE OR REPLACE FUNCTION public.doctor_apk_estado(p_token text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $f$
DECLARE a record;j doctor_v2.jornadas%ROWTYPE;t doctor_v2.tracking_sesiones%ROWTYPE;h integer;hoy date:=(now() AT TIME ZONE 'America/El_Salvador')::date;
BEGIN SELECT * INTO a FROM doctor_v2.actor_web_p4(p_token);
 SELECT * INTO j FROM doctor_v2.jornadas WHERE personal_id=a.personal_id AND fecha=hoy;
 SELECT * INTO t FROM doctor_v2.tracking_sesiones WHERE personal_id=a.personal_id AND fin IS NULL ORDER BY inicio DESC LIMIT 1;
 h:=doctor_v2.horas_requeridas_v30(a.personal_id,hoy);
 RETURN jsonb_build_object('rol',a.rol,'personal_id',a.personal_id,'jornada',to_jsonb(j),'tracking',to_jsonb(t),'horas_requeridas',h,'puede_finalizar_tiempo',j.inicio IS NOT NULL AND j.fin IS NULL AND(now()-j.inicio>=make_interval(hours=>h) OR j.salida_anticipada_aprobada),'requiere_sitio_fin',NOT(a.rol='supervisor' OR upper(a.personal_id) LIKE 'S00%'),'server_time',now());
END $f$;
NOTIFY pgrst, 'reload schema';
