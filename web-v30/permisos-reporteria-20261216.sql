CREATE TABLE IF NOT EXISTS doctor_private.rh_excel_revision_20261216(id text PRIMARY KEY,archivo text NOT NULL,hoja text NOT NULL,fila integer NOT NULL,codigo_origen text,nombre_origen text,fecha date,motivo text NOT NULL,datos_origen jsonb NOT NULL,creado_en timestamptz NOT NULL DEFAULT clock_timestamp());
REVOKE ALL ON doctor_private.rh_excel_revision_20261216 FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.doctor_panel_permisos_fecha(p_token text,p_fecha date DEFAULT ((now() AT TIME ZONE 'America/El_Salvador')::date+1),p_estado text DEFAULT 'APROBADO')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE a record;filas jsonb;
BEGIN
 SELECT * INTO a FROM doctor_v2.actor_web_p4(p_token);
 IF a.rol NOT IN('admin','monitoreo') THEN RAISE EXCEPTION 'Solo Admin y Monitoreo pueden consultar permisos por fecha' USING ERRCODE='42501';END IF;
 IF p_fecha IS NULL OR NOT isfinite(p_fecha) OR p_estado NOT IN('APROBADO','PREAPROBADO','PENDIENTE','TODOS') THEN RAISE EXCEPTION 'Fecha o estado inválido';END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.nombre,q.folio),'[]') INTO filas FROM(
 SELECT pe.folio,pe.personal_id,p.nombres||' '||p.apellidos nombre,pe.supervisor_id,s.nombres||' '||s.apellidos supervisor,coalesce(t.nombre,pe.tipo) tipo,pe.estado,pe.desde,pe.hasta,pe.cantidad,pe.unidad,pe.detalle->>'hora_inicio' hora_inicio,pe.detalle->>'hora_fin' hora_fin,pe.detalle->>'observaciones' observaciones
 FROM doctor_v2.permisos pe JOIN doctor_v2.personal p ON p.id=pe.personal_id LEFT JOIN doctor_v2.personal s ON s.id=pe.supervisor_id LEFT JOIN doctor_v2.permiso_tipos t ON t.codigo=pe.tipo
 WHERE pe.desde<=p_fecha AND pe.hasta>=p_fecha AND ((p_estado='TODOS' AND pe.estado IN('APROBADO','PREAPROBADO','PENDIENTE')) OR pe.estado=p_estado))q;
 RETURN jsonb_build_object('fecha',p_fecha,'rows',filas,'total',jsonb_array_length(filas),'server_time',statement_timestamp());
