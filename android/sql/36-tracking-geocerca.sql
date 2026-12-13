CREATE OR REPLACE FUNCTION doctor_v2.reglas_jornada_v30()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor text:=nullif(current_setting('doctor_v2.actor_id',true),'');i integer;pasos text[]:=ARRAY['inicio','inicio_almuerzo','fin_almuerzo','fin'];
 nuevos timestamptz[]:=ARRAY[NEW.inicio,NEW.inicio_almuerzo,NEW.fin_almuerzo,NEW.fin];anteriores timestamptz[];g jsonb;
BEGIN
 IF TG_OP='UPDATE' AND OLD.fin IS NULL AND NEW.fin IS NOT NULL AND NEW.inicio IS NOT DISTINCT FROM OLD.inicio AND NEW.inicio_almuerzo IS NOT DISTINCT FROM OLD.inicio_almuerzo AND NEW.fin_almuerzo IS NOT DISTINCT FROM OLD.fin_almuerzo AND current_setting('doctor_v2.cierre_administrativo',true)='confirmado-v68' AND length(coalesce(current_setting('doctor_v2.motivo_cierre_tracking',true),''))>=10 AND EXISTS(SELECT FROM doctor_v2.personal WHERE id=actor AND rol IN('admin','monitoreo') AND activo) THEN RETURN NEW;END IF;
 -- La corrección forense Admin conserva el GPS original; no finge una visita.
 IF NEW.editado_por_admin AND length(btrim(coalesce(NEW.motivo_edicion,'')))>0
 AND EXISTS(SELECT FROM doctor_v2.personal WHERE id=actor AND rol='admin' AND activo) THEN RETURN NEW;END IF;
 IF TG_OP='INSERT' THEN anteriores:=ARRAY[NULL,NULL,NULL,NULL]::timestamptz[];
 ELSE anteriores:=ARRAY[OLD.inicio,OLD.inicio_almuerzo,OLD.fin_almuerzo,OLD.fin];END IF;
 FOR i IN 1..4 LOOP
 IF nuevos[i] IS NOT NULL AND nuevos[i] IS DISTINCT FROM anteriores[i] THEN
  g:=doctor_v2.exigir_marcacion_v30(NEW.personal_id,CASE i WHEN 1 THEN 'INICIO_JORNADA' WHEN 2 THEN 'INICIO_ALMUERZO' WHEN 3 THEN 'FIN_ALMUERZO' ELSE 'FIN_JORNADA' END,NEW.ubicaciones->pasos[i],NEW.fecha);
  IF i=1 AND EXISTS(SELECT FROM doctor_v2.personal WHERE id=NEW.personal_id AND rol<>'radiologo')
  AND NOT EXISTS(SELECT FROM doctor_v2.tracking_sesiones WHERE personal_id=NEW.personal_id AND fin IS NULL AND(inicio AT TIME ZONE 'America/El_Salvador')::date=NEW.fecha) THEN RAISE EXCEPTION 'Activa tracking antes de iniciar jornada';END IF;
 END IF;
 END LOOP;RETURN NEW;
