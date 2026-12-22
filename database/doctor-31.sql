-- Doctor SV 10.0.0.31. Migración aditiva y reglas de gestión.
BEGIN;
CREATE TABLE IF NOT EXISTS doctor_v2.incidencia_tipificaciones_31 (
 folio text PRIMARY KEY REFERENCES doctor_v2.incidencias(folio), tipo text NOT NULL CHECK(tipo IN ('SIN_INCIDENCIA','AFLUENCIA_ALTA','SE_ESCALA_EL_CASO','SALA_FUNCIONANDO_NORMAL')),
 evento_id bigint NOT NULL REFERENCES doctor_v2.incidencia_eventos_p2(id), creado_en timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE doctor_v2.incidencia_tipificaciones_31 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON doctor_v2.incidencia_tipificaciones_31 FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION doctor_v2.transicion_incidencia_p2(p_clave text, p_folio text, p_accion text, p_texto text, p_solicitud uuid, p_adjunto uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;i doctor_v2.incidencias%ROWTYPE;e doctor_v2.incidencia_eventos_p2%ROWTYPE;m doctor_v2.incidencia_mensajes%ROWTYPE;
 op text:=upper(p_accion);dest text[]:='{}';nuevo text;payload jsonb;gerencia boolean;file doctor_v2.incidencia_mensaje_adjuntos%ROWTYPE;prevflag text;
BEGIN
 SELECT * INTO a FROM doctor_v2.contexto_sesion(p_clave,'incidentUpdate');
 IF NOT FOUND OR a.cambio_obligatorio THEN RAISE EXCEPTION 'Inicia sesión y completa tu acceso';END IF;
 IF p_solicitud IS NULL OR nullif(btrim(p_texto),'') IS NULL OR length(p_texto)>6000 OR op NOT IN('PENDIENTE','SEGUIMIENTO','SOLICITAR_INFO','ACTUALIZAR_VISITADOR','ESCALAR_GERENCIA','RESOLVER_GERENCIA','FINALIZAR','NOTIFICAR_VISITADOR') THEN RAISE EXCEPTION 'Acción, comentario o solicitud inválidos';END IF;
 SELECT * INTO i FROM doctor_v2.incidencias WHERE folio=p_folio FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Incidencia no encontrada';END IF;
 payload:=jsonb_build_object('folio',p_folio,'accion',op,'texto',btrim(p_texto),'adjunto',p_adjunto);
 SELECT * INTO e FROM doctor_v2.incidencia_eventos_p2 WHERE actor_id=a.personal_id AND solicitud=p_solicitud;
 IF FOUND THEN
 IF e.payload<>payload THEN RAISE EXCEPTION 'Solicitud reutilizada con otros datos';END IF;
 RETURN jsonb_build_object('ok',true,'folio',e.folio,'estado',e.estado_nuevo,'evento',e.id,'ID','MSG-'||e.mensaje_id);
 END IF;
 IF i.estado IN('FINALIZADO','FINALIZADA') THEN RAISE EXCEPTION 'La incidencia está finalizada';END IF;
 gerencia:=EXISTS(SELECT FROM doctor_v2.incidencia_escalamientos WHERE folio=i.folio);
 IF op IN('PENDIENTE','SEGUIMIENTO','SOLICITAR_INFO','ESCALAR_GERENCIA','FINALIZAR','NOTIFICAR_VISITADOR') AND a.rol NOT IN('admin','monitoreo') THEN RAISE EXCEPTION 'Acción exclusiva de Admin y Monitor';END IF;
 IF op='ACTUALIZAR_VISITADOR' AND (a.rol NOT IN('visitador','supervisor') OR i.reportado_por<>a.personal_id) THEN RAISE EXCEPTION 'Solo el reportante puede actualizar su incidencia';END IF;
 IF op='RESOLVER_GERENCIA' AND (a.rol NOT IN('gerencia','gerente_incidencias') OR NOT gerencia OR i.estado<>'ESCALADA_GERENCIA' OR (a.rol='gerente_incidencias' AND NOT doctor_v2.alcance_gerente_incidencia(a.personal_id,i.folio))) THEN RAISE EXCEPTION 'Resolución fuera del alcance de Gerencia';END IF;
 IF gerencia AND op IN('PENDIENTE','SEGUIMIENTO','SOLICITAR_INFO','ACTUALIZAR_VISITADOR','ESCALAR_GERENCIA') THEN RAISE EXCEPTION 'La incidencia está en gestión de Gerencia';END IF;
 IF op='FINALIZAR' AND gerencia AND i.estado<>'RESUELTA_GERENCIA' THEN RAISE EXCEPTION 'Gerencia debe resolver antes del cierre';END IF;
 IF p_adjunto IS NOT NULL THEN
 SELECT * INTO file FROM doctor_v2.incidencia_mensaje_adjuntos WHERE solicitud=p_adjunto AND folio=i.folio AND autor_id=a.personal_id AND confirmado_en IS NOT NULL AND mensaje_id IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Adjunto no confirmado o ajeno a esta incidencia';END IF;
 END IF;
 nuevo:=CASE op WHEN 'PENDIENTE' THEN 'PENDIENTE' WHEN 'SEGUIMIENTO' THEN 'EN_SEGUIMIENTO' WHEN 'SOLICITAR_INFO' THEN 'REQUIERE_INFO_VISITADOR'
 WHEN 'ACTUALIZAR_VISITADOR' THEN 'INFO_ACTUALIZADA_VISITADOR' WHEN 'ESCALAR_GERENCIA' THEN 'ESCALADA_GERENCIA'
 WHEN 'RESOLVER_GERENCIA' THEN 'RESUELTA_GERENCIA' WHEN 'NOTIFICAR_VISITADOR' THEN i.estado ELSE 'FINALIZADA' END;
 IF op IN('PENDIENTE','SEGUIMIENTO','SOLICITAR_INFO','NOTIFICAR_VISITADOR') THEN dest:=ARRAY[i.reportado_por];
 ELSIF op IN('ACTUALIZAR_VISITADOR','RESOLVER_GERENCIA') THEN
 SELECT coalesce(array_agg(p.id),'{}') INTO dest FROM doctor_v2.personal p WHERE p.activo AND p.eliminado_en IS NULL AND p.rol IN('admin','monitoreo') AND EXISTS(SELECT FROM doctor_v2.cuentas c WHERE c.personal_id=p.id AND c.activo);
 ELSIF op='ESCALAR_GERENCIA' THEN
 SELECT coalesce(array_agg(p.id),'{}') INTO dest FROM doctor_v2.personal p WHERE p.activo AND p.eliminado_en IS NULL AND(p.id=i.reportado_por OR p.rol='gerencia' OR(p.rol='gerente_incidencias' AND(i.servicio=ANY(p.servicios)))) AND EXISTS(SELECT FROM doctor_v2.cuentas c WHERE c.personal_id=p.id AND c.activo);
 ELSIF op='FINALIZAR' THEN dest:='{}';
 END IF;
 PERFORM set_config('doctor_v2.actor_id',a.personal_id,true);
 PERFORM set_config('doctor_v2.motivo',btrim(p_texto),true);
 prevflag:=current_setting('doctor_v2.transicion_p2',true);
 PERFORM set_config('doctor_v2.transicion_p2','on',true);
 IF op='ESCALAR_GERENCIA' THEN
 INSERT INTO doctor_v2.incidencia_escalamientos(folio,escalado_por,motivo) VALUES(i.folio,a.personal_id,btrim(p_texto));
 END IF;
 INSERT INTO doctor_v2.incidencia_mensajes(folio,autor_id,accion,texto,solicitud,visibilidad)
 VALUES(i.folio,a.personal_id,CASE WHEN op='FINALIZAR' THEN 'FINALIZAR' ELSE 'ACTUALIZAR' END,btrim(p_texto),p_solicitud,
 CASE WHEN op IN('RESOLVER_GERENCIA','ESCALAR_GERENCIA','FINALIZAR') THEN 'INTERNO' ELSE 'CAMPO' END) RETURNING * INTO m;
 IF file.solicitud IS NOT NULL THEN UPDATE doctor_v2.incidencia_mensaje_adjuntos SET mensaje_id=m.id WHERE solicitud=file.solicitud;END IF;
 UPDATE doctor_v2.incidencias SET estado=nuevo,actualizado_por=a.personal_id,actualizado_en=m.creado_en,nota_seguimiento=btrim(p_texto),
 resolucion_publica=resolucion_publica,
 resuelto_publico_en=resuelto_publico_en WHERE folio=i.folio;
 INSERT INTO doctor_v2.incidencia_eventos_p2(folio,actor_id,solicitud,accion,payload,estado_anterior,estado_nuevo,mensaje_id,destinatarios)
 VALUES(i.folio,a.personal_id,p_solicitud,op,payload,i.estado,nuevo,m.id,dest) RETURNING * INTO e;
 INSERT INTO doctor_v2.notificaciones_gestion(destinatario_id,tipo,referencia,creado_en,leido_en)
 SELECT DISTINCT p.id,'ACTUALIZACION',i.folio,e.creado_en,NULL::timestamptz FROM doctor_v2.personal p
 WHERE p.id=ANY(dest) AND p.activo AND p.eliminado_en IS NULL AND EXISTS(SELECT FROM doctor_v2.cuentas c WHERE c.personal_id=p.id AND c.activo)
 ON CONFLICT(destinatario_id,tipo,referencia) DO UPDATE SET creado_en=excluded.creado_en,leido_en=NULL;
 PERFORM set_config('doctor_v2.transicion_p2',coalesce(prevflag,''),true);
 RETURN jsonb_build_object('ok',true,'folio',i.folio,'estado',nuevo,'evento',e.id,'ID','MSG-'||m.id,'storage_path',file.ruta);
END $function$;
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
 WITH puntos AS(
  SELECT v p FROM doctor_v2.tracking_rutas_diarias r CROSS JOIN LATERAL jsonb_array_elements(r.puntos) v WHERE r.usuario_id=p_usuario AND r.fecha=p_fecha
  UNION
  SELECT jsonb_build_object('t',round(extract(epoch FROM pt.capturado_en)::numeric,3),'la',round(pt.latitud::numeric,5),'lo',round(pt.longitud::numeric,5))
  FROM doctor_v2.tracking_sesiones s JOIN doctor_v2.tracking_puntos pt ON pt.sesion_id=s.id
  WHERE s.personal_id=p_usuario AND pt.capturado_en>=p_fecha::timestamp AT TIME ZONE 'America/El_Salvador' AND pt.capturado_en<(p_fecha+1)::timestamp AT TIME ZONE 'America/El_Salvador'
  UNION
 SELECT jsonb_build_object('t',round(extract(epoch FROM v.at)::numeric,3),'la',round((v.gps->>'lat')::numeric,5),'lo',round((v.gps->>'lng')::numeric,5))
 FROM doctor_v2.tracking_sesiones s CROSS JOIN LATERAL (VALUES(s.inicio,s.ubicacion_inicio),(s.fin,s.ubicacion_fin)) v(at,gps)
 WHERE s.personal_id=p_usuario AND v.at>=p_fecha::timestamp AT TIME ZONE 'America/El_Salvador' AND v.at<(p_fecha+1)::timestamp AT TIME ZONE 'America/El_Salvador' AND v.gps->>'lat' IS NOT NULL AND v.gps->>'lng' IS NOT NULL AND coalesce(v.gps->>'sin_nueva_captura_gps','false')<>'true' AND coalesce(v.gps->>'tipo','')<>'CIERRE_ADMINISTRATIVO'
 ) SELECT coalesce(jsonb_agg(p ORDER BY (p->>'t')::numeric,(p->>'la')::numeric,(p->>'lo')::numeric),'[]') INTO conjunto FROM puntos;
 cantidad:=jsonb_array_length(conjunto);
 d:=jsonb_build_object('usuario_id',p_usuario,'fecha',p_fecha,'puntos',conjunto,'numero_puntos',cantidad);
 RETURN jsonb_build_object('sesiones',coalesce((SELECT jsonb_agg(jsonb_build_object('id',s.id,'inicio',s.inicio,'fin',s.fin,'ubicacion_inicio',s.ubicacion_inicio,'ubicacion_fin',s.ubicacion_fin) ORDER BY s.inicio) FROM doctor_v2.tracking_sesiones s WHERE s.personal_id=p_usuario AND s.inicio<(p_fecha+1)::timestamp AT TIME ZONE 'America/El_Salvador' AND coalesce(s.fin,now())>=p_fecha::timestamp AT TIME ZONE 'America/El_Salvador'),'[]'::jsonb),'ruta',d,'unidad_t','unix_segundos','decimales_coordenadas',5,'actual',(SELECT to_jsonb(u) FROM doctor_v2.tracking_ubicacion_actual u WHERE u.usuario_id=p_usuario),'archivo_drive',coalesce((SELECT jsonb_agg(jsonb_build_object('id',b.id,'huella',b.huella,'desde',b.desde,'hasta',b.hasta)) FROM doctor_v2.archivo_drive_lotes b WHERE b.tipo='tracking' AND b.estado='VERIFICADO' AND b.sesiones && ARRAY(SELECT s.id FROM doctor_v2.tracking_sesiones s WHERE s.personal_id=p_usuario) AND (b.desde IS NULL OR b.desde<(p_fecha+1)::timestamp AT TIME ZONE 'America/El_Salvador') AND (b.hasta IS NULL OR b.hasta>=p_fecha::timestamp AT TIME ZONE 'America/El_Salvador')),'[]'::jsonb));
END $function$;
CREATE OR REPLACE FUNCTION public.doctor_finalizar_incidencia_31(p_token text,p_folio text,p_texto text,p_tipo text,p_solicitud uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $f$
DECLARE r jsonb; anterior text;
BEGIN
 IF p_tipo NOT IN ('SIN_INCIDENCIA','AFLUENCIA_ALTA','SE_ESCALA_EL_CASO','SALA_FUNCIONANDO_NORMAL') OR p_tipo IS NULL THEN RAISE EXCEPTION 'Selecciona una tipificación válida'; END IF;
 IF p_token IS NULL OR p_token!~'^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Sesión inválida'; END IF;
 r:=doctor_v2.transicion_incidencia_p2(encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex'),p_folio,'FINALIZAR',p_texto,p_solicitud,NULL);
 INSERT INTO doctor_v2.incidencia_tipificaciones_31(folio,tipo,evento_id) VALUES(p_folio,p_tipo,(r->>'evento')::bigint) ON CONFLICT(folio) DO NOTHING;
 SELECT tipo INTO anterior FROM doctor_v2.incidencia_tipificaciones_31 WHERE folio=p_folio;
 IF anterior IS DISTINCT FROM p_tipo THEN RAISE EXCEPTION 'Solicitud reutilizada con otra tipificación'; END IF;
 RETURN r||jsonb_build_object('tipificacion',p_tipo);
END $f$;
REVOKE ALL ON FUNCTION public.doctor_finalizar_incidencia_31(text,text,text,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.doctor_finalizar_incidencia_31(text,text,text,text,uuid) TO anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.doctor_notificar_visitador_31(p_token text,p_folio text,p_texto text,p_solicitud uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $f$
BEGIN
 IF p_token IS NULL OR p_token!~'^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Sesión inválida'; END IF;
 RETURN doctor_v2.transicion_incidencia_p2(encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex'),p_folio,'NOTIFICAR_VISITADOR',p_texto,p_solicitud,NULL);
END $f$;
REVOKE ALL ON FUNCTION public.doctor_notificar_visitador_31(text,text,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.doctor_notificar_visitador_31(text,text,text,uuid) TO anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION doctor_v2.notificacion_para_persona_46(p_personal text, p_tipo text, p_folio text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE dest text[];
BEGIN
 IF p_tipo='CIERRE' AND p_folio LIKE 'FIN-%' THEN RETURN EXISTS(SELECT FROM doctor_v2.jornadas j WHERE j.id=CASE WHEN p_folio ~ '^FIN-[0-9]{1,18}$' THEN substring(p_folio FROM 5)::bigint END AND j.personal_id=p_personal AND j.fin IS NOT NULL); END IF;
 IF p_tipo='CIERRE' AND p_folio LIKE 'AUT-%' THEN RETURN EXISTS(SELECT FROM doctor_v2.jornadas j JOIN doctor_v2.personal p ON p.id=j.personal_id WHERE j.id=CASE WHEN p_folio ~ '^AUT-[0-9]{1,18}$' THEN substring(p_folio FROM 5)::bigint END AND j.personal_id=p_personal AND j.salida_anticipada_aprobada AND p.activo AND p.eliminado_en IS NULL);END IF;
 IF p_tipo='CIERRE' AND p_folio LIKE 'CIE-%' THEN RETURN EXISTS(SELECT FROM doctor_v2.personal p WHERE p.id=p_personal AND p.rol IN('admin','monitoreo') AND p.activo) AND EXISTS(SELECT FROM doctor_v2.tracking_cierre_solicitudes x WHERE x.id=CASE WHEN p_folio ~ '^CIE-[0-9]{1,18}$' THEN substring(p_folio FROM 5)::bigint END);END IF;
 IF p_tipo IN('ACTUALIZACION','ESCALAMIENTO') THEN
 SELECT destinatarios INTO dest FROM doctor_v2.incidencia_eventos_p2 WHERE folio=p_folio ORDER BY id DESC LIMIT 1;
 IF FOUND THEN RETURN EXISTS(SELECT FROM doctor_v2.personal p JOIN doctor_v2.cuentas c ON c.personal_id=p.id AND c.activo WHERE p.id=p_personal AND p.activo AND p.eliminado_en IS NULL AND p.id=ANY(dest));END IF;
 END IF;
 RETURN doctor_v2.notificacion_para_persona_pre_p2(p_personal,p_tipo,p_folio);
END $function$;
CREATE OR REPLACE FUNCTION doctor_v2.notificacion_visible(p_rol text, p_tipo text, p_folio text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT CASE WHEN p_tipo='ACTUALIZACION' AND EXISTS(SELECT FROM doctor_v2.incidencia_eventos_p2 WHERE folio=p_folio) THEN doctor_v2.notificacion_para_persona_46(current_setting('doctor_v2.notificacion_personal',true),p_tipo,p_folio) WHEN p_tipo='INCIDENCIA' THEN false WHEN p_tipo='CIERRE' THEN doctor_v2.notificacion_para_persona_46(current_setting('doctor_v2.notificacion_personal',true),p_tipo,p_folio) ELSE CASE p_rol
 WHEN 'admin' THEN true
 WHEN 'monitoreo' THEN p_tipo IN ('PERMISO','ACTUALIZACION')
 WHEN 'gerente_incidencias' THEN p_tipo IN ('ESCALAMIENTO','ACTUALIZACION') AND doctor_v2.alcance_gerente_incidencia(current_setting('doctor_v2.notificacion_personal',true),p_folio)
 WHEN 'gerencia' THEN p_tipo IN ('ESCALAMIENTO','ACTUALIZACION') AND EXISTS(SELECT FROM doctor_v2.incidencia_escalamientos e WHERE e.folio=p_folio)
 ELSE p_tipo='PERMISO' OR (p_tipo='ACTUALIZACION' AND (NOT EXISTS(SELECT FROM doctor_v2.incidencia_escalamientos e WHERE e.folio=p_folio) OR EXISTS(SELECT FROM doctor_v2.incidencias i WHERE i.folio=p_folio AND i.estado='FINALIZADO')))
 END END;
$function$;
CREATE OR REPLACE FUNCTION public.doctor_v2_notificaciones_gestion(p_clave text, p_accion text DEFAULT 'listar'::text, p_tipo text DEFAULT NULL::text, p_referencia text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a record; salida jsonb;
begin
 select * into a from doctor_v2.contexto_sesion(p_clave,'notifications');
 if not found or a.rol not in ('admin','monitoreo','gerencia','gerente_incidencias','visitador','supervisor') then raise exception 'Sin acceso a notificaciones de gestión'; end if;
 perform set_config('doctor_v2.notificacion_personal',a.personal_id,true);
 if p_accion='leer' then
  update doctor_v2.notificaciones_gestion set leido_en=coalesce(leido_en,clock_timestamp())
  where destinatario_id=a.personal_id and tipo=p_tipo and referencia=p_referencia;
 elsif p_accion='leerTodas' then
  update doctor_v2.notificaciones_gestion set leido_en=coalesce(leido_en,clock_timestamp()) where destinatario_id=a.personal_id and leido_en is null;
 elsif p_accion<>'listar' then raise exception 'Acción de notificaciones inválida';end if;
 WITH avisos_candidatos AS MATERIALIZED (SELECT n.* FROM doctor_v2.notificaciones_gestion n WHERE n.destinatario_id=a.personal_id AND (n.leido_en IS NULL OR n.leido_en>statement_timestamp()-interval '24 hours')), avisos_visibles AS MATERIALIZED (SELECT n.* FROM avisos_candidatos n WHERE doctor_v2.notificacion_para_persona_46(a.personal_id,n.tipo,n.referencia) AND doctor_v2.notificacion_visible(a.rol,n.tipo,n.referencia))
 select jsonb_build_object('pendientes',(select count(*) from avisos_visibles n where n.destinatario_id=a.personal_id AND true AND (n.leido_en IS NULL OR n.leido_en>clock_timestamp()-interval '24 hours') and n.leido_en is null),
 'rows',coalesce((select jsonb_agg(to_jsonb(x) order by (x.leido_en is null) desc,x.creado_en desc,x.referencia) from (
  select n.destinatario_id,a.cuenta_id as cuenta_destinataria,n.tipo,n.referencia,n.creado_en,n.leido_en,
  case n.tipo when 'CIERRE' then CASE WHEN n.referencia LIKE 'FIN-%' THEN 'Tu jornada y tracking finalizaron' WHEN n.referencia LIKE 'AUT-%' THEN 'Cierre anticipado autorizado' ELSE 'Solicitud de cierre anticipado' END when 'INCIDENCIA' then 'Nueva incidencia' when 'ESCALAMIENTO' then 'Nueva incidencia escalada' when 'ACTUALIZACION' then case when i.estado IN('FINALIZADO','FINALIZADA') then 'Incidencia solventada' when exists(select from doctor_v2.incidencia_mensajes mm where mm.folio=i.folio and mm.autor_rol='gerente_incidencias' and mm.accion='SOLVENTADA' and mm.creado_en=n.creado_en) then 'Solución enviada por Gerente de Incidencias' else 'Actualización de incidencia' end when 'PERMISO' then case when pe.estado='APROBADO' then 'Permiso aprobado' when pe.estado='PREAPROBADO' then 'Permiso preaprobado' when pe.estado like 'RECHAZADO%' then 'Permiso rechazado' else 'Nueva solicitud de permiso' end else 'Nueva solicitud de permiso' end titulo,
  case when n.tipo='CIERRE' AND n.referencia LIKE 'FIN-%' then 'Tu jornada y tracking finalizaron administrativamente.' when n.tipo='CIERRE' AND n.referencia LIKE 'AUT-%' then 'Autorizado para '||au.fecha::text||'. Finaliza tracking y después marca fin de jornada en sitio verificado. Motivo: '||coalesce(au.salida_anticipada_motivo,'') when n.tipo='CIERRE' then cr.motivo when n.tipo<>'PERMISO' then s.nombre else pt.nombre end detalle,
  trim(coalesce(p.nombres,'')||' '||coalesce(p.apellidos,'')) nombre,
  coalesce(i.estado,pe.estado,CASE WHEN au.id IS NOT NULL THEN CASE WHEN au.fin IS NULL THEN 'AUTORIZADO' ELSE 'FINALIZADO' END END,CASE WHEN cr.resuelto_en IS NULL THEN 'PENDIENTE' ELSE 'ATENDIDA' END) estado,cr.sesion_id,coalesce(cr.personal_id,au.personal_id) personal_id,
 (select mm.autor_nombre from doctor_v2.incidencia_mensajes mm where mm.folio=i.folio order by mm.id desc limit 1) ultimo_autor,
 (select m.autor_rol from doctor_v2.incidencia_mensajes m where m.folio=i.folio order by m.id desc limit 1) ultimo_rol
  from avisos_visibles n
  left join doctor_v2.incidencias i on n.tipo in ('INCIDENCIA','ESCALAMIENTO','ACTUALIZACION') and i.folio=n.referencia
  left join doctor_v2.sucursales s on s.id=i.sucursal_id
  left join doctor_v2.permisos pe on n.tipo='PERMISO' and pe.folio=n.referencia
  left join doctor_v2.permiso_tipos pt on pt.codigo=pe.tipo
  left join doctor_v2.tracking_cierre_solicitudes cr on n.tipo='CIERRE' and cr.id=CASE WHEN n.referencia ~ '^CIE-[0-9]{1,18}$' THEN substring(n.referencia FROM 5)::bigint END
  left join doctor_v2.jornadas au on n.tipo='CIERRE' and au.id=CASE WHEN n.referencia ~ '^(AUT|FIN)-[0-9]{1,18}$' THEN substring(n.referencia FROM 5)::bigint END
  left join doctor_v2.personal p on p.id=coalesce(i.reportado_por,pe.personal_id,cr.personal_id,au.personal_id)
  where n.destinatario_id=a.personal_id AND true AND (n.leido_en IS NULL OR n.leido_en>clock_timestamp()-interval '24 hours')
  order by (n.leido_en is null) desc,n.creado_en desc,n.referencia limit 40
 )x),'[]'::jsonb)) into salida;
 return salida;
end;
$function$;
-- Cola de avisos de gestión, con entrega por dispositivo y reintentos.
CREATE TABLE IF NOT EXISTS doctor_v2.avisos_push_31 (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, destinatario text NOT NULL, tipo text NOT NULL, referencia text NOT NULL,
 creado_en timestamptz NOT NULL, UNIQUE(destinatario,tipo,referencia,creado_en)
);
CREATE TABLE IF NOT EXISTS doctor_v2.avisos_dispositivos_31 (
 aviso bigint REFERENCES doctor_v2.avisos_push_31(id) ON DELETE CASCADE, dispositivo text NOT NULL,
 estado text NOT NULL DEFAULT 'PENDIENTE', intentos integer NOT NULL DEFAULT 0,
 siguiente_en timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY(aviso,dispositivo)
);
ALTER TABLE doctor_v2.avisos_push_31 ENABLE ROW LEVEL SECURITY;
ALTER TABLE doctor_v2.avisos_dispositivos_31 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON doctor_v2.avisos_push_31,doctor_v2.avisos_dispositivos_31 FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION doctor_v2.encolar_aviso_31() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $f$
DECLARE v bigint;
BEGIN
 IF NEW.tipo NOT IN('ACTUALIZACION','CIERRE') OR (NEW.tipo='CIERRE' AND NEW.referencia NOT LIKE 'AUT-%' AND NEW.referencia NOT LIKE 'FIN-%') THEN RETURN NULL; END IF;
 INSERT INTO doctor_v2.avisos_push_31(destinatario,tipo,referencia,creado_en) VALUES(NEW.destinatario_id,NEW.tipo,NEW.referencia,NEW.creado_en)
 ON CONFLICT DO NOTHING RETURNING id INTO v;
 IF v IS NULL THEN RETURN NULL; END IF;
 INSERT INTO doctor_v2.avisos_dispositivos_31(aviso,dispositivo)
 SELECT v,d.id FROM doctor_v2.push_dispositivos d JOIN doctor_v2.sesiones s ON s.clave=d.sesion_clave AND s.cuenta_id=d.cuenta_id AND s.expira_en>statement_timestamp()
 JOIN doctor_v2.cuentas c ON c.id=d.cuenta_id AND c.auth_version=s.auth_version AND c.activo AND NOT c.cambio_obligatorio
 WHERE d.personal_id=NEW.destinatario_id ON CONFLICT DO NOTHING;
 RETURN NULL;
END $f$;
DROP TRIGGER IF EXISTS encolar_aviso_31 ON doctor_v2.notificaciones_gestion;
CREATE TRIGGER encolar_aviso_31 AFTER INSERT OR UPDATE OF creado_en ON doctor_v2.notificaciones_gestion FOR EACH ROW EXECUTE FUNCTION doctor_v2.encolar_aviso_31();
CREATE OR REPLACE FUNCTION public.doctor_reclamar_aviso_31() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $f$
DECLARE q doctor_v2.avisos_dispositivos_31%ROWTYPE; e doctor_v2.avisos_push_31%ROWTYPE; d record;
BEGIN
 SELECT * INTO q FROM doctor_v2.avisos_dispositivos_31 WHERE estado IN('PENDIENTE','ENVIANDO') AND siguiente_en<=clock_timestamp() ORDER BY siguiente_en,aviso FOR UPDATE SKIP LOCKED LIMIT 1;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT * INTO e FROM doctor_v2.avisos_push_31 WHERE id=q.aviso;
 SELECT d0.token,c.id cuenta INTO d FROM doctor_v2.push_dispositivos d0 JOIN doctor_v2.sesiones s ON s.clave=d0.sesion_clave AND s.cuenta_id=d0.cuenta_id AND s.expira_en>statement_timestamp()
 JOIN doctor_v2.cuentas c ON c.id=d0.cuenta_id AND c.personal_id=d0.personal_id AND c.auth_version=s.auth_version AND c.activo AND NOT c.cambio_obligatorio
 JOIN doctor_v2.personal p ON p.id=d0.personal_id AND p.activo
 WHERE d0.id=q.dispositivo AND d0.personal_id=e.destinatario;
 IF NOT FOUND OR q.intentos>=8 OR e.creado_en<clock_timestamp()-interval '7 days' THEN
 UPDATE doctor_v2.avisos_dispositivos_31 SET estado='CANCELADO' WHERE aviso=q.aviso AND dispositivo=q.dispositivo; RETURN jsonb_build_object('omitir',true); END IF;
 UPDATE doctor_v2.avisos_dispositivos_31 SET estado='ENVIANDO',intentos=intentos+1,siguiente_en=clock_timestamp()+interval '6 minutes' WHERE aviso=q.aviso AND dispositivo=q.dispositivo;
 RETURN jsonb_build_object('evento',q.aviso,'dispositivo',q.dispositivo,'intento',q.intentos+1,'token',d.token,'cuenta',d.cuenta,'tipo',e.tipo,'referencia',e.referencia);
END $f$;
CREATE OR REPLACE FUNCTION public.doctor_confirmar_aviso_31(p_evento bigint,p_dispositivo text,p_intento integer,p_http integer,p_invalido boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $f$
BEGIN
 UPDATE doctor_v2.avisos_dispositivos_31 SET estado=CASE WHEN p_http BETWEEN 200 AND 299 THEN 'ENVIADO' WHEN p_invalido OR intentos>=8 THEN 'FALLIDO' ELSE 'PENDIENTE' END,
 siguiente_en=clock_timestamp()+make_interval(secs=>least(3600,30*power(2,least(intentos,7)))::integer)
 WHERE aviso=p_evento AND dispositivo=p_dispositivo AND estado='ENVIANDO' AND intentos=p_intento;
 RETURN FOUND;
END $f$;
REVOKE ALL ON FUNCTION public.doctor_reclamar_aviso_31(),public.doctor_confirmar_aviso_31(bigint,text,integer,integer,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.doctor_reclamar_aviso_31(),public.doctor_confirmar_aviso_31(bigint,text,integer,integer,boolean) TO service_role;


-- Filtrar la bandeja de cierre a solicitudes abiertas de visitadores.
CREATE OR REPLACE FUNCTION public.doctor_cierre_gestion(p_token text,p_accion text DEFAULT 'listar',p_personal text DEFAULT NULL,p_fecha date DEFAULT NULL,p_motivo text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $f$
DECLARE r jsonb;
BEGIN
 IF p_token IS NULL OR p_token!~'^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Sesión inválida'; END IF;
 r:=doctor_v2.cierre_gestion_p68(encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex'),p_accion,p_personal,p_fecha,p_motivo);
 IF p_accion='listar' THEN
  r:=jsonb_set(r,'{rows}',coalesce((SELECT jsonb_agg(x ORDER BY x->>'fecha' DESC,x->>'personal_id') FROM jsonb_array_elements(r->'rows') x WHERE x->>'rol'='visitador' AND x->>'solicitud_motivo' IS NOT NULL),'[]'::jsonb));
 END IF;
 RETURN r;
END $f$;
-- El cierre administrativo informa al titular cuando ambos registros han terminado.
CREATE OR REPLACE FUNCTION doctor_v2.notificar_fin_administrativo_31()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $f$
BEGIN
 IF OLD.fin IS NULL AND NEW.fin IS NOT NULL AND current_setting('doctor_v2.cierre_administrativo',true)='confirmado-v68' THEN
 INSERT INTO doctor_v2.notificaciones_gestion(destinatario_id,tipo,referencia,creado_en)
 VALUES(NEW.personal_id,'CIERRE','FIN-'||NEW.id,clock_timestamp())
 ON CONFLICT(destinatario_id,tipo,referencia) DO UPDATE SET creado_en=excluded.creado_en,leido_en=NULL;
 END IF;
 RETURN NULL;
END $f$;
DROP TRIGGER IF EXISTS notificar_fin_administrativo_31 ON doctor_v2.jornadas;
CREATE TRIGGER notificar_fin_administrativo_31 AFTER UPDATE OF fin ON doctor_v2.jornadas FOR EACH ROW EXECUTE FUNCTION doctor_v2.notificar_fin_administrativo_31();

CREATE OR REPLACE FUNCTION doctor_v2.encolar_push_resolucion()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE evento bigint;
BEGIN
 IF current_setting('doctor_v2.transicion_p2',true)='on' THEN RETURN NULL; END IF;
 IF current_user='postgres' AND current_setting('doctor_v2.carga_inicial',true)='confirmada' THEN RETURN NULL; END IF;
 IF NEW.estado IS NOT DISTINCT FROM OLD.estado OR (NEW.estado NOT IN('FINALIZADO','FINALIZADA') OR OLD.estado<>'RESUELTA_GERENCIA') THEN RETURN NULL; END IF;
 INSERT INTO doctor_v2.eventos_resolucion_push(folio,personal_id,estado,actor_id)
 VALUES(NEW.folio,NEW.reportado_por,NEW.estado,NEW.actualizado_por) ON CONFLICT(folio) DO NOTHING RETURNING id INTO evento;
 IF evento IS NULL THEN RETURN NULL;END IF;
 INSERT INTO doctor_v2.push_resoluciones_pendientes(evento_id,dispositivo_id)
 SELECT evento,d.id FROM doctor_v2.push_dispositivos d
 JOIN doctor_v2.sesiones s ON s.clave=d.sesion_clave AND s.expira_en>statement_timestamp()
 JOIN doctor_v2.cuentas c ON c.id=d.cuenta_id AND c.auth_version=s.auth_version AND c.activo AND NOT c.cambio_obligatorio
 JOIN doctor_v2.personal p ON p.id=d.personal_id AND p.activo
 WHERE d.personal_id=NEW.reportado_por ON CONFLICT DO NOTHING;
 RETURN NULL;
END $function$;
COMMIT;

