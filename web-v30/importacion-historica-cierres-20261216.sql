CREATE OR REPLACE FUNCTION doctor_v2.cierre_gestion_p68(p_clave text, p_accion text DEFAULT 'listar'::text, p_personal text DEFAULT NULL::text, p_fecha date DEFAULT NULL::date, p_motivo text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;j doctor_v2.jornadas%ROWTYPE;antes jsonb;g jsonb;ahora timestamptz:=clock_timestamp();dia date:=coalesce(p_fecha,(now() AT TIME ZONE 'America/El_Salvador')::date);pid text:=upper(btrim(p_personal));n integer;outcome jsonb;
BEGIN
 SELECT * INTO a FROM doctor_v2.contexto_sesion(p_clave,'boot');
 IF NOT FOUND OR a.cambio_obligatorio OR a.rol NOT IN('admin','monitoreo') THEN RAISE EXCEPTION 'Cierre anticipado exclusivo de Admin y Monitoreo';END IF;
 IF p_accion='listar' THEN
  SELECT jsonb_build_object('rows',coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.fecha DESC,x.personal_id),'[]'),'server_time',ahora) INTO outcome FROM(
   WITH abiertos AS(SELECT personal_id,fecha FROM doctor_v2.jornadas WHERE inicio IS NOT NULL AND fin IS NULL AND NOT(ubicaciones ? '_excel_20261216' AND fecha<(now() AT TIME ZONE 'America/El_Salvador')::date) UNION SELECT personal_id,(inicio AT TIME ZONE 'America/El_Salvador')::date FROM doctor_v2.tracking_sesiones WHERE fin IS NULL)
   SELECT p.id personal_id,concat_ws(' ',p.nombres,p.apellidos) nombre,p.rol,d.fecha,jd.id jornada_id,jd.inicio,jd.salida_anticipada_aprobada,
   (SELECT min(t.id) FROM doctor_v2.tracking_sesiones t WHERE t.personal_id=p.id AND (t.inicio AT TIME ZONE 'America/El_Salvador')::date=d.fecha AND t.fin IS NULL) tracking_id,
   (SELECT r.motivo FROM doctor_v2.tracking_cierre_solicitudes r JOIN doctor_v2.tracking_sesiones t ON t.id=r.sesion_id WHERE t.personal_id=p.id AND (t.inicio AT TIME ZONE 'America/El_Salvador')::date=d.fecha AND r.resuelto_en IS NULL ORDER BY r.creado_en DESC LIMIT 1) solicitud_motivo
   FROM abiertos d JOIN doctor_v2.personal p ON p.id=d.personal_id LEFT JOIN doctor_v2.jornadas jd ON jd.personal_id=d.personal_id AND jd.fecha=d.fecha ORDER BY d.fecha DESC,p.id LIMIT 300)x;
  RETURN outcome;
 END IF;
 IF p_accion NOT IN('autorizar','finalizar') OR pid IS NULL OR length(btrim(coalesce(p_motivo,''))) NOT BETWEEN 10 AND 1500 THEN RAISE EXCEPTION 'Persona, acción y motivo de 10 a 1500 caracteres son obligatorios';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('doctor_v2.campo:'||pid,0));
 SELECT * INTO j FROM doctor_v2.jornadas WHERE personal_id=pid AND fecha=dia FOR UPDATE;
 PERFORM set_config('doctor_v2.actor_id',a.personal_id,true);PERFORM set_config('doctor_v2.motivo',btrim(p_motivo),true);PERFORM set_config('doctor_v2.motivo_cierre_tracking',btrim(p_motivo),true);
 IF p_accion='autorizar' THEN
  IF j.id IS NULL OR j.fin IS NOT NULL THEN RAISE EXCEPTION 'No hay jornada abierta que autorizar';END IF;
  UPDATE doctor_v2.jornadas SET salida_anticipada_aprobada=true,salida_anticipada_admin_id=a.personal_id,salida_anticipada_aprobada_en=ahora,salida_anticipada_motivo=btrim(p_motivo) WHERE id=j.id;
  RETURN jsonb_build_object('ok',true,'autorizado',true,'requiere_marcacion_titular',true,'mensaje','Autorizado: el titular debe finalizar según las reglas GPS de su rol');
 END IF;
 IF (j.id IS NULL OR j.fin IS NOT NULL) AND NOT EXISTS(SELECT FROM doctor_v2.tracking_sesiones WHERE personal_id=pid AND (inicio AT TIME ZONE 'America/El_Salvador')::date=dia AND fin IS NULL) THEN RETURN jsonb_build_object('ok',true,'finalizado',true,'ya_finalizado',true);END IF;
 SELECT jsonb_build_object('jornada',to_jsonb(j),'tracking',(SELECT jsonb_agg(to_jsonb(t)) FROM doctor_v2.tracking_sesiones t WHERE personal_id=pid AND (inicio AT TIME ZONE 'America/El_Salvador')::date=dia AND fin IS NULL)) INTO antes;
 SELECT jsonb_build_object('lat',u.latitud,'lng',u.longitud,'accuracy',u.precision_m,'capturado_en',u.fecha,'tipo','CIERRE_ADMINISTRATIVO','sin_nueva_captura_gps',true,'actor_id',a.personal_id) INTO g FROM doctor_v2.tracking_ubicacion_actual u WHERE u.usuario_id=pid;
 g:=coalesce(g,jsonb_build_object('tipo','CIERRE_ADMINISTRATIVO','sin_nueva_captura_gps',true,'actor_id',a.personal_id));
 PERFORM set_config('doctor_v2.cierre_administrativo','confirmado-v68',true);
 IF j.id IS NOT NULL AND j.fin IS NULL THEN
  UPDATE doctor_v2.jornadas SET fin=ahora,salida_anticipada_aprobada=true,salida_anticipada_admin_id=a.personal_id,salida_anticipada_aprobada_en=ahora,salida_anticipada_motivo=btrim(p_motivo),ubicaciones=coalesce(ubicaciones,'{}')||jsonb_build_object('fin',g,'cierre_admin',jsonb_build_object('actor_id',a.personal_id,'motivo',btrim(p_motivo),'fecha',ahora,'tipo','CIERRE_ADMINISTRATIVO')) WHERE id=j.id;
 END IF;
 UPDATE doctor_v2.tracking_sesiones SET fin=ahora,ubicacion_fin=g WHERE personal_id=pid AND (inicio AT TIME ZONE 'America/El_Salvador')::date=dia AND fin IS NULL;
 GET DIAGNOSTICS n=ROW_COUNT;
 INSERT INTO doctor_v2.logs_auditoria(visitador_id,visitador_codigo,visitador_nombre,admin_id,admin_nombre,apartado,datos_anteriores,datos_nuevos,motivo)
 SELECT pid,pid,concat_ws(' ',p.nombres,p.apellidos),a.personal_id,concat_ws(' ',ad.nombres,ad.apellidos),'TRACKING',antes,
 jsonb_build_object('tipo','CIERRE_ADMINISTRATIVO','jornada',(SELECT to_jsonb(x) FROM doctor_v2.jornadas x WHERE x.personal_id=pid AND x.fecha=dia),'tracking',(SELECT jsonb_agg(to_jsonb(t)) FROM doctor_v2.tracking_sesiones t WHERE t.personal_id=pid AND(t.inicio AT TIME ZONE 'America/El_Salvador')::date=dia)),btrim(p_motivo)
 FROM doctor_v2.personal p JOIN doctor_v2.personal ad ON ad.id=a.personal_id WHERE p.id=pid;
 PERFORM set_config('doctor_v2.cierre_administrativo','',true);
 RETURN jsonb_build_object('ok',true,'finalizado',true,'personal_id',pid,'fecha',dia,'fin',coalesce(j.fin,ahora),'tracking_cerrados',n,'mensaje','Jornada y tracking finalizados. El teléfono reconocerá el cierre al sincronizar');
END $function$
;
