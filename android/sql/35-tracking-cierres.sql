-- Estado de tracking coherente con jornada; cierre administrativo explícito y auditado.
CREATE OR REPLACE FUNCTION doctor_v2.validar_cierre_tracking() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $f$
DECLARE actor text:=nullif(current_setting('doctor_v2.actor_id',true),'');motivo text:=btrim(coalesce(current_setting('doctor_v2.motivo_cierre_tracking',true),''));j doctor_v2.jornadas%ROWTYPE;g jsonb;dia date;administrativo boolean;
BEGIN
 IF OLD.fin IS NULL AND NEW.fin IS NOT NULL THEN
  dia:=(OLD.inicio AT TIME ZONE 'America/El_Salvador')::date;
  administrativo:=current_setting('doctor_v2.cierre_administrativo',true)='confirmado-v68' AND length(motivo)>=10 AND EXISTS(SELECT FROM doctor_v2.personal WHERE id=actor AND rol IN('admin','monitoreo') AND activo);
  IF actor IS DISTINCT FROM OLD.personal_id AND NOT administrativo AND NOT EXISTS(SELECT FROM doctor_v2.personal WHERE id=actor AND rol='admin' AND activo) THEN RAISE EXCEPTION 'Cierre no autorizado';END IF;
  SELECT * INTO j FROM doctor_v2.jornadas WHERE personal_id=OLD.personal_id AND fecha=dia;
  NEW.cierre_anticipado:=j.inicio IS NOT NULL AND NEW.fin-j.inicio<make_interval(hours=>doctor_v2.horas_requeridas_v30(OLD.personal_id,dia));
  IF j.fin IS NOT NULL AND NEW.fin=greatest(OLD.inicio,j.fin) THEN
   -- Sincronizar un fin existente no constituye una nueva marcación GPS.
   NEW.ubicacion_fin:=coalesce(NEW.ubicacion_fin,j.ubicaciones->'fin',j.ubicaciones->'cierre_admin');
  ELSIF administrativo THEN
   NEW.ubicacion_fin:=coalesce(NEW.ubicacion_fin,jsonb_build_object('tipo','CIERRE_ADMINISTRATIVO','sin_nueva_captura_gps',true));
  ELSE
   g:=nullif(current_setting('doctor_v2.cierre_gps',true),'')::jsonb;
   NEW.ubicacion_fin:=doctor_v2.exigir_marcacion_v30(OLD.personal_id,'FINALIZAR_TRACKING',g,dia);
  END IF;
  NEW.cerrado_por:=actor;NEW.motivo_cierre:=coalesce(nullif(motivo,''),'Sincronización con jornada finalizada');
  UPDATE doctor_v2.tracking_cierre_solicitudes SET resuelto_en=clock_timestamp(),resuelto_por=actor WHERE sesion_id=OLD.id AND resuelto_en IS NULL;
 END IF;RETURN NEW;
END $f$;

CREATE OR REPLACE FUNCTION doctor_v2.sincronizar_fin_tracking_v68() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $f$
BEGIN
 IF NEW.fin IS NOT NULL AND (TG_OP='INSERT' OR OLD.fin IS DISTINCT FROM NEW.fin) THEN
  UPDATE doctor_v2.tracking_sesiones SET fin=greatest(inicio,NEW.fin),ubicacion_fin=coalesce(ubicacion_fin,NEW.ubicaciones->'fin',NEW.ubicaciones->'cierre_admin')
  WHERE personal_id=NEW.personal_id AND (inicio AT TIME ZONE 'America/El_Salvador')::date=NEW.fecha AND fin IS NULL;
 END IF;RETURN NULL;
END $f$;
DROP TRIGGER IF EXISTS sincronizar_fin_tracking_v68 ON doctor_v2.jornadas;
CREATE TRIGGER sincronizar_fin_tracking_v68 AFTER INSERT OR UPDATE OF fin ON doctor_v2.jornadas FOR EACH ROW EXECUTE FUNCTION doctor_v2.sincronizar_fin_tracking_v68();

CREATE OR REPLACE FUNCTION doctor_v2.ubicacion_inicio_tracking_v68() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $f$
DECLARE g jsonb:=NEW.ubicacion_inicio;
BEGIN
 IF g->>'lat' IS NOT NULL AND g->>'lng' IS NOT NULL THEN
  INSERT INTO doctor_v2.tracking_ubicacion_actual(usuario_id,fecha,sesion_id,punto_id,latitud,longitud,precision_m)
  VALUES(NEW.personal_id,NEW.inicio,NEW.id,'inicio:'||NEW.id,(g->>'lat')::double precision,(g->>'lng')::double precision,(g->>'accuracy')::double precision)
  ON CONFLICT(usuario_id) DO UPDATE SET fecha=excluded.fecha,sesion_id=excluded.sesion_id,punto_id=excluded.punto_id,latitud=excluded.latitud,longitud=excluded.longitud,precision_m=excluded.precision_m;
 END IF;RETURN NULL;
END $f$;
DROP TRIGGER IF EXISTS ubicacion_inicio_tracking_v68 ON doctor_v2.tracking_sesiones;
CREATE TRIGGER ubicacion_inicio_tracking_v68 AFTER INSERT ON doctor_v2.tracking_sesiones FOR EACH ROW EXECUTE FUNCTION doctor_v2.ubicacion_inicio_tracking_v68();

CREATE OR REPLACE FUNCTION doctor_v2.cierre_gestion_p68(p_clave text,p_accion text DEFAULT 'listar',p_personal text DEFAULT NULL,p_fecha date DEFAULT NULL,p_motivo text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $f$
DECLARE a record;j doctor_v2.jornadas%ROWTYPE;antes jsonb;g jsonb;ahora timestamptz:=clock_timestamp();dia date:=coalesce(p_fecha,(now() AT TIME ZONE 'America/El_Salvador')::date);pid text:=upper(btrim(p_personal));n integer;outcome jsonb;
BEGIN
 SELECT * INTO a FROM doctor_v2.contexto_sesion(p_clave,'boot');
 IF NOT FOUND OR a.cambio_obligatorio OR a.rol NOT IN('admin','monitoreo') THEN RAISE EXCEPTION 'Cierre anticipado exclusivo de Admin y Monitoreo';END IF;
 IF p_accion='listar' THEN
  SELECT jsonb_build_object('rows',coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.fecha DESC,x.personal_id),'[]'),'server_time',ahora) INTO outcome FROM(
   WITH abiertos AS(SELECT personal_id,fecha FROM doctor_v2.jornadas WHERE inicio IS NOT NULL AND fin IS NULL UNION SELECT personal_id,(inicio AT TIME ZONE 'America/El_Salvador')::date FROM doctor_v2.tracking_sesiones WHERE fin IS NULL)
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
END $f$;
REVOKE ALL ON FUNCTION doctor_v2.cierre_gestion_p68(text,text,text,date,text) FROM PUBLIC;
CREATE OR REPLACE FUNCTION public.doctor_cierre_gestion(p_token text,p_accion text DEFAULT 'listar',p_personal text DEFAULT NULL,p_fecha date DEFAULT NULL,p_motivo text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $f$
BEGIN
 IF p_token IS NULL OR p_token!~'^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Sesión inválida';END IF;
 RETURN doctor_v2.cierre_gestion_p68(encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex'),p_accion,p_personal,p_fecha,p_motivo);
END $f$;
REVOKE ALL ON FUNCTION public.doctor_cierre_gestion(text,text,text,date,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.doctor_cierre_gestion(text,text,text,date,text) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