END $function$
;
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
 libre:=rol='radiologo' OR p_accion IN('INICIO_ALMUERZO','FIN_ALMUERZO')
 OR rol='supervisor' AND p_accion IN('FIN_JORNADA','FINALIZAR_TRACKING');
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
CREATE OR REPLACE FUNCTION public.obtener_resumen_jornada(p_token text, p_usuario text DEFAULT NULL::text, p_fecha date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;u text;v_fecha date:=coalesce(p_fecha,(now() AT TIME ZONE 'America/El_Salvador')::date);r jsonb;
BEGIN
 SELECT * INTO a FROM doctor_private.actor_v30(p_token);u:=coalesce(p_usuario,a.usuario_id);
 IF NOT(a.rol IN('admin','monitoreo','gerencia') OR u=a.usuario_id OR a.rol='supervisor' AND EXISTS(SELECT FROM doctor_v2.personal WHERE id=u AND supervisor_id=a.usuario_id)) THEN RAISE EXCEPTION 'Personal fuera de alcance';END IF;
 SELECT jsonb_build_object('rol',a.rol,'usuario_id',u,'fecha',v_fecha,'server_time',now(),'refresh_seconds',90,
 'horas_requeridas',doctor_v2.horas_requeridas_v30(u,v_fecha),'tiene_ruta_asignada',EXISTS(SELECT FROM doctor_v2.rutas WHERE asignada_a=u AND fecha=v_fecha AND estado NOT IN('CANCELADA','ELIMINADA')),
 'jornada',(SELECT to_jsonb(j) FROM doctor_v2.jornadas j WHERE j.personal_id=u AND j.fecha=v_fecha),
 'tracking',(SELECT to_jsonb(t) FROM doctor_v2.tracking_sesiones t WHERE t.personal_id=u AND t.inicio>=v_fecha::timestamp AT TIME ZONE 'America/El_Salvador' AND t.inicio<(v_fecha+1)::timestamp AT TIME ZONE 'America/El_Salvador' ORDER BY t.inicio DESC LIMIT 1),
 'ubicacion',(SELECT to_jsonb(x) FROM doctor_v2.tracking_ubicacion_actual x WHERE x.usuario_id=u AND(x.fecha AT TIME ZONE 'America/El_Salvador')::date=v_fecha),
 'sitios',(SELECT coalesce(jsonb_agg(jsonb_build_object('ruta_sitio_id',s.id,'sitio_id',s.sucursal_id,'nombre',b.nombre,'servicio',b.tipo,'tipo_visita',s.tipo_visita,'visitado_en',s.visitado_en) ORDER BY s.orden),'[]') FROM doctor_v2.rutas r JOIN doctor_v2.ruta_sitios s ON s.ruta_id=r.id JOIN doctor_v2.sucursales b ON b.id=s.sucursal_id WHERE r.asignada_a=u AND r.fecha=v_fecha AND r.estado NOT IN('CANCELADA','ELIMINADA'))) INTO r;
 RETURN r;
END $function$
;
CREATE OR REPLACE FUNCTION public.doctor_apk_campo(p_token text, p_accion text, p_solicitud uuid, p_datos jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;g jsonb:=p_datos->'gps';r jsonb;j doctor_v2.jornadas%ROWTYPE;
BEGIN
 SELECT * INTO a FROM doctor_v2.actor_web_p4(p_token);
 IF a.rol NOT IN('visitador','supervisor','radiologo') THEN RAISE EXCEPTION 'Operación exclusiva de campo';END IF;
 IF NOT EXISTS(SELECT FROM doctor_v2.recibos_campo WHERE personal_id=a.personal_id AND solicitud=p_solicitud)
 AND p_accion IN('mark','startTrack','stopTrack') AND NOT coalesce(
 (g->>'accuracy')::double precision>0 AND (g->>'accuracy')::double precision<=60
 AND coalesce((g->>'mock')::boolean,false)=false
 AND (g->>'at')::timestamptz>clock_timestamp()-interval '15 seconds'
 AND (g->>'at')::timestamptz<=clock_timestamp()+interval '3 seconds',false) THEN
 RAISE EXCEPTION 'Se requiere GPS real de menos de 15 segundos y precisión de hasta 60 metros';END IF;
 r:=doctor_v2.campo(encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex'),p_accion,p_solicitud,p_datos);
 IF p_accion='mark' AND p_datos->>'paso'='fin' THEN
 SELECT * INTO j FROM doctor_v2.jornadas WHERE personal_id=a.personal_id AND fecha=(now() AT TIME ZONE 'America/El_Salvador')::date;
 IF j.fin IS NOT NULL THEN PERFORM set_config('doctor_v2.cierre_gps',g::text,true);UPDATE doctor_v2.tracking_sesiones SET fin=j.fin WHERE personal_id=a.personal_id AND fin IS NULL;END IF;
 END IF;
 IF p_accion='startTrack' AND NOT EXISTS(SELECT FROM doctor_v2.tracking_sesiones WHERE id=(r->>'sesion_id')::bigint AND personal_id=a.personal_id AND fin IS NULL) THEN RAISE EXCEPTION 'No se confirmó un tracking activo; vuelve a iniciar';END IF;
 IF p_accion='startTrack' THEN UPDATE doctor_v2.sesiones SET expira_en=greatest(expira_en,(SELECT inicio+interval '16 hours' FROM doctor_v2.tracking_sesiones WHERE id=(r->>'sesion_id')::bigint AND personal_id=a.personal_id)) WHERE clave=encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex');END IF;
 RETURN r||jsonb_build_object('_server_time',clock_timestamp());
END $function$
;
CREATE OR REPLACE FUNCTION public.doctor_apk_tracking_estado(p_token text, p_sesion bigint, p_dispositivo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;s doctor_v2.tracking_sesiones%ROWTYPE;
BEGIN SELECT * INTO a FROM doctor_v2.actor_web_p4(p_token);
IF a.rol NOT IN('visitador','supervisor') THEN RAISE EXCEPTION 'Sin acceso al tracking propio';END IF;
SELECT * INTO s FROM doctor_v2.tracking_sesiones WHERE id=p_sesion AND personal_id=a.personal_id AND dispositivo_id=p_dispositivo;
IF NOT FOUND THEN RAISE EXCEPTION 'Tracking o dispositivo ajeno';END IF;
RETURN jsonb_build_object('sessionId',s.id,'closed',s.fin IS NOT NULL OR EXISTS(SELECT FROM doctor_v2.jornadas WHERE personal_id=s.personal_id AND fecha=(s.inicio AT TIME ZONE 'America/El_Salvador')::date AND fin IS NOT NULL),'inicio',s.inicio,'fin',s.fin,'hoy',(s.inicio AT TIME ZONE 'America/El_Salvador')::date=(now() AT TIME ZONE 'America/El_Salvador')::date);
END $function$
;
UPDATE doctor_v2.sucursales SET radio_m=100 WHERE activo AND eliminado_en IS NULL AND radio_m IS DISTINCT FROM 100;
NOTIFY pgrst,'reload schema';
