CREATE OR REPLACE FUNCTION public.doctor_rutas_personales_fecha(p_token text,p_fecha date) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a record;hoy date:=(now() AT TIME ZONE 'America/El_Salvador')::date;filas jsonb;
BEGIN
SELECT * INTO a FROM doctor_private.actor_v30(p_token);
IF a.rol NOT IN('visitador','supervisor') THEN RAISE EXCEPTION 'Consulta exclusiva de rutas propias de campo' USING ERRCODE='42501';END IF;
IF p_fecha IS NULL OR p_fecha<hoy-366 OR p_fecha>hoy+366 THEN RAISE EXCEPTION 'Selecciona una fecha dentro de un año';END IF;
SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.ruta_id,x.orden),'[]'::jsonb) INTO filas FROM(
SELECT r.id ruta_id,r.fecha,rs.id ruta_sitio_id,rs.orden,s.id sitio_id,s.codigo_excel sitio_codigo,s.nombre sitio_nombre,s.tipo servicio,d.nombre departamento,s.departamento_id,s.direccion,s.telefono,s.latitud,s.longitud,rs.tipo_visita,rs.visitado_en,rs.supervisor_id,concat_ws(' ',sup.nombres,sup.apellidos) supervisor_nombre
FROM doctor_v2.rutas r JOIN doctor_v2.ruta_sitios rs ON rs.ruta_id=r.id JOIN doctor_v2.sucursales s ON s.id=rs.sucursal_id LEFT JOIN doctor_v2.departamentos d ON d.id=s.departamento_id LEFT JOIN doctor_v2.personal sup ON sup.id=rs.supervisor_id
WHERE r.asignada_a=a.usuario_id AND r.fecha=p_fecha AND r.estado NOT IN('ELIMINADA','CANCELADA') ORDER BY r.id,rs.orden,rs.id LIMIT 2001)x;
RETURN jsonb_build_object('hoy',hoy,'fecha',p_fecha,'personal_id',a.usuario_id,'puede_marcar',p_fecha=hoy,'filas',CASE WHEN jsonb_array_length(filas)>2000 THEN filas-2000 ELSE filas END,'limite_alcanzado',jsonb_array_length(filas)>2000);
END $$;
REVOKE ALL ON FUNCTION public.doctor_rutas_personales_fecha(text,date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.doctor_rutas_personales_fecha(text,date) TO anon,authenticated,service_role;
NOTIFY pgrst,'reload schema';
