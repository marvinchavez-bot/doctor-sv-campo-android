CREATE OR REPLACE FUNCTION doctor_v2.geocerca_v30(p_usuario text, p_accion text, p_gps jsonb, p_fecha date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE rol text;s record;la double precision;lo double precision;ac double precision;libre boolean;j doctor_v2.jornadas%ROWTYPE;horas integer;tiene_ruta boolean;
BEGIN
 SELECT p.rol INTO rol FROM doctor_v2.personal p WHERE p.id=p_usuario AND p.activo AND p.eliminado_en IS NULL;
 IF rol NOT IN('visitador','supervisor','radiologo') OR rol IS NULL THEN RAISE EXCEPTION 'Rol sin operación de campo';END IF;
 IF p_accion IS NULL OR p_accion NOT IN('ACTIVAR_TRACKING','INICIO_JORNADA','INICIO_ALMUERZO','FIN_ALMUERZO','FIN_JORNADA','FINALIZAR_TRACKING') THEN RAISE EXCEPTION 'Acción desconocida';END IF;
 IF rol='radiologo' AND p_accion IN('ACTIVAR_TRACKING','FINALIZAR_TRACKING') THEN RAISE EXCEPTION 'Radiólogo usa solo marcación puntual';END IF;
 la:=(p_gps->>'lat')::double precision;lo:=(p_gps->>'lng')::double precision;ac:=(p_gps->>'accuracy')::double precision;
 IF NOT coalesce(la BETWEEN -90 AND 90 AND lo BETWEEN -180 AND 180 AND ac>0 AND ac<=60
 AND NOT coalesce((p_gps->>'mock')::boolean,false)
 AND(p_gps->>'at')::timestamptz>now()-interval '15 seconds' AND(p_gps->>'at')::timestamptz<=now()+interval '3 seconds',false) THEN
 RAISE EXCEPTION 'GPS real, fresco (<15 s), precisión <=60 m y coordenadas válidas requeridos';END IF;
 SELECT EXISTS(SELECT FROM doctor_v2.rutas WHERE asignada_a=p_usuario AND fecha=p_fecha AND estado NOT IN('CANCELADA','ELIMINADA')) INTO tiene_ruta;
 IF p_accion IN('ACTIVAR_TRACKING','INICIO_JORNADA') AND EXISTS(SELECT FROM doctor_v2.jornadas WHERE personal_id=p_usuario AND fecha=p_fecha AND fin IS NOT NULL) THEN RAISE EXCEPTION 'La jornada de esta fecha ya finalizó';END IF;
 libre:=rol='radiologo' OR p_accion IN('INICIO_ALMUERZO','FIN_ALMUERZO') OR (rol='supervisor' AND p_accion IN('FIN_JORNADA','FINALIZAR_TRACKING'))
;
 IF NOT libre THEN
 SELECT x.* INTO s FROM(
 SELECT b.id,b.nombre,100::double precision radio_m,
 6371000*2*asin(sqrt(least(1.0,greatest(0.0,power(sin(radians(b.latitud-la)/2),2)+cos(radians(la))*cos(radians(b.latitud))*power(sin(radians(b.longitud-lo)/2),2))))) distancia_m
 FROM doctor_v2.sucursales b WHERE b.activo AND b.eliminado_en IS NULL AND b.latitud IS NOT NULL AND b.longitud IS NOT NULL
 AND(NOT tiene_ruta OR EXISTS(SELECT FROM doctor_v2.rutas r JOIN doctor_v2.ruta_sitios rs ON rs.ruta_id=r.id WHERE r.asignada_a=p_usuario AND r.fecha=p_fecha AND r.estado NOT IN('CANCELADA','ELIMINADA') AND rs.sucursal_id=b.id)))x
 ORDER BY distancia_m,id LIMIT 1;
 IF s.id IS NULL THEN RETURN jsonb_build_object('permitido',false,'motivo','Sin sitios activos disponibles para la ruta de esa fecha','lat',la,'lng',lo);END IF;
 IF s.distancia_m>s.radio_m THEN RETURN jsonb_build_object('permitido',false,'motivo','Fuera del sitio permitido más cercano','sitio_id',s.id,'sitio_nombre',s.nombre,'distancia_metros',s.distancia_m,'radio_metros',s.radio_m,'lat',la,'lng',lo);END IF;
 END IF;
 IF p_accion IN('FIN_JORNADA','FINALIZAR_TRACKING') THEN
 SELECT * INTO j FROM doctor_v2.jornadas WHERE personal_id=p_usuario AND fecha=p_fecha;
 horas:=doctor_v2.horas_requeridas_v30(p_usuario,p_fecha);
 IF j.inicio IS NULL OR NOT(now()-j.inicio>=make_interval(hours=>horas) OR j.salida_anticipada_aprobada) THEN
 RETURN jsonb_build_object('permitido',false,'motivo','Tiempo mínimo no cumplido y sin cierre anticipado aprobado','horas_requeridas',horas);END IF;
 END IF;
 IF libre THEN RETURN p_gps||jsonb_build_object('permitido',true,'sitio_requerido',false);END IF;
 RETURN p_gps||jsonb_build_object('permitido',true,'sitio_requerido',true,'sitio_id',s.id,'sitio_nombre',s.nombre,'distancia_metros',s.distancia_m,'radio_metros',s.radio_m);
END $function$
;
