CREATE OR REPLACE FUNCTION public.doctor_v2_archivo_hibrido(p_token text, p_tipo text, p_usuario text DEFAULT NULL::text, p_desde date DEFAULT NULL::date, p_hasta date DEFAULT NULL::date, p_clave text DEFAULT NULL::text, p_pagina integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;usuario text;v_desde date:=coalesce(p_desde,(now() AT TIME ZONE 'America/El_Salvador')::date-7);
 v_hasta date:=coalesce(p_hasta,(now() AT TIME ZONE 'America/El_Salvador')::date);vivo jsonb;refs jsonb;v_rol text;
BEGIN
 IF p_token IS NULL OR p_token!~'^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Sesión inválida';END IF;
 SELECT * INTO a FROM doctor_v2.contexto_sesion(encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex'),'boot');
 IF NOT FOUND OR a.cambio_obligatorio THEN RAISE EXCEPTION 'Inicia sesión y completa tu acceso';END IF;
 IF p_tipo NOT IN('RUTAS_GPS','JORNADAS_MARCACIONES','INCIDENCIAS','FOTOS_INCIDENCIAS','PERMISOS','LOGS') OR v_hasta<v_desde OR v_hasta-v_desde>366 OR p_pagina NOT BETWEEN 0 AND 10000 THEN RAISE EXCEPTION 'Consulta inválida';END IF;
 usuario:=CASE WHEN p_tipo='LOGS' AND a.rol='admin' AND p_usuario IS NULL THEN NULL ELSE coalesce(p_usuario,a.personal_id) END;
 IF p_tipo='LOGS' AND a.rol<>'admin' THEN RAISE EXCEPTION 'Solo Admin consulta logs';END IF;
 IF a.rol NOT IN('admin','monitoreo','gerencia','gerente_incidencias') AND(usuario<>a.personal_id AND NOT(a.rol='supervisor' AND EXISTS(SELECT FROM doctor_v2.personal WHERE id=usuario AND supervisor_id=a.personal_id))) THEN RAISE EXCEPTION 'Usuario fuera de tu alcance';END IF;
 -- Gerencia se limita a incidencias escaladas; su filtro se aplica también a los índices.
 IF (a.rol='gerente_incidencias' AND p_tipo NOT IN('INCIDENCIAS','FOTOS_INCIDENCIAS')) OR (a.rol='gerencia' AND p_tipo NOT IN('INCIDENCIAS','FOTOS_INCIDENCIAS','RUTAS_GPS','JORNADAS_MARCACIONES')) THEN RAISE EXCEPTION 'Tipo fuera de tu alcance';END IF;
 WITH datos AS(
 SELECT j.id::text clave,to_jsonb(j) datos FROM doctor_v2.jornadas j WHERE p_tipo='JORNADAS_MARCACIONES' AND j.personal_id=usuario AND j.fecha BETWEEN v_desde AND v_hasta
 UNION ALL SELECT r.usuario_id||'|'||r.fecha,to_jsonb(r) FROM doctor_v2.tracking_rutas_diarias r WHERE p_tipo='RUTAS_GPS' AND r.usuario_id=usuario AND r.fecha BETWEEN v_desde AND v_hasta
 UNION ALL SELECT i.folio,doctor_v2.archivo_snapshot_p3('INCIDENCIAS',i.folio) FROM doctor_v2.incidencias i WHERE p_tipo='INCIDENCIAS' AND i.reportado_por=usuario AND(i.reportado_en AT TIME ZONE 'America/El_Salvador')::date BETWEEN v_desde AND v_hasta
 AND(a.rol NOT IN('gerencia','gerente_incidencias') OR EXISTS(SELECT FROM doctor_v2.incidencia_escalamientos e WHERE e.folio=i.folio) AND(a.rol='gerencia' OR doctor_v2.alcance_gerente_incidencia(a.personal_id,i.folio)))
 UNION ALL SELECT p.folio,doctor_v2.archivo_snapshot_p3('PERMISOS',p.folio) FROM doctor_v2.permisos p WHERE p_tipo='PERMISOS' AND p.personal_id=usuario AND p.desde<=v_hasta AND p.hasta>=v_desde
 UNION ALL SELECT l.numero_log::text,to_jsonb(l) FROM doctor_v2.logs_auditoria l WHERE p_tipo='LOGS' AND (usuario IS NULL OR l.visitador_id IS NOT DISTINCT FROM usuario) AND l.fecha BETWEEN v_desde AND v_hasta
 UNION ALL SELECT c.clave,c.contexto FROM doctor_v2.evidencias_meta_p3 c WHERE p_tipo='FOTOS_INCIDENCIAS' AND c.contexto->>'usuario_id'=usuario AND(c.fecha_dato AT TIME ZONE 'America/El_Salvador')::date BETWEEN v_desde AND v_hasta
 AND(a.rol NOT IN('visitador','supervisor') OR coalesce(c.contexto->>'visibilidad','CAMPO')='CAMPO')
 AND(a.rol NOT IN('gerencia','gerente_incidencias') OR c.contexto->>'folio' IS NOT NULL AND doctor_v2.alcance_gerente_incidencia(a.personal_id,c.contexto->>'folio'))
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('clave',d.clave,'datos',doctor_v2.filtrar_archivo_p3(a.rol,p_tipo,d.datos)) ORDER BY d.clave),'[]') INTO vivo FROM(
 SELECT * FROM datos WHERE p_clave IS NULL OR clave=p_clave ORDER BY clave LIMIT 50 OFFSET p_pagina*50)d;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',q.id,'tipo',q.tipo_dato,'drive_file_id',q.drive_file_id,'sha256',q.huella,'foto_drive_id',q.foto_drive_id,'foto_sha256',q.huella_foto,'bucket',q.bucket,'storage_path',q.storage_path,'claves',q.claves) ORDER BY q.created_at,q.id),'[]')
 INTO refs FROM(
 SELECT b.*,jsonb_agg(x.clave ORDER BY x.clave) claves FROM doctor_v2.historico_drive_index b JOIN doctor_v2.archivo_semanal_items_p3 x ON x.indice_id=b.id
 WHERE b.estado='VERIFICADO' AND b.tipo_dato=p_tipo AND ((p_tipo='LOGS' AND a.rol='admin' AND usuario IS NULL) OR coalesce(x.contexto->>'usuario_id',x.usuario_id)=usuario)
 AND(a.rol NOT IN('visitador','supervisor') OR coalesce(x.contexto->>'visibilidad','CAMPO')='CAMPO')
 AND(x.fecha_dato AT TIME ZONE 'America/El_Salvador')::date BETWEEN v_desde AND v_hasta AND(p_clave IS NULL OR x.clave=p_clave)
 AND(a.rol NOT IN('gerencia','gerente_incidencias') OR (a.rol='gerencia' AND p_tipo IN('RUTAS_GPS','JORNADAS_MARCACIONES')) OR x.contexto->>'folio' IS NOT NULL AND EXISTS(SELECT FROM doctor_v2.incidencia_escalamientos e WHERE e.folio=x.contexto->>'folio')
 AND(a.rol='gerencia' OR doctor_v2.alcance_gerente_incidencia(a.personal_id,x.contexto->>'folio')))
 AND CASE p_tipo
 WHEN 'INCIDENCIAS' THEN EXISTS(SELECT FROM doctor_v2.incidencias src WHERE src.folio=x.clave AND greatest(src.reportado_en,src.actualizado_en)<=x.fecha_dato)
 WHEN 'JORNADAS_MARCACIONES' THEN EXISTS(SELECT FROM doctor_v2.jornadas src WHERE src.id=x.clave::bigint AND greatest(src.fin,src.archivo_actualizado_en)<=x.fecha_dato)
 WHEN 'RUTAS_GPS' THEN EXISTS(SELECT FROM doctor_v2.tracking_rutas_diarias src WHERE src.usuario_id=x.usuario_id AND src.fecha=split_part(x.clave,'|',2)::date AND src.actualizado_en<=x.fecha_dato) OR b.purgado_en IS NOT NULL
 WHEN 'PERMISOS' THEN EXISTS(SELECT FROM doctor_v2.permisos src WHERE src.folio=x.clave AND src.resuelto_en<=x.fecha_dato)
 ELSE true END
 GROUP BY b.id ORDER BY b.created_at,b.id LIMIT 50 OFFSET p_pagina*50)q;
 RETURN jsonb_build_object('ok',true,'version','archivo-semanal-v3','usuario_id',usuario,'rol',a.rol,'tipo',p_tipo,'vivos',vivo,'archivos',refs,'pagina',p_pagina,'page_size',50,'puede_haber_mas',jsonb_array_length(vivo)=50 OR jsonb_array_length(refs)=50);
END $function$
;
CREATE OR REPLACE FUNCTION public.doctor_web_archivo_consulta(p_token text, p_tipo text, p_usuario text DEFAULT NULL::text, p_desde date DEFAULT NULL::date, p_hasta date DEFAULT NULL::date, p_clave text DEFAULT NULL::text, p_pagina integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;usuario text;v_desde date:=coalesce(p_desde,(now() AT TIME ZONE 'America/El_Salvador')::date-7);
 v_hasta date:=coalesce(p_hasta,(now() AT TIME ZONE 'America/El_Salvador')::date);vivo jsonb;refs jsonb;v_rol text;
BEGIN
 IF p_token IS NULL OR p_token!~'^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Sesión inválida';END IF;
 SELECT * INTO a FROM doctor_v2.contexto_sesion(encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex'),'boot');
 IF NOT FOUND OR a.cambio_obligatorio THEN RAISE EXCEPTION 'Inicia sesión y completa tu acceso';END IF;
 IF p_tipo NOT IN('RUTAS_GPS','JORNADAS_MARCACIONES','INCIDENCIAS','FOTOS_INCIDENCIAS','PERMISOS','LOGS') OR v_hasta<v_desde OR v_hasta-v_desde>366 OR p_pagina NOT BETWEEN 0 AND 10000 THEN RAISE EXCEPTION 'Consulta inválida';END IF;
 usuario:=CASE WHEN p_usuario IS NULL AND a.rol IN('admin','monitoreo','supervisor','gerencia','gerente_incidencias') THEN NULL ELSE coalesce(p_usuario,a.personal_id) END;
 IF p_tipo='LOGS' AND a.rol<>'admin' THEN RAISE EXCEPTION 'Solo Admin consulta logs';END IF;
 IF a.rol NOT IN('admin','monitoreo','gerencia','gerente_incidencias') AND(usuario<>a.personal_id AND NOT(a.rol='supervisor' AND EXISTS(SELECT FROM doctor_v2.personal WHERE id=usuario AND supervisor_id=a.personal_id))) THEN RAISE EXCEPTION 'Usuario fuera de tu alcance';END IF;
 -- Gerencia se limita a incidencias escaladas; su filtro se aplica también a los índices.
 IF (a.rol='gerente_incidencias' AND p_tipo NOT IN('INCIDENCIAS','FOTOS_INCIDENCIAS')) OR (a.rol='gerencia' AND p_tipo NOT IN('INCIDENCIAS','FOTOS_INCIDENCIAS','RUTAS_GPS','JORNADAS_MARCACIONES')) THEN RAISE EXCEPTION 'Tipo fuera de tu alcance';END IF;
 WITH datos AS(
 SELECT j.id::text clave,to_jsonb(j) datos FROM doctor_v2.jornadas j WHERE p_tipo='JORNADAS_MARCACIONES' AND ((j.personal_id=usuario) OR (usuario IS NULL AND (a.rol IN('admin','monitoreo','gerencia','gerente_incidencias') OR j.personal_id=a.personal_id OR a.rol='supervisor' AND EXISTS(SELECT FROM doctor_v2.personal scope WHERE scope.id=j.personal_id AND scope.supervisor_id=a.personal_id)))) AND j.fecha BETWEEN v_desde AND v_hasta
 UNION ALL SELECT r.usuario_id||'|'||r.fecha,to_jsonb(r) FROM doctor_v2.tracking_rutas_diarias r WHERE p_tipo='RUTAS_GPS' AND ((r.usuario_id=usuario) OR (usuario IS NULL AND (a.rol IN('admin','monitoreo','gerencia','gerente_incidencias') OR r.usuario_id=a.personal_id OR a.rol='supervisor' AND EXISTS(SELECT FROM doctor_v2.personal scope WHERE scope.id=r.usuario_id AND scope.supervisor_id=a.personal_id)))) AND r.fecha BETWEEN v_desde AND v_hasta
 UNION ALL SELECT i.folio,doctor_v2.archivo_snapshot_p3('INCIDENCIAS',i.folio) FROM doctor_v2.incidencias i WHERE p_tipo='INCIDENCIAS' AND ((i.reportado_por=usuario) OR (usuario IS NULL AND (a.rol IN('admin','monitoreo','gerencia','gerente_incidencias') OR i.reportado_por=a.personal_id OR a.rol='supervisor' AND EXISTS(SELECT FROM doctor_v2.personal scope WHERE scope.id=i.reportado_por AND scope.supervisor_id=a.personal_id)))) AND(i.reportado_en AT TIME ZONE 'America/El_Salvador')::date BETWEEN v_desde AND v_hasta
 AND(a.rol NOT IN('gerencia','gerente_incidencias') OR EXISTS(SELECT FROM doctor_v2.incidencia_escalamientos e WHERE e.folio=i.folio) AND(a.rol='gerencia' OR doctor_v2.alcance_gerente_incidencia(a.personal_id,i.folio)))
 UNION ALL SELECT p.folio,doctor_v2.archivo_snapshot_p3('PERMISOS',p.folio) FROM doctor_v2.permisos p WHERE p_tipo='PERMISOS' AND ((p.personal_id=usuario) OR (usuario IS NULL AND (a.rol IN('admin','monitoreo','gerencia','gerente_incidencias') OR p.personal_id=a.personal_id OR a.rol='supervisor' AND EXISTS(SELECT FROM doctor_v2.personal scope WHERE scope.id=p.personal_id AND scope.supervisor_id=a.personal_id)))) AND p.desde<=v_hasta AND p.hasta>=v_desde
 UNION ALL SELECT l.numero_log::text,to_jsonb(l) FROM doctor_v2.logs_auditoria l WHERE p_tipo='LOGS' AND (usuario IS NULL OR l.visitador_id IS NOT DISTINCT FROM usuario) AND l.fecha BETWEEN v_desde AND v_hasta
 UNION ALL SELECT c.clave,c.contexto FROM doctor_v2.evidencias_meta_p3 c WHERE p_tipo='FOTOS_INCIDENCIAS' AND ((c.contexto->>'usuario_id'=usuario) OR (usuario IS NULL AND (a.rol IN('admin','monitoreo','gerencia','gerente_incidencias') OR c.contexto->>'usuario_id'=a.personal_id OR a.rol='supervisor' AND EXISTS(SELECT FROM doctor_v2.personal scope WHERE scope.id=c.contexto->>'usuario_id' AND scope.supervisor_id=a.personal_id)))) AND(c.fecha_dato AT TIME ZONE 'America/El_Salvador')::date BETWEEN v_desde AND v_hasta
 AND(a.rol NOT IN('visitador','supervisor') OR coalesce(c.contexto->>'visibilidad','CAMPO')='CAMPO')
 AND(a.rol NOT IN('gerencia','gerente_incidencias') OR c.contexto->>'folio' IS NOT NULL AND doctor_v2.alcance_gerente_incidencia(a.personal_id,c.contexto->>'folio'))
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('clave',d.clave,'datos',doctor_v2.filtrar_archivo_p3(a.rol,p_tipo,d.datos)) ORDER BY d.clave),'[]') INTO vivo FROM(
 SELECT * FROM datos WHERE p_clave IS NULL OR clave=p_clave ORDER BY clave LIMIT 50 OFFSET p_pagina*50)d;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',q.id,'tipo',q.tipo_dato,'drive_file_id',q.drive_file_id,'sha256',q.huella,'foto_drive_id',q.foto_drive_id,'foto_sha256',q.huella_foto,'bucket',q.bucket,'storage_path',q.storage_path,'claves',q.claves) ORDER BY q.created_at,q.id),'[]')
 INTO refs FROM(
 SELECT b.*,jsonb_agg(x.clave ORDER BY x.clave) claves FROM doctor_v2.historico_drive_index b JOIN doctor_v2.archivo_semanal_items_p3 x ON x.indice_id=b.id
 WHERE b.estado='VERIFICADO' AND b.tipo_dato=p_tipo AND ((coalesce(x.contexto->>'usuario_id',x.usuario_id)=usuario) OR (usuario IS NULL AND (a.rol IN('admin','monitoreo','gerencia','gerente_incidencias') OR coalesce(x.contexto->>'usuario_id',x.usuario_id)=a.personal_id OR a.rol='supervisor' AND EXISTS(SELECT FROM doctor_v2.personal scope WHERE scope.id=coalesce(x.contexto->>'usuario_id',x.usuario_id) AND scope.supervisor_id=a.personal_id))))
 AND(a.rol NOT IN('visitador','supervisor') OR coalesce(x.contexto->>'visibilidad','CAMPO')='CAMPO')
 AND(x.fecha_dato AT TIME ZONE 'America/El_Salvador')::date BETWEEN v_desde AND v_hasta AND(p_clave IS NULL OR x.clave=p_clave)
 AND(a.rol NOT IN('gerencia','gerente_incidencias') OR (a.rol='gerencia' AND p_tipo IN('RUTAS_GPS','JORNADAS_MARCACIONES')) OR x.contexto->>'folio' IS NOT NULL AND EXISTS(SELECT FROM doctor_v2.incidencia_escalamientos e WHERE e.folio=x.contexto->>'folio')
 AND(a.rol='gerencia' OR doctor_v2.alcance_gerente_incidencia(a.personal_id,x.contexto->>'folio')))
 AND CASE p_tipo
 WHEN 'INCIDENCIAS' THEN EXISTS(SELECT FROM doctor_v2.incidencias src WHERE src.folio=x.clave AND greatest(src.reportado_en,src.actualizado_en)<=x.fecha_dato)
 WHEN 'JORNADAS_MARCACIONES' THEN EXISTS(SELECT FROM doctor_v2.jornadas src WHERE src.id=x.clave::bigint AND greatest(src.fin,src.archivo_actualizado_en)<=x.fecha_dato)
 WHEN 'RUTAS_GPS' THEN EXISTS(SELECT FROM doctor_v2.tracking_rutas_diarias src WHERE src.usuario_id=x.usuario_id AND src.fecha=split_part(x.clave,'|',2)::date AND src.actualizado_en<=x.fecha_dato) OR b.purgado_en IS NOT NULL
 WHEN 'PERMISOS' THEN EXISTS(SELECT FROM doctor_v2.permisos src WHERE src.folio=x.clave AND src.resuelto_en<=x.fecha_dato)
 ELSE true END
 GROUP BY b.id ORDER BY b.created_at,b.id LIMIT 50 OFFSET p_pagina*50)q;
 RETURN jsonb_build_object('ok',true,'version','archivo-semanal-v3','usuario_id',usuario,'rol',a.rol,'tipo',p_tipo,'vivos',vivo,'archivos',refs,'pagina',p_pagina,'page_size',50,'puede_haber_mas',jsonb_array_length(vivo)=50 OR jsonb_array_length(refs)=50);
END $function$
;
