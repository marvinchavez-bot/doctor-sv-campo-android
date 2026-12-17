CREATE OR REPLACE FUNCTION doctor_v2.desvincular_dispositivo_qa(p_clave text, p_personal text, p_motivo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record; c doctor_v2.cuentas%ROWTYPE; b doctor_v2.sesiones_apk%ROWTYPE; nombre text; cierre_anterior text:=coalesce(current_setting('doctor_v2.cierre_administrativo',true),'');
BEGIN
 SELECT * INTO a FROM doctor_v2.contexto_sesion(p_clave,'adminAccounts');
 IF NOT FOUND OR a.rol<>'admin' THEN RAISE EXCEPTION 'Solo Admin puede desvincular dispositivos'; END IF;
 IF length(btrim(coalesce(p_motivo,''))) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'Indica un motivo de 10 a 1000 caracteres'; END IF;
 SELECT * INTO c FROM doctor_v2.cuentas WHERE personal_id=p_personal AND activo FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'No se encontró una cuenta activa para esa persona'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('doctor_v2.campo:'||c.personal_id,0));
 SELECT * INTO b FROM doctor_v2.sesiones_apk WHERE cuenta_id=c.id FOR UPDATE;
 PERFORM set_config('doctor_v2.actor_id',a.personal_id,true);
 PERFORM set_config('doctor_v2.motivo_cierre_tracking','Cambio de teléfono autorizado: '||btrim(p_motivo),true);
 -- Cierre administrativo del dispositivo; no representa una nueva marcación GPS.
 PERFORM set_config('doctor_v2.cierre_administrativo','confirmado-v68',true);
 UPDATE doctor_v2.tracking_sesiones SET fin=greatest(inicio,clock_timestamp()) WHERE personal_id=c.personal_id AND fin IS NULL;
 PERFORM set_config('doctor_v2.cierre_administrativo',cierre_anterior,true);
 DELETE FROM doctor_v2.tracking_credenciales WHERE cuenta_id=c.id;
 DELETE FROM doctor_v2.sesiones_apk WHERE cuenta_id=c.id;
 IF b.sesion_clave IS NOT NULL THEN DELETE FROM doctor_v2.sesiones WHERE clave=b.sesion_clave; END IF;
 SELECT nombres||' '||apellidos INTO nombre FROM doctor_v2.personal WHERE id=a.personal_id;
 INSERT INTO doctor_v2.bitacora(actor_id,actor_nombre,tabla,movimiento,nuevo) VALUES(a.personal_id,nombre,'cuentas','DESVINCULAR_TELEFONO',jsonb_build_object('personal_id',p_personal,'motivo',btrim(p_motivo),'dispositivo_anterior',b.dispositivo_id));
 RETURN jsonb_build_object('ok',true,'personal_id',p_personal,'mensaje','Teléfono desvinculado. La persona puede ingresar desde su nuevo dispositivo y reactivar tracking sin perder sus marcaciones.');
END $function$
