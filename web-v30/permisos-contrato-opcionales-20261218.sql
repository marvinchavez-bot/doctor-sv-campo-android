CREATE OR REPLACE FUNCTION public.doctor_directo_operar(p_accion text, p_token text, p_datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE clave text;a record;
BEGIN
 IF p_token IS NULL OR p_token!~'^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Inicia sesión';END IF;
 IF jsonb_typeof(p_datos) IS DISTINCT FROM 'object' OR octet_length(p_datos::text)>240000 THEN RAISE EXCEPTION 'Solicitud RPC inválida';END IF;
 clave:=encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex');
 SELECT * INTO a FROM doctor_v2.contexto_sesion(clave,'boot');
 IF NOT FOUND THEN RAISE EXCEPTION 'Sesión vencida';END IF;
 IF a.cambio_obligatorio AND NOT(p_accion='interfaz_datos' AND p_datos->>'p_accion'='boot') THEN RAISE EXCEPTION 'Cambia tu contraseña para continuar';END IF;
 PERFORM set_config('doctor_v2.actor_id',a.personal_id,true);
 IF nullif(p_datos#>>'{p_datos,motivo}','') IS NOT NULL THEN PERFORM set_config('doctor_v2.motivo',left(p_datos#>>'{p_datos,motivo}',2000),true);END IF;
 CASE p_accion
WHEN 'adjunto_incidencia' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_accion','p_folio','p_nombre','p_mime','p_bytes','p_sha256']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_accion' OR p_datos->'p_accion'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_accion';END IF;
IF NOT p_datos ? 'p_folio' OR p_datos->'p_folio'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_folio';END IF;
RETURN to_jsonb(public.doctor_v2_adjunto_incidencia(p_clave=>clave,p_accion=>(p_datos->>'p_accion')::text,p_folio=>(p_datos->>'p_folio')::text,p_nombre=>coalesce((p_datos->>'p_nombre')::text,NULL::text),p_mime=>coalesce((p_datos->>'p_mime')::text,NULL::text),p_bytes=>coalesce((p_datos->>'p_bytes')::integer,NULL::integer),p_sha256=>coalesce((p_datos->>'p_sha256')::text,NULL::text)));
WHEN 'adjunto_mensaje' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_accion','p_folio','p_solicitud','p_nombre','p_mime','p_bytes','p_sha256']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_accion' OR p_datos->'p_accion'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_accion';END IF;
IF NOT p_datos ? 'p_folio' OR p_datos->'p_folio'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_folio';END IF;
RETURN to_jsonb(public.doctor_v2_adjunto_mensaje(p_clave=>clave,p_accion=>(p_datos->>'p_accion')::text,p_folio=>(p_datos->>'p_folio')::text,p_solicitud=>coalesce((p_datos->>'p_solicitud')::uuid,NULL::uuid),p_nombre=>coalesce((p_datos->>'p_nombre')::text,NULL::text),p_mime=>coalesce((p_datos->>'p_mime')::text,NULL::text),p_bytes=>coalesce((p_datos->>'p_bytes')::integer,NULL::integer),p_sha256=>coalesce((p_datos->>'p_sha256')::text,NULL::text)));
WHEN 'adjunto_permiso_qa' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_accion','p_solicitud','p_folio','p_nombre','p_mime','p_bytes','p_sha256']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_accion' OR p_datos->'p_accion'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_accion';END IF;
RETURN to_jsonb(public.doctor_v2_adjunto_permiso_qa(p_clave=>clave,p_accion=>(p_datos->>'p_accion')::text,p_solicitud=>coalesce((p_datos->>'p_solicitud')::uuid,NULL::uuid),p_folio=>coalesce((p_datos->>'p_folio')::text,NULL::text),p_nombre=>coalesce((p_datos->>'p_nombre')::text,NULL::text),p_mime=>coalesce((p_datos->>'p_mime')::text,NULL::text),p_bytes=>coalesce((p_datos->>'p_bytes')::integer,NULL::integer),p_sha256=>coalesce((p_datos->>'p_sha256')::text,NULL::text)));
WHEN 'admin_ruta' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_accion','p_datos']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_accion' OR p_datos->'p_accion'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_accion';END IF;
RETURN to_jsonb(public.doctor_v2_admin_ruta(p_clave=>clave,p_accion=>(p_datos->>'p_accion')::text,p_datos=>coalesce(p_datos->'p_datos','{}'::jsonb)));
WHEN 'alertas_incidentes49' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY[]::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
RETURN to_jsonb(public.doctor_v2_alertas_incidentes49(p_clave=>clave));
WHEN 'ampliacion' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_accion','p_datos']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_accion' OR p_datos->'p_accion'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_accion';END IF;
RETURN to_jsonb(public.doctor_v2_ampliacion(p_clave=>clave,p_accion=>(p_datos->>'p_accion')::text,p_datos=>coalesce(p_datos->'p_datos','{}'::jsonb)));
WHEN 'asignar_ruta' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_solicitud','p_visitador','p_fecha','p_sitios']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_solicitud' OR p_datos->'p_solicitud'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_solicitud';END IF;
IF NOT p_datos ? 'p_visitador' OR p_datos->'p_visitador'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_visitador';END IF;
IF NOT p_datos ? 'p_fecha' OR p_datos->'p_fecha'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_fecha';END IF;
IF NOT p_datos ? 'p_sitios' OR p_datos->'p_sitios'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_sitios';END IF;
RETURN to_jsonb(public.doctor_v2_asignar_ruta(p_clave=>clave,p_solicitud=>(p_datos->>'p_solicitud')::uuid,p_visitador=>(p_datos->>'p_visitador')::text,p_fecha=>(p_datos->>'p_fecha')::date,p_sitios=>CASE WHEN p_datos->'p_sitios' IS NULL OR p_datos->'p_sitios'='null'::jsonb THEN NULL ELSE ARRAY(SELECT jsonb_array_elements_text(p_datos->'p_sitios')) END));
WHEN 'asignar_rutas_periodo' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_solicitud','p_personal','p_fechas','p_sitios']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_solicitud' OR p_datos->'p_solicitud'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_solicitud';END IF;
IF NOT p_datos ? 'p_personal' OR p_datos->'p_personal'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_personal';END IF;
IF NOT p_datos ? 'p_fechas' OR p_datos->'p_fechas'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_fechas';END IF;
IF NOT p_datos ? 'p_sitios' OR p_datos->'p_sitios'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_sitios';END IF;
RETURN to_jsonb(public.doctor_v2_asignar_rutas_periodo(p_clave=>clave,p_solicitud=>(p_datos->>'p_solicitud')::uuid,p_personal=>(p_datos->>'p_personal')::text,p_fechas=>CASE WHEN p_datos->'p_fechas' IS NULL OR p_datos->'p_fechas'='null'::jsonb THEN NULL ELSE ARRAY(SELECT v::date FROM jsonb_array_elements_text(p_datos->'p_fechas') v) END,p_sitios=>CASE WHEN p_datos->'p_sitios' IS NULL OR p_datos->'p_sitios'='null'::jsonb THEN NULL ELSE ARRAY(SELECT jsonb_array_elements_text(p_datos->'p_sitios')) END));
WHEN 'autorizar_geocerca_qa' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_personal','p_accion','p_motivo']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_personal' OR p_datos->'p_personal'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_personal';END IF;
IF NOT p_datos ? 'p_accion' OR p_datos->'p_accion'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_accion';END IF;
IF NOT p_datos ? 'p_motivo' OR p_datos->'p_motivo'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_motivo';END IF;
RETURN to_jsonb(public.doctor_v2_autorizar_geocerca_qa(p_clave=>clave,p_personal=>(p_datos->>'p_personal')::text,p_accion=>(p_datos->>'p_accion')::text,p_motivo=>(p_datos->>'p_motivo')::text));
WHEN 'campo' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_accion','p_solicitud','p_datos']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_accion' OR p_datos->'p_accion'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_accion';END IF;
IF NOT p_datos ? 'p_solicitud' OR p_datos->'p_solicitud'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_solicitud';END IF;
IF NOT p_datos ? 'p_datos' OR p_datos->'p_datos'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_datos';END IF;
RETURN to_jsonb(public.doctor_v2_campo(p_clave=>clave,p_accion=>(p_datos->>'p_accion')::text,p_solicitud=>(p_datos->>'p_solicitud')::uuid,p_datos=>p_datos->'p_datos'));
WHEN 'comprobar_visita' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_sitio','p_gps']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_sitio' OR p_datos->'p_sitio'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_sitio';END IF;
IF NOT p_datos ? 'p_gps' OR p_datos->'p_gps'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_gps';END IF;
RETURN to_jsonb(public.doctor_v2_comprobar_visita(p_clave=>clave,p_sitio=>(p_datos->>'p_sitio')::bigint,p_gps=>p_datos->'p_gps'));
WHEN 'credencial_gps' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_sesion','p_dispositivo','p_huella']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_sesion' OR p_datos->'p_sesion'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_sesion';END IF;
IF NOT p_datos ? 'p_dispositivo' OR p_datos->'p_dispositivo'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_dispositivo';END IF;
IF NOT p_datos ? 'p_huella' OR p_datos->'p_huella'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_huella';END IF;
RETURN to_jsonb(public.doctor_v2_credencial_gps(p_clave=>clave,p_sesion=>(p_datos->>'p_sesion')::bigint,p_dispositivo=>(p_datos->>'p_dispositivo')::text,p_huella=>(p_datos->>'p_huella')::text));
WHEN 'cuentas_admin' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_accion','p_personal','p_password']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_accion' OR p_datos->'p_accion'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_accion';END IF;
RETURN to_jsonb(public.doctor_v2_cuentas_admin(p_clave=>clave,p_accion=>(p_datos->>'p_accion')::text,p_personal=>coalesce((p_datos->>'p_personal')::text,NULL::text),p_digest=>coalesce(CASE WHEN p_datos->>'p_password' IS NULL THEN NULL ELSE doctor_v2.digest_privado_rpc_p1(p_datos->>'p_password') END,NULL::text)));
WHEN 'decidir_permiso' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_folio','p_decision','p_motivo']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_folio' OR p_datos->'p_folio'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_folio';END IF;
IF NOT p_datos ? 'p_decision' OR p_datos->'p_decision'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_decision';END IF;
RETURN to_jsonb(public.doctor_v2_decidir_permiso(p_clave=>clave,p_folio=>(p_datos->>'p_folio')::text,p_decision=>(p_datos->>'p_decision')::text,p_motivo=>coalesce((p_datos->>'p_motivo')::text,NULL::text)));
WHEN 'desvincular_dispositivo_qa' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_personal','p_motivo']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_personal' OR p_datos->'p_personal'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_personal';END IF;
IF NOT p_datos ? 'p_motivo' OR p_datos->'p_motivo'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_motivo';END IF;
RETURN to_jsonb(public.doctor_v2_desvincular_dispositivo_qa(p_clave=>clave,p_personal=>(p_datos->>'p_personal')::text,p_motivo=>(p_datos->>'p_motivo')::text));
WHEN 'escalamiento_incidencia' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_datos']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
RETURN to_jsonb(public.doctor_v2_escalamiento_incidencia(p_clave=>clave,p_datos=>coalesce(p_datos->'p_datos','{}'::jsonb)));
WHEN 'estado_campo' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY[]::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
RETURN to_jsonb(public.doctor_v2_estado_campo(p_clave=>clave));
WHEN 'historial_personal' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_datos']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
RETURN to_jsonb(public.doctor_v2_historial_personal(p_clave=>clave,p_datos=>coalesce(p_datos->'p_datos','{}'::jsonb)));
WHEN 'incidente_interfaz' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_accion','p_datos']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_accion' OR p_datos->'p_accion'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_accion';END IF;
IF NOT p_datos ? 'p_datos' OR p_datos->'p_datos'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_datos';END IF;
RETURN to_jsonb(public.doctor_v2_incidente_interfaz(p_clave=>clave,p_accion=>(p_datos->>'p_accion')::text,p_datos=>p_datos->'p_datos'));
WHEN 'interfaz_datos' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_accion','p_datos']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_accion' OR p_datos->'p_accion'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_accion';END IF;
RETURN to_jsonb(public.doctor_v2_interfaz_datos(p_clave=>clave,p_accion=>(p_datos->>'p_accion')::text,p_datos=>coalesce(p_datos->'p_datos','{}'::jsonb)));
WHEN 'logs' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_accion','p_datos']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_accion' OR p_datos->'p_accion'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_accion';END IF;
RETURN to_jsonb(public.doctor_v2_logs(p_clave=>clave,p_accion=>(p_datos->>'p_accion')::text,p_datos=>coalesce(p_datos->'p_datos','{}'::jsonb)));
WHEN 'mapa_campo50' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_datos']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
RETURN to_jsonb(public.doctor_v2_mapa_campo50(p_clave=>clave,p_datos=>coalesce(p_datos->'p_datos','{}'::jsonb)));
WHEN 'mesa_incidencias' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_accion','p_folio','p_estado','p_nota']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_accion' OR p_datos->'p_accion'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_accion';END IF;
RETURN to_jsonb(public.doctor_v2_mesa_incidencias(p_clave=>clave,p_accion=>(p_datos->>'p_accion')::text,p_folio=>coalesce((p_datos->>'p_folio')::text,NULL::text),p_estado=>coalesce((p_datos->>'p_estado')::text,NULL::text),p_nota=>coalesce((p_datos->>'p_nota')::text,NULL::text)));
WHEN 'mis_avisos' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_accion','p_id']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_accion' OR p_datos->'p_accion'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_accion';END IF;
RETURN to_jsonb(public.doctor_v2_mis_avisos(p_clave=>clave,p_accion=>(p_datos->>'p_accion')::text,p_id=>coalesce((p_datos->>'p_id')::bigint,NULL::bigint)));
WHEN 'mis_rutas' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY[]::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
RETURN to_jsonb(public.doctor_v2_mis_rutas(p_clave=>clave));
WHEN 'notificaciones_gestion' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_accion','p_tipo','p_referencia']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
RETURN to_jsonb(public.doctor_v2_notificaciones_gestion(p_clave=>clave,p_accion=>coalesce((p_datos->>'p_accion')::text,'listar'::text),p_tipo=>coalesce((p_datos->>'p_tipo')::text,NULL::text),p_referencia=>coalesce((p_datos->>'p_referencia')::text,NULL::text)));
WHEN 'opciones_ruta' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY[]::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
RETURN to_jsonb(public.doctor_v2_opciones_ruta(p_clave=>clave));
WHEN 'panel_campo' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY[]::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
RETURN to_jsonb(public.doctor_v2_panel_campo(p_clave=>clave));
WHEN 'panel_permisos' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY[]::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
RETURN to_jsonb(public.doctor_v2_panel_permisos(p_clave=>clave));
WHEN 'papelera_admin' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_datos']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_datos' OR p_datos->'p_datos'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_datos';END IF;
RETURN to_jsonb(public.doctor_v2_papelera_admin(p_clave=>clave,p_datos=>p_datos->'p_datos'));
WHEN 'permiso_vigente' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY[]::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
RETURN to_jsonb(public.doctor_v2_permiso_vigente(p_clave=>clave));
WHEN 'permisos_calculo49' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_accion','p_datos']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_accion' OR p_datos->'p_accion'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_accion';END IF;
RETURN to_jsonb(public.doctor_v2_permisos_calculo49(p_clave=>clave,p_accion=>(p_datos->>'p_accion')::text,p_datos=>coalesce(p_datos->'p_datos','{}'::jsonb)));
WHEN 'permisos_gestion' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_datos']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
RETURN to_jsonb(public.doctor_v2_permisos_gestion(p_clave=>clave,p_datos=>coalesce(p_datos->'p_datos','{}'::jsonb)));
WHEN 'planificador' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_accion','p_datos']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_accion' OR p_datos->'p_accion'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_accion';END IF;
RETURN to_jsonb(public.doctor_v2_planificador(p_clave=>clave,p_accion=>(p_datos->>'p_accion')::text,p_datos=>coalesce(p_datos->'p_datos','{}'::jsonb)));
WHEN 'portal' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_accion','p_datos']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_accion' OR p_datos->'p_accion'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_accion';END IF;
RETURN to_jsonb(public.doctor_v2_portal(p_clave=>clave,p_accion=>(p_datos->>'p_accion')::text,p_datos=>coalesce(p_datos->'p_datos','{}'::jsonb)));
WHEN 'previsualizar_permiso' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_codigo','p_inicio','p_fin','p_evento','p_desde','p_hasta','p_horas']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_codigo' OR p_datos->'p_codigo'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_codigo';END IF;
IF NOT p_datos ? 'p_inicio' OR p_datos->'p_inicio'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_inicio';END IF;
IF NOT p_datos ? 'p_fin' OR p_datos->'p_fin'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_fin';END IF;
RETURN to_jsonb(public.doctor_v2_previsualizar_permiso(p_clave=>clave,p_codigo=>(p_datos->>'p_codigo')::text,p_inicio=>(p_datos->>'p_inicio')::date,p_fin=>(p_datos->>'p_fin')::date,p_evento=>coalesce((p_datos->>'p_evento')::date,NULL::date),p_desde=>coalesce((p_datos->>'p_desde')::time without time zone,NULL::time without time zone),p_hasta=>coalesce((p_datos->>'p_hasta')::time without time zone,NULL::time without time zone),p_horas=>coalesce((p_datos->>'p_horas')::numeric,NULL::numeric)));
WHEN 'radiologia' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_accion','p_datos']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_accion' OR p_datos->'p_accion'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_accion';END IF;
RETURN to_jsonb(public.doctor_v2_radiologia(p_clave=>clave,p_accion=>(p_datos->>'p_accion')::text,p_datos=>coalesce(p_datos->'p_datos','{}'::jsonb)));
WHEN 'recorrido_personal' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_personal','p_fecha','p_pagina']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_personal' OR p_datos->'p_personal'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_personal';END IF;
IF NOT p_datos ? 'p_fecha' OR p_datos->'p_fecha'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_fecha';END IF;
RETURN to_jsonb(public.doctor_v2_recorrido_personal(p_clave=>clave,p_personal=>(p_datos->>'p_personal')::text,p_fecha=>(p_datos->>'p_fecha')::date,p_pagina=>coalesce((p_datos->>'p_pagina')::integer,0)));
WHEN 'registrar_push' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_accion','p_token']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_accion' OR p_datos->'p_accion'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_accion';END IF;
IF NOT p_datos ? 'p_token' OR p_datos->'p_token'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_token';END IF;
RETURN to_jsonb(public.doctor_v2_registrar_push(p_clave=>clave,p_accion=>(p_datos->>'p_accion')::text,p_token=>(p_datos->>'p_token')::text));
WHEN 'registrar_visita' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_solicitud','p_sitio','p_gps','p_nota']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_solicitud' OR p_datos->'p_solicitud'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_solicitud';END IF;
IF NOT p_datos ? 'p_sitio' OR p_datos->'p_sitio'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_sitio';END IF;
IF NOT p_datos ? 'p_gps' OR p_datos->'p_gps'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_gps';END IF;
RETURN to_jsonb(public.doctor_v2_registrar_visita(p_clave=>clave,p_solicitud=>(p_datos->>'p_solicitud')::uuid,p_sitio=>(p_datos->>'p_sitio')::bigint,p_gps=>p_datos->'p_gps',p_nota=>coalesce((p_datos->>'p_nota')::text,NULL::text)));
WHEN 'reportar_incidencia' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_solicitud','p_sucursal','p_motivo','p_formulario']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_solicitud' OR p_datos->'p_solicitud'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_solicitud';END IF;
IF NOT p_datos ? 'p_sucursal' OR p_datos->'p_sucursal'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_sucursal';END IF;
IF NOT p_datos ? 'p_motivo' OR p_datos->'p_motivo'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_motivo';END IF;
IF NOT p_datos ? 'p_formulario' OR p_datos->'p_formulario'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_formulario';END IF;
RETURN to_jsonb(public.doctor_v2_reportar_incidencia(p_clave=>clave,p_solicitud=>(p_datos->>'p_solicitud')::uuid,p_sucursal=>(p_datos->>'p_sucursal')::text,p_motivo=>(p_datos->>'p_motivo')::text,p_formulario=>p_datos->'p_formulario'));
WHEN 'resumen_incidencias_qa' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_datos']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
RETURN to_jsonb(public.doctor_v2_resumen_incidencias_qa(p_clave=>clave,p_datos=>coalesce(p_datos->'p_datos','{}'::jsonb)));
WHEN 'resumen_jornadas' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_datos']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
RETURN to_jsonb(public.doctor_v2_resumen_jornadas(p_clave=>clave,p_datos=>coalesce(p_datos->'p_datos','{}'::jsonb)));
WHEN 'revocar_envio' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_solicitud']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_solicitud' OR p_datos->'p_solicitud'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_solicitud';END IF;
RETURN to_jsonb(public.doctor_v2_revocar_envio(p_clave=>clave,p_solicitud=>(p_datos->>'p_solicitud')::uuid));
WHEN 'rutas_version' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY[]::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
RETURN to_jsonb(public.doctor_v2_rutas_version(p_clave=>clave));
WHEN 'sitios_incidencia' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY[]::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
RETURN to_jsonb(public.doctor_v2_sitios_incidencia(p_clave=>clave));
WHEN 'solicitar_cierre_tracking' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_motivo']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_motivo' OR p_datos->'p_motivo'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_motivo';END IF;
RETURN to_jsonb(public.doctor_v2_solicitar_cierre_tracking(p_clave=>clave,p_motivo=>(p_datos->>'p_motivo')::text));
WHEN 'solicitar_permiso' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_solicitud','p_codigo','p_inicio','p_fin','p_evento','p_desde','p_hasta','p_horas']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_solicitud' OR p_datos->'p_solicitud'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_solicitud';END IF;
IF NOT p_datos ? 'p_codigo' OR p_datos->'p_codigo'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_codigo';END IF;
IF NOT p_datos ? 'p_inicio' OR p_datos->'p_inicio'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_inicio';END IF;
IF NOT p_datos ? 'p_fin' OR p_datos->'p_fin'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_fin';END IF;
RETURN to_jsonb(public.doctor_v2_solicitar_permiso(p_clave=>clave,p_solicitud=>(p_datos->>'p_solicitud')::uuid,p_codigo=>(p_datos->>'p_codigo')::text,p_inicio=>(p_datos->>'p_inicio')::date,p_fin=>(p_datos->>'p_fin')::date,p_evento=>coalesce((p_datos->>'p_evento')::date,NULL::date),p_desde=>coalesce((p_datos->>'p_desde')::time without time zone,NULL::time without time zone),p_hasta=>coalesce((p_datos->>'p_hasta')::time without time zone,NULL::time without time zone),p_horas=>coalesce((p_datos->>'p_horas')::numeric,NULL::numeric)));
WHEN 'solicitar_permiso_comentado' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_solicitud','p_codigo','p_inicio','p_fin','p_evento','p_desde','p_hasta','p_horas','p_observaciones']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_solicitud' OR p_datos->'p_solicitud'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_solicitud';END IF;
IF NOT p_datos ? 'p_codigo' OR p_datos->'p_codigo'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_codigo';END IF;
IF NOT p_datos ? 'p_inicio' OR p_datos->'p_inicio'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_inicio';END IF;
IF NOT p_datos ? 'p_fin' OR p_datos->'p_fin'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_fin';END IF;
-- p_evento admite NULL: el cálculo SQL aplica la regla del tipo de permiso.
-- p_desde admite NULL: el cálculo SQL aplica la regla del tipo de permiso.
-- p_hasta admite NULL: el cálculo SQL aplica la regla del tipo de permiso.
-- p_horas admite NULL: el cálculo SQL aplica la regla del tipo de permiso.
IF NOT p_datos ? 'p_observaciones' OR p_datos->'p_observaciones'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_observaciones';END IF;
RETURN to_jsonb(public.doctor_v2_solicitar_permiso_comentado(p_clave=>clave,p_solicitud=>(p_datos->>'p_solicitud')::uuid,p_codigo=>(p_datos->>'p_codigo')::text,p_inicio=>(p_datos->>'p_inicio')::date,p_fin=>(p_datos->>'p_fin')::date,p_evento=>(p_datos->>'p_evento')::date,p_desde=>(p_datos->>'p_desde')::time without time zone,p_hasta=>(p_datos->>'p_hasta')::time without time zone,p_horas=>(p_datos->>'p_horas')::numeric,p_observaciones=>(p_datos->>'p_observaciones')::text));
WHEN 'toma_incidencia' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_accion','p_folio']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_accion' OR p_datos->'p_accion'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_accion';END IF;
RETURN to_jsonb(public.doctor_v2_toma_incidencia(p_clave=>clave,p_accion=>(p_datos->>'p_accion')::text,p_folio=>coalesce((p_datos->>'p_folio')::text,NULL::text)));
WHEN 'tracking_admin' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_datos']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
RETURN to_jsonb(public.doctor_v2_tracking_admin(p_clave=>clave,p_datos=>coalesce(p_datos->'p_datos','{}'::jsonb)));
WHEN 'ubicacion_estado_qa' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_gps']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_gps' OR p_datos->'p_gps'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_gps';END IF;
RETURN to_jsonb(public.doctor_v2_ubicacion_estado_qa(p_clave=>clave,p_gps=>p_datos->'p_gps'));
WHEN 'vincular_apk' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_dispositivo']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_dispositivo' OR p_datos->'p_dispositivo'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_dispositivo';END IF;
RETURN to_jsonb(public.doctor_v2_vincular_apk(p_clave=>clave,p_dispositivo=>(p_datos->>'p_dispositivo')::text));
WHEN 'zonas_admin' THEN
 IF EXISTS(SELECT FROM jsonb_object_keys(p_datos) k WHERE k<>ALL(ARRAY['p_accion','p_supervisor','p_departamento','p_sitios']::text[])) THEN RAISE EXCEPTION 'Parámetro fuera del contrato RPC';END IF;
IF NOT p_datos ? 'p_accion' OR p_datos->'p_accion'='null'::jsonb THEN RAISE EXCEPTION 'Falta el parámetro p_accion';END IF;
RETURN to_jsonb(public.doctor_v2_zonas_admin(p_clave=>clave,p_accion=>(p_datos->>'p_accion')::text,p_supervisor=>coalesce((p_datos->>'p_supervisor')::text,NULL::text),p_departamento=>coalesce((p_datos->>'p_departamento')::text,NULL::text),p_sitios=>coalesce(CASE WHEN p_datos->'p_sitios' IS NULL OR p_datos->'p_sitios'='null'::jsonb THEN NULL ELSE ARRAY(SELECT jsonb_array_elements_text(p_datos->'p_sitios')) END,NULL::text[])));
ELSE RAISE EXCEPTION 'Acción RPC no permitida';END CASE;
END $function$
