CREATE OR REPLACE FUNCTION doctor_v2.acciones_permiso(rol text, actor text, personal text, supervisor text, estado text, equipo_valido boolean)
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 SELECT CASE WHEN actor=personal THEN ARRAY[]::text[] WHEN rol IN ('admin','monitoreo') AND estado='PENDIENTE' THEN ARRAY['PREAPROBAR','APROBAR','RECHAZAR'] WHEN rol IN ('admin','monitoreo') AND estado='PREAPROBADO' THEN ARRAY['APROBAR','RECHAZAR'] WHEN rol='supervisor' AND supervisor=actor AND equipo_valido AND estado='PENDIENTE' THEN ARRAY['PREAPROBAR','RECHAZAR'] ELSE ARRAY[]::text[] END;
$function$
;
CREATE OR REPLACE FUNCTION doctor_v2.decidir_permiso(p_clave text, p_folio text, p_decision text, p_motivo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor record; permiso doctor_v2.permisos%ROWTYPE; nuevo_estado text;
BEGIN
 SELECT * INTO actor FROM doctor_v2.contexto_sesion(p_clave,'decidePermission');
 IF NOT FOUND OR actor.rol NOT IN ('admin','supervisor','gerencia','monitoreo') THEN RAISE EXCEPTION 'Sesión sin acceso a aprobación'; END IF;
 SELECT * INTO permiso FROM doctor_v2.permisos p WHERE p.folio=p_folio;
 IF NOT FOUND OR permiso.personal_id=actor.personal_id THEN RAISE EXCEPTION 'No puedes resolver este permiso'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('doctor_v2.campo:'||permiso.personal_id,0));
 SELECT * INTO STRICT permiso FROM doctor_v2.permisos p WHERE p.folio=p_folio FOR UPDATE;
 p_motivo:=btrim(coalesce(p_motivo,''));
 IF length(p_motivo)>2000 OR p_motivo !~ '[^[:space:]]' THEN RAISE EXCEPTION 'Ingresa un motivo válido'; END IF;
 IF actor.rol IN ('admin','monitoreo','supervisor') AND p_decision=ANY(doctor_v2.acciones_permiso(actor.rol,actor.personal_id,permiso.personal_id,permiso.supervisor_id,permiso.estado,EXISTS(SELECT FROM doctor_v2.personal p WHERE p.id=permiso.personal_id AND p.supervisor_id=actor.personal_id))) THEN
  nuevo_estado:=CASE p_decision WHEN 'PREAPROBAR' THEN 'PREAPROBADO' WHEN 'APROBAR' THEN 'APROBADO' WHEN 'RECHAZAR' THEN CASE WHEN actor.rol='supervisor' THEN 'RECHAZADO_SUPERVISOR' ELSE 'RECHAZADO_ADMIN' END END;
 ELSIF actor.rol='gerencia' AND (permiso.estado='PREAPROBADO' OR (permiso.estado='PENDIENTE' AND permiso.supervisor_id IS NULL)) THEN
  nuevo_estado:=CASE p_decision WHEN 'APROBAR' THEN 'APROBADO' WHEN 'RECHAZAR' THEN 'RECHAZADO_ADMIN' END;
 END IF;
 IF nuevo_estado IS NULL THEN RAISE EXCEPTION 'Decisión no permitida para este estado o cuenta'; END IF;
 PERFORM set_config('doctor_v2.actor_id',actor.personal_id,true);
 UPDATE doctor_v2.permisos SET estado=nuevo_estado,resuelto_por=actor.personal_id,resuelto_en=clock_timestamp(),motivo_resolucion=nullif(p_motivo,'') WHERE folio=p_folio;
 RETURN jsonb_build_object('folio',p_folio,'estado',nuevo_estado);
END $function$
;
