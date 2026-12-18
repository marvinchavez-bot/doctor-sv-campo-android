CREATE OR REPLACE FUNCTION doctor_v2.validar_asignacion_ruta_v77()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE destino doctor_v2.rutas%ROWTYPE;otro record;v_persona text;v_fecha date;v_rol text;
BEGIN
 IF TG_TABLE_NAME='rutas' THEN
  IF TG_OP='UPDATE' AND NEW.fecha=OLD.fecha AND NEW.asignada_a=OLD.asignada_a AND (NEW.estado IN('CANCELADA','ELIMINADA') OR OLD.estado NOT IN('CANCELADA','ELIMINADA')) THEN RETURN NEW;END IF;
  IF NEW.estado IN('CANCELADA','ELIMINADA') THEN RETURN NEW;END IF;
  v_persona:=NEW.asignada_a;v_fecha:=NEW.fecha;
 ELSE
  IF TG_OP='UPDATE' AND NEW.ruta_id=OLD.ruta_id AND NEW.sucursal_id=OLD.sucursal_id THEN RETURN NEW;END IF;
  SELECT * INTO destino FROM doctor_v2.rutas WHERE id=NEW.ruta_id;
  IF destino.estado IN('CANCELADA','ELIMINADA') THEN RETURN NEW;END IF;
  v_persona:=destino.asignada_a;v_fecha:=destino.fecha;
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('doctor_v2.asignaciones_ruta_v77',0));
 SELECT p.rol INTO v_rol FROM doctor_v2.personal p WHERE p.id=v_persona;
 IF TG_TABLE_NAME='rutas' THEN
  SELECT r.asignada_a,s.nombre INTO otro
  FROM doctor_v2.ruta_sitios propio
  JOIN doctor_v2.ruta_sitios ajeno ON ajeno.sucursal_id=propio.sucursal_id AND ajeno.ruta_id<>NEW.id
  JOIN doctor_v2.rutas r ON r.id=ajeno.ruta_id
  JOIN doctor_v2.sucursales s ON s.id=ajeno.sucursal_id
  JOIN doctor_v2.personal titular ON titular.id=r.asignada_a
  WHERE propio.ruta_id=NEW.id AND r.fecha=v_fecha AND r.estado NOT IN('CANCELADA','ELIMINADA')
   AND (r.asignada_a=v_persona OR (v_rol='visitador' AND titular.rol='visitador'))
  LIMIT 1;
 ELSE
  SELECT r.asignada_a,s.nombre INTO otro
  FROM doctor_v2.ruta_sitios rs JOIN doctor_v2.rutas r ON r.id=rs.ruta_id
  JOIN doctor_v2.sucursales s ON s.id=rs.sucursal_id
  JOIN doctor_v2.personal titular ON titular.id=r.asignada_a
  WHERE rs.sucursal_id=NEW.sucursal_id AND r.fecha=v_fecha AND r.estado NOT IN('CANCELADA','ELIMINADA')
   AND rs.id IS DISTINCT FROM NEW.id
   AND (r.asignada_a=v_persona OR (v_rol='visitador' AND titular.rol='visitador'))
  LIMIT 1;
 END IF;
 IF FOUND THEN
  RAISE EXCEPTION 'El sitio % ya está asignado a % el %. No se puede repetir para la misma persona ni asignarlo a otro visitador.',otro.nombre,otro.asignada_a,to_char(v_fecha,'DD/MM/YYYY') USING ERRCODE='23505';
 END IF;
 RETURN NEW;
END $fn$;
