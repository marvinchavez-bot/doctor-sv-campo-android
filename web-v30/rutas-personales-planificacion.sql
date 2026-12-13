CREATE OR REPLACE FUNCTION public.doctor_rutas_personales_planificacion(p_token text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $f$
DECLARE a record;hoy date:=(now() AT TIME ZONE 'America/El_Salvador')::date;filas jsonb;
BEGIN
 SELECT * INTO a FROM doctor_private.actor_v30(p_token);
 IF a.rol NOT IN('visitador','supervisor') THEN RAISE EXCEPTION 'Consulta exclusiva de rutas propias de campo' USING ERRCODE='42501';END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.fecha,x.ruta_id,x.orden),'[]'::jsonb) INTO filas FROM (
  SELECT r.id ruta_id,r.fecha,rs.orden,s.id sitio_id,s.nombre sitio_nombre,s.tipo servicio,
   d.nombre departamento,s.departamento_id,s.direccion,s.telefono,s.latitud,s.longitud,rs.tipo_visita,rs.visitado_en
  FROM doctor_v2.rutas r JOIN doctor_v2.ruta_sitios rs ON rs.ruta_id=r.id
  JOIN doctor_v2.sucursales s ON s.id=rs.sucursal_id LEFT JOIN doctor_v2.departamentos d ON d.id=s.departamento_id
  WHERE r.asignada_a=a.usuario_id AND r.fecha BETWEEN hoy AND hoy+1 AND r.estado NOT IN('CANCELADA','ELIMINADA')
  ORDER BY r.fecha,r.id,rs.orden,rs.id LIMIT 2001
 )x;
 RETURN jsonb_build_object('hoy',hoy,'manana',hoy+1,'personal_id',a.usuario_id,'filas',CASE WHEN jsonb_array_length(filas)>2000 THEN filas-2000 ELSE filas END,'limite_alcanzado',jsonb_array_length(filas)>2000);
END $f$;
REVOKE ALL ON FUNCTION public.doctor_rutas_personales_planificacion(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.doctor_rutas_personales_planificacion(text) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
