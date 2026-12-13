-- Compatibilidad con la pantalla de logs de APK anteriores.
CREATE OR REPLACE FUNCTION public.doctor_web_auditoria(p_token text,op text,desde text,hasta text,tipo text,q text,modulo text,page integer)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $f$
DECLARE a record;r jsonb;d date:=coalesce(nullif(desde,'')::date,(now() AT TIME ZONE 'America/El_Salvador')::date-7);h date:=coalesce(nullif(hasta,'')::date,(now() AT TIME ZONE 'America/El_Salvador')::date);rows jsonb;n integer;pagina integer:=greatest(0,coalesce(page,0));
BEGIN
 SELECT * INTO a FROM doctor_v2.actor_web_p4(p_token);IF a.rol IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Solo Admin consulta auditoría';END IF;
 IF op IS DISTINCT FROM 'listar' OR h<d OR h-d>366 OR length(coalesce(q,''))>120 THEN RAISE EXCEPTION 'Filtros inválidos';END IF;
 SELECT count(*) INTO n FROM doctor_v2.logs_auditoria l WHERE l.fecha BETWEEN d AND h AND coalesce(tipo,'todos')<>'errores' AND(nullif(modulo,'') IS NULL OR l.apartado=modulo) AND(nullif(q,'') IS NULL OR concat_ws(' ',l.visitador_id,l.visitador_nombre,l.admin_nombre,l.motivo) ILIKE '%'||q||'%');
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',numero_log,'tipo','actividad','fecha',(fecha+hora) AT TIME ZONE 'America/El_Salvador','actor_nombre',coalesce(admin_nombre,visitador_nombre),'actor_id',coalesce(admin_id,visitador_id),'modulo',apartado,'codigo',apartado,'mensaje',motivo,'veces',1) ORDER BY numero_log DESC),'[]') INTO rows FROM(
 SELECT l.* FROM doctor_v2.logs_auditoria l WHERE l.fecha BETWEEN d AND h AND coalesce(tipo,'todos')<>'errores' AND(nullif(modulo,'') IS NULL OR l.apartado=modulo) AND(nullif(q,'') IS NULL OR concat_ws(' ',l.visitador_id,l.visitador_nombre,l.admin_nombre,l.motivo) ILIKE '%'||q||'%') ORDER BY l.numero_log DESC OFFSET pagina*50 LIMIT 50)x;
 RETURN jsonb_build_object('rows',rows,'total',n,'actividad',n,'errores',0,'modulos',jsonb_build_array('MARCACION_JORNADA','PERMISO_RRHH','INCIDENCIA_TICKET','LOGIN','TRACKING'),'page',pagina,'limit',50,'desde',d,'hasta',h,'servidor_en',now());
END $f$;
CREATE OR REPLACE FUNCTION public.doctor_web_auditoria(p_token text,op text,tipo text,id text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $f$
DECLARE a record;l doctor_v2.logs_auditoria%ROWTYPE;
BEGIN
 SELECT * INTO a FROM doctor_v2.actor_web_p4(p_token);IF a.rol IS DISTINCT FROM 'admin' OR op IS DISTINCT FROM 'detalle' OR id!~'^[0-9]+$' THEN RAISE EXCEPTION 'Consulta no autorizada';END IF;
 SELECT * INTO l FROM doctor_v2.logs_auditoria WHERE numero_log=id::bigint;IF NOT FOUND THEN RAISE EXCEPTION 'Log no disponible en Supabase; consulta el historial archivado';END IF;
 RETURN jsonb_build_object('tipo','actividad','registro',jsonb_build_object('actor_nombre',coalesce(l.admin_nombre,l.visitador_nombre),'actor_id',coalesce(l.admin_id,l.visitador_id),'ocurrido_en',(l.fecha+l.hora) AT TIME ZONE 'America/El_Salvador','tabla',l.apartado,'anterior',l.datos_anteriores,'nuevo',l.datos_nuevos));
END $f$;
REVOKE ALL ON FUNCTION public.doctor_web_auditoria(text,text,text,text,text,text,text,integer),public.doctor_web_auditoria(text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.doctor_web_auditoria(text,text,text,text,text,text,text,integer),public.doctor_web_auditoria(text,text,text,text) TO anon,authenticated;
-- El botón de versiones anteriores deja de anunciar un cierre cuando solo autorizó.
CREATE OR REPLACE FUNCTION public.doctor_v2_tracking_admin(p_clave text,p_datos jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $f$
DECLARE a record;t doctor_v2.tracking_sesiones%ROWTYPE;r jsonb;
BEGIN
 SELECT * INTO a FROM doctor_v2.contexto_sesion(p_clave,'boot');IF NOT FOUND OR a.cambio_obligatorio OR a.rol NOT IN('admin','monitoreo') THEN RAISE EXCEPTION 'Solo Admin y Monitoreo pueden gestionar cierres';END IF;
 IF coalesce(p_datos->>'accion','panel')='panel' THEN
  r:=doctor_v2.cierre_gestion_p68(p_clave,'listar');
  RETURN coalesce((SELECT jsonb_agg(x||jsonb_build_object('id',x->'tracking_id','tracking_abierto',true,'jornada_abierta',x->>'jornada_id' IS NOT NULL,'solicitud_cierre',CASE WHEN x->>'solicitud_motivo' IS NOT NULL THEN jsonb_build_object('motivo',x->>'solicitud_motivo') END)) FROM jsonb_array_elements(r->'rows')x WHERE x->>'tracking_id' IS NOT NULL),'[]');
 END IF;
 IF coalesce(p_datos->>'sesion','')!~'^[0-9]+$' OR p_datos->>'accion' NOT IN('cerrar','aprobar') THEN RAISE EXCEPTION 'Solicitud inválida';END IF;
 SELECT * INTO t FROM doctor_v2.tracking_sesiones WHERE id=(p_datos->>'sesion')::bigint;IF NOT FOUND THEN RAISE EXCEPTION 'Tracking no disponible';END IF;
 RETURN doctor_v2.cierre_gestion_p68(p_clave,CASE WHEN p_datos->>'accion'='aprobar' THEN 'autorizar' ELSE 'finalizar' END,t.personal_id,(t.inicio AT TIME ZONE 'America/El_Salvador')::date,p_datos->>'motivo');
END $f$;
NOTIFY pgrst,'reload schema';
