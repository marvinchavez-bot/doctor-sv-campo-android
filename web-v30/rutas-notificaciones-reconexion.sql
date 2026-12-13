CREATE OR REPLACE FUNCTION doctor_v2.reclamar_push_ruta()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE job doctor_v2.push_rutas_pendientes%ROWTYPE; payload jsonb; ahora timestamptz:=clock_timestamp();
BEGIN
 SELECT q.* INTO job FROM doctor_v2.push_rutas_pendientes q
 WHERE q.estado IN ('PENDIENTE','ENVIANDO') AND q.siguiente_en<=ahora
 ORDER BY q.siguiente_en,q.aviso_id,q.dispositivo_id LIMIT 1 FOR UPDATE SKIP LOCKED;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT jsonb_build_object('aviso',a.id,'dispositivo',d.id,'token',d.token,'cuenta',c.id,'ruta',r.id,'fecha',r.fecha,'intento',job.intentos+1)
 INTO payload FROM doctor_v2.avisos a
 JOIN doctor_v2.rutas r ON r.id=a.ruta_id AND r.asignada_a=a.destinatario_id
 JOIN doctor_v2.push_dispositivos d ON d.id=job.dispositivo_id AND d.personal_id=a.destinatario_id
 JOIN doctor_v2.sesiones s ON s.clave=d.sesion_clave AND s.cuenta_id=d.cuenta_id AND s.expira_en>ahora
 JOIN doctor_v2.cuentas c ON c.id=d.cuenta_id AND c.personal_id=a.destinatario_id AND c.auth_version=s.auth_version AND c.activo AND NOT c.cambio_obligatorio
 JOIN doctor_v2.personal p ON p.id=a.destinatario_id AND p.activo AND p.rol IN('visitador','supervisor')
 WHERE a.id=job.aviso_id AND a.leido_en IS NULL AND r.estado NOT IN ('CANCELADA','ELIMINADA')
 AND r.fecha>=(ahora AT TIME ZONE 'America/El_Salvador')::date;
 IF payload IS NULL OR job.intentos>=8 THEN
  UPDATE doctor_v2.push_rutas_pendientes q SET estado=CASE WHEN job.intentos>=8 THEN 'FALLIDO' ELSE 'CANCELADO' END,
    error=CASE WHEN job.intentos>=8 THEN 'REINTENTOS_AGOTADOS' ELSE 'AVISO_NO_VIGENTE' END
  WHERE q.aviso_id=job.aviso_id AND q.dispositivo_id=job.dispositivo_id;
  RETURN '{"omitir":true}'::jsonb;
 END IF;
 UPDATE doctor_v2.push_rutas_pendientes q SET estado='ENVIANDO',intentos=job.intentos+1,siguiente_en=ahora+interval '6 minutes'
 WHERE q.aviso_id=job.aviso_id AND q.dispositivo_id=job.dispositivo_id;
 RETURN payload;
END $function$
;
CREATE OR REPLACE FUNCTION doctor_v2.recuperar_avisos_ruta_dispositivo() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
INSERT INTO doctor_v2.push_rutas_pendientes(aviso_id,dispositivo_id)
SELECT a.id,NEW.id FROM doctor_v2.avisos a JOIN doctor_v2.rutas r ON r.id=a.ruta_id AND r.asignada_a=a.destinatario_id
WHERE a.destinatario_id=NEW.personal_id AND a.leido_en IS NULL AND r.estado NOT IN('CANCELADA','ELIMINADA') AND r.fecha>=(now() AT TIME ZONE 'America/El_Salvador')::date
ON CONFLICT(aviso_id,dispositivo_id) DO NOTHING;RETURN NULL;END $$;
DROP TRIGGER IF EXISTS recuperar_avisos_ruta ON doctor_v2.push_dispositivos;
CREATE TRIGGER recuperar_avisos_ruta AFTER INSERT OR UPDATE OF sesion_clave ON doctor_v2.push_dispositivos FOR EACH ROW EXECUTE FUNCTION doctor_v2.recuperar_avisos_ruta_dispositivo();
CREATE OR REPLACE FUNCTION doctor_v2.avisar_sitios_ruta() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r doctor_v2.rutas%ROWTYPE;aid bigint;
BEGIN
IF current_setting('doctor_v2.restaurando',true)='on' THEN RETURN NULL;END IF;
IF TG_OP='UPDATE' AND NEW.supervisor_id IS NOT DISTINCT FROM OLD.supervisor_id AND NEW.tipo_visita IS NOT DISTINCT FROM OLD.tipo_visita AND NEW.sucursal_id IS NOT DISTINCT FROM OLD.sucursal_id THEN RETURN NULL;END IF;
SELECT * INTO r FROM doctor_v2.rutas WHERE id=NEW.ruta_id AND estado NOT IN('ELIMINADA','CANCELADA') AND fecha>=(now() AT TIME ZONE 'America/El_Salvador')::date;
IF NOT FOUND THEN RETURN NULL;END IF;
INSERT INTO doctor_v2.avisos(destinatario_id,ruta_id) VALUES(r.asignada_a,r.id) ON CONFLICT(destinatario_id,ruta_id) DO UPDATE SET leido_en=NULL RETURNING id INTO aid;
INSERT INTO doctor_v2.push_rutas_pendientes(aviso_id,dispositivo_id)
SELECT aid,d.id FROM doctor_v2.push_dispositivos d JOIN doctor_v2.sesiones s ON s.clave=d.sesion_clave AND s.cuenta_id=d.cuenta_id AND s.expira_en>now()
JOIN doctor_v2.cuentas c ON c.id=d.cuenta_id AND c.personal_id=r.asignada_a AND c.activo AND NOT c.cambio_obligatorio AND c.auth_version=s.auth_version WHERE d.personal_id=r.asignada_a
ON CONFLICT(aviso_id,dispositivo_id) DO UPDATE SET estado='PENDIENTE',intentos=0,siguiente_en=clock_timestamp(),creado_en=clock_timestamp(),enviado_en=NULL,error=NULL
WHERE doctor_v2.push_rutas_pendientes.estado IN('ENVIADO','CANCELADO') AND doctor_v2.push_rutas_pendientes.creado_en<statement_timestamp()-interval '1 minute';
RETURN NULL;END $$;
DROP TRIGGER IF EXISTS avisar_sitios_ruta ON doctor_v2.ruta_sitios;
CREATE TRIGGER avisar_sitios_ruta AFTER INSERT OR UPDATE OF supervisor_id,tipo_visita,sucursal_id ON doctor_v2.ruta_sitios FOR EACH ROW EXECUTE FUNCTION doctor_v2.avisar_sitios_ruta();
REVOKE ALL ON FUNCTION doctor_v2.recuperar_avisos_ruta_dispositivo(),doctor_v2.avisar_sitios_ruta() FROM PUBLIC,anon,authenticated;

