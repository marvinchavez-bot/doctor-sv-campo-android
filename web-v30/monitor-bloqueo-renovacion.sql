CREATE OR REPLACE FUNCTION doctor_v2.gestionar_toma(p_clave text, p_accion text, p_folio text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record; actual doctor_v2.incidencia_tomas%ROWTYPE; estado text; nombre text; resultado jsonb;
BEGIN
 SELECT * INTO a FROM doctor_v2.contexto_sesion(p_clave,'incidentDetail');IF NOT FOUND OR a.rol<>'monitoreo' THEN RAISE EXCEPTION 'Esta toma de incidencias es exclusiva de Monitoreo';END IF;
 IF p_accion='listar' THEN
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('folio',t.folio,'nombre',p.nombres||' '||p.apellidos,'propia',t.sesion_clave=p_clave,'vence',t.vence_en)) FROM doctor_v2.incidencia_tomas t JOIN doctor_v2.personal p ON p.id=t.personal_id JOIN doctor_v2.sesiones s ON s.clave=t.sesion_clave JOIN doctor_v2.cuentas c ON c.id=s.cuenta_id AND c.auth_version=s.auth_version AND c.activo JOIN doctor_v2.incidencias i ON i.folio=t.folio AND i.estado='PENDIENTE' WHERE t.vence_en>clock_timestamp() AND s.expira_en>clock_timestamp()),'[]');
 END IF;
 IF p_accion NOT IN ('tomar','renovar','liberar') OR p_folio IS NULL THEN RAISE EXCEPTION 'Acción de toma inválida';END IF;
 SELECT i.estado INTO estado FROM doctor_v2.incidencias i WHERE i.folio=p_folio FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Incidencia no encontrada';END IF;
 IF p_accion='liberar' THEN DELETE FROM doctor_v2.incidencia_tomas WHERE folio=p_folio AND sesion_clave=p_clave;RETURN jsonb_build_object('liberada',FOUND);END IF;
 IF estado<>'PENDIENTE' THEN RETURN jsonb_build_object('adquirida',true,'requiereToma',false);END IF;
 SELECT t.* INTO actual FROM doctor_v2.incidencia_tomas t JOIN doctor_v2.sesiones s ON s.clave=t.sesion_clave JOIN doctor_v2.cuentas c ON c.id=s.cuenta_id AND c.auth_version=s.auth_version AND c.activo WHERE t.folio=p_folio AND t.vence_en>clock_timestamp() AND s.expira_en>clock_timestamp();
 IF FOUND AND actual.sesion_clave<>p_clave THEN
  SELECT p.nombres||' '||p.apellidos INTO nombre FROM doctor_v2.personal p WHERE p.id=actual.personal_id;
  RETURN jsonb_build_object('adquirida',false,'nombre',nombre,'vence',actual.vence_en);
 END IF;
 IF p_accion='renovar' AND (actual.sesion_clave IS NULL OR actual.sesion_clave<>p_clave) THEN RETURN jsonb_build_object('adquirida',false,'nombre','otra sesión o toma vencida');END IF;
 INSERT INTO doctor_v2.incidencia_tomas(folio,sesion_clave,personal_id,vence_en)VALUES(p_folio,p_clave,a.personal_id,clock_timestamp()+interval '180 seconds') ON CONFLICT(folio) DO UPDATE SET sesion_clave=EXCLUDED.sesion_clave,personal_id=EXCLUDED.personal_id,tomada_en=CASE WHEN doctor_v2.incidencia_tomas.sesion_clave=EXCLUDED.sesion_clave THEN doctor_v2.incidencia_tomas.tomada_en ELSE clock_timestamp() END,vence_en=EXCLUDED.vence_en;
 IF actual.sesion_clave IS DISTINCT FROM p_clave THEN
  SELECT p.nombres||' '||p.apellidos INTO nombre FROM doctor_v2.personal p WHERE p.id=a.personal_id;
  INSERT INTO doctor_v2.bitacora(actor_id,actor_nombre,tabla,movimiento,nuevo)VALUES(a.personal_id,nombre,'incidencia_tomas','TOMAR_INCIDENCIA_NUEVA',jsonb_build_object('folio',p_folio));
 END IF;
 RETURN jsonb_build_object('adquirida',true,'requiereToma',true,'vence',clock_timestamp()+interval '180 seconds');
END $function$