END $fn$;
REVOKE ALL ON FUNCTION public.doctor_panel_permisos_fecha(text,date,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.doctor_panel_permisos_fecha(text,date,text) TO anon,authenticated;
CREATE INDEX IF NOT EXISTS permisos_fecha_aprobados_20261216 ON doctor_v2.permisos(estado,desde,hasta);

CREATE OR REPLACE FUNCTION public.doctor_panel_reporte(p_token text,p_tipo text,p_desde date,p_hasta date,p_personal text DEFAULT NULL,p_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE a record;q text;filas jsonb;n int;
BEGIN
 SELECT * INTO a FROM doctor_v2.actor_web_p4(p_token);
 IF a.rol NOT IN('admin','monitoreo','gerencia') THEN RAISE EXCEPTION 'Solo Admin, Monitoreo y Gerencia pueden descargar reportes' USING ERRCODE='42501';END IF;
 IF p_desde IS NULL OR p_hasta IS NULL OR NOT isfinite(p_desde) OR NOT isfinite(p_hasta) OR p_hasta<p_desde OR p_hasta-p_desde>366 OR p_offset NOT BETWEEN 0 AND 200000 THEN RAISE EXCEPTION 'Selecciona un rango de hasta un año';END IF;
 CASE p_tipo
 WHEN 'PERMISOS' THEN q:=$q$SELECT pe.folio,pe.personal_id,p.nombres||' '||p.apellidos nombre,pe.supervisor_id,coalesce(t.nombre,pe.tipo) tipo,pe.estado,pe.desde,pe.hasta,pe.cantidad,pe.unidad,pe.detalle->>'hora_inicio' hora_inicio,pe.detalle->>'hora_fin' hora_fin,pe.detalle->>'observaciones' observaciones,pe.detalle->>'adjuntos_origen' respaldo,pe.solicitado_en,pe.resuelto_en,pe.motivo_resolucion FROM doctor_v2.permisos pe JOIN doctor_v2.personal p ON p.id=pe.personal_id LEFT JOIN doctor_v2.permiso_tipos t ON t.codigo=pe.tipo WHERE pe.desde<=$2 AND pe.hasta>=$1 AND ($3 IS NULL OR pe.personal_id=$3) ORDER BY pe.desde,pe.folio$q$;
 WHEN 'JORNADAS' THEN q:=$q$SELECT j.id,j.personal_id,p.nombres||' '||p.apellidos nombre,p.rol,j.fecha,to_char(j.inicio AT TIME ZONE 'America/El_Salvador','YYYY-MM-DD HH24:MI:SS') inicio,to_char(j.inicio_almuerzo AT TIME ZONE 'America/El_Salvador','YYYY-MM-DD HH24:MI:SS') inicio_almuerzo,to_char(j.fin_almuerzo AT TIME ZONE 'America/El_Salvador','YYYY-MM-DD HH24:MI:SS') fin_almuerzo,to_char(j.fin AT TIME ZONE 'America/El_Salvador','YYYY-MM-DD HH24:MI:SS') fin,j.total_horas_trabajadas,j.editado_por_admin,j.admin_editor_nombre,j.motivo_edicion,j.salida_anticipada_aprobada,j.lat_inicio,j.lng_inicio,j.lat_almuerzo,j.lng_almuerzo,j.lat_fin_almuerzo,j.lng_fin_almuerzo,j.lat_fin,j.lng_fin,j.sitio_inicio,j.sitio_fin FROM doctor_v2.jornadas j JOIN doctor_v2.personal p ON p.id=j.personal_id WHERE j.fecha BETWEEN $1 AND $2 AND ($3 IS NULL OR j.personal_id=$3) ORDER BY j.fecha,j.personal_id$q$;
 WHEN 'INCIDENCIAS' THEN q:=$q$SELECT i.folio,i.reportado_por personal_id,p.nombres||' '||p.apellidos nombre,i.sucursal_id,s.nombre sucursal,i.servicio,i.reportado_en,i.estado,i.motivo,i.nota_seguimiento,i.resolucion_publica,doctor_v2.formulario_legible_p5(i.formulario)->'Respuestas' respuestas,i.fotos_urls FROM doctor_v2.incidencias i LEFT JOIN doctor_v2.personal p ON p.id=i.reportado_por LEFT JOIN doctor_v2.sucursales s ON s.id=i.sucursal_id WHERE i.reportado_en >= ($1::timestamp AT TIME ZONE 'America/El_Salvador') AND i.reportado_en < (($2+1)::timestamp AT TIME ZONE 'America/El_Salvador') AND ($3 IS NULL OR i.reportado_por=$3) ORDER BY i.reportado_en,i.folio$q$;
 WHEN 'RUTAS_ASIGNADAS' THEN q:=$q$SELECT r.id ruta_id,r.fecha,r.asignada_a personal_id,p.nombres||' '||p.apellidos nombre,r.asignada_por,r.estado,rs.id asignacion_id,rs.orden,rs.sucursal_id,s.codigo_excel,s.nombre sucursal,s.tipo servicio,rs.supervisor_id,rs.tipo_visita,rs.visitado_en FROM doctor_v2.rutas r JOIN doctor_v2.ruta_sitios rs ON rs.ruta_id=r.id JOIN doctor_v2.personal p ON p.id=r.asignada_a JOIN doctor_v2.sucursales s ON s.id=rs.sucursal_id WHERE r.fecha BETWEEN $1 AND $2 AND ($3 IS NULL OR r.asignada_a=$3) ORDER BY r.fecha,r.id,rs.orden,rs.id$q$;
 WHEN 'VISITAS' THEN q:=$q$SELECT rs.id,rs.visitado_por personal_id,p.nombres||' '||p.apellidos nombre,r.fecha,rs.sucursal_id,s.nombre sucursal,s.tipo servicio,rs.visitado_en,rs.visita_gps,rs.visita_nota FROM doctor_v2.ruta_sitios rs JOIN doctor_v2.rutas r ON r.id=rs.ruta_id JOIN doctor_v2.sucursales s ON s.id=rs.sucursal_id LEFT JOIN doctor_v2.personal p ON p.id=rs.visitado_por WHERE r.fecha BETWEEN $1 AND $2 AND rs.visitado_en IS NOT NULL AND ($3 IS NULL OR rs.visitado_por=$3) ORDER BY r.fecha,rs.id$q$;
 WHEN 'RUTAS_GPS' THEN q:=$q$SELECT r.usuario_id personal_id,p.nombres||' '||p.apellidos nombre,r.fecha,r.numero_puntos,r.desde,r.hasta,r.puntos FROM doctor_v2.tracking_rutas_diarias r JOIN doctor_v2.personal p ON p.id=r.usuario_id WHERE r.fecha BETWEEN $1 AND $2 AND ($3 IS NULL OR r.usuario_id=$3) ORDER BY r.fecha,r.usuario_id$q$;
 WHEN 'SUCURSALES' THEN q:=$q$SELECT s.id,s.codigo_excel,s.nombre,s.tipo servicio,s.departamento_id,s.direccion,s.latitud,s.longitud,s.radio_m radio_metros,s.activo FROM doctor_v2.sucursales s WHERE $1 IS NOT NULL AND $2 IS NOT NULL AND ($3 IS NULL OR $3 IS NOT NULL) ORDER BY s.id$q$;
 WHEN 'PERSONAL' THEN q:=$q$SELECT p.id personal_id,p.nombres||' '||p.apellidos nombre,p.rol,p.departamento_id,p.supervisor_id,p.servicios,p.activo FROM doctor_v2.personal p WHERE $1 IS NOT NULL AND $2 IS NOT NULL AND ($3 IS NULL OR p.id=$3) ORDER BY p.id$q$;
 WHEN 'EXCEL_PENDIENTES' THEN q:=$q$SELECT x.id,x.archivo,x.hoja,x.fila,x.codigo_origen,x.nombre_origen,x.fecha,x.motivo,x.datos_origen FROM doctor_private.rh_excel_revision_20261216 x WHERE x.fecha BETWEEN $1 AND $2 AND $3 IS NULL ORDER BY x.fecha,x.id$q$;
 WHEN 'LOGS' THEN q:=$q$SELECT l.numero_log,l.fecha,l.hora,l.visitador_id personal_id,l.visitador_codigo,l.visitador_nombre,l.admin_id,l.admin_nombre,l.apartado,l.motivo FROM doctor_v2.logs_auditoria l WHERE l.fecha BETWEEN $1 AND $2 AND ($3 IS NULL OR l.visitador_id=$3) ORDER BY l.numero_log$q$;
 ELSE RAISE EXCEPTION 'Tipo de reporte no disponible';
 END CASE;
 EXECUTE 'SELECT coalesce(jsonb_agg(to_jsonb(x)),''[]''::jsonb) FROM ('||q||' LIMIT 501 OFFSET $4)x' INTO filas USING p_desde,p_hasta,p_personal,p_offset;
 n:=jsonb_array_length(filas);
 RETURN jsonb_build_object('tipo',p_tipo,'rows',CASE WHEN n>500 THEN filas-500 ELSE filas END,'hay_mas',n>500,'siguiente',p_offset+500,'desde',p_desde,'hasta',p_hasta);
END $fn$;
REVOKE ALL ON FUNCTION public.doctor_panel_reporte(text,text,date,date,text,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.doctor_panel_reporte(text,text,date,date,text,integer) TO anon,authenticated;
