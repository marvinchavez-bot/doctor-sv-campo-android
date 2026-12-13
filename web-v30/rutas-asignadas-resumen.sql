-- Lectura confirmada de sitios asignados; el supervisor solo ve su equipo.
CREATE OR REPLACE FUNCTION public.panel_v30_rutas_asignadas(p_token text,p_fecha date,p_personal text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $f$
DECLARE a record;filas jsonb;
BEGIN
 SELECT * INTO a FROM doctor_private.actor_v30(p_token);
 IF a.rol NOT IN('admin','monitoreo','supervisor') THEN RAISE EXCEPTION 'Acceso exclusivo de Admin, Monitoreo y Supervisor' USING ERRCODE='42501';END IF;
 IF p_fecha IS NULL THEN RAISE EXCEPTION 'Selecciona la fecha de las rutas';END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.personal_id,x.ruta_id,x.orden),'[]'::jsonb) INTO filas FROM (
  SELECT r.id ruta_id,r.fecha,r.estado,p.id personal_id,concat_ws(' ',p.nombres,p.apellidos) personal_nombre,
   rs.supervisor_id,concat_ws(' ',sup.nombres,sup.apellidos) supervisor_nombre,rs.orden,
   s.id sitio_id,s.nombre sitio_nombre,s.tipo servicio,rs.tipo_visita
  FROM doctor_v2.rutas r JOIN doctor_v2.personal p ON p.id=r.asignada_a
  JOIN doctor_v2.ruta_sitios rs ON rs.ruta_id=r.id JOIN doctor_v2.sucursales s ON s.id=rs.sucursal_id
  LEFT JOIN doctor_v2.personal sup ON sup.id=rs.supervisor_id
  WHERE r.fecha=p_fecha AND r.estado NOT IN('CANCELADA','ELIMINADA')
   AND(nullif(btrim(p_personal),'') IS NULL OR p.id=upper(btrim(p_personal)))
   AND(a.rol IN('admin','monitoreo') OR p.id=a.usuario_id OR p.supervisor_id=a.usuario_id)
  ORDER BY p.id,r.id,rs.orden,rs.id LIMIT 1001
 )x;
 RETURN jsonb_build_object('fecha',p_fecha,'filas',CASE WHEN jsonb_array_length(filas)>1000 THEN filas-1000 ELSE filas END,'limite_alcanzado',jsonb_array_length(filas)>1000);
END $f$;
REVOKE ALL ON FUNCTION public.panel_v30_rutas_asignadas(text,date,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.panel_v30_rutas_asignadas(text,date,text) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
