-- Complementos de lectura del Panel Web. Conserva los contratos de Parte 1.
CREATE OR REPLACE FUNCTION public.programar_fin_semana_batch(p_token text,p_programacion jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $f$
DECLARE fila jsonb;guardadas integer:=0;errores jsonb:='[]';a record;
BEGIN
 SELECT * INTO a FROM doctor_private.actor_v30(p_token);
 IF a.rol NOT IN('admin','monitoreo','supervisor') OR jsonb_typeof(p_programacion) IS DISTINCT FROM 'array' OR jsonb_array_length(p_programacion)>400 THEN RAISE EXCEPTION 'Programación no autorizada o lote mayor de 400';END IF;
 FOR fila IN SELECT value FROM jsonb_array_elements(p_programacion) LOOP
 BEGIN
 PERFORM public.programar_fin_semana(p_token,fila->>'usuario_id',(fila->>'fecha')::date,fila->>'duracion');guardadas:=guardadas+1;
 EXCEPTION WHEN OTHERS THEN errores:=errores||jsonb_build_array(jsonb_build_object('usuario_id',fila->>'usuario_id','fecha',fila->>'fecha','error',SQLERRM));END;
 END LOOP;
 RETURN jsonb_build_object('guardadas',guardadas,'errores',errores);
END $f$;
REVOKE ALL ON FUNCTION public.programar_fin_semana_batch(text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.programar_fin_semana_batch(text,jsonb) TO anon,authenticated;
CREATE OR REPLACE FUNCTION public.panel_v30_contexto(p_token text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $f$
DECLARE a record;hoy date:=(now() AT TIME ZONE 'America/El_Salvador')::date;sabado date;personal jsonb;sitios jsonb;programacion jsonb;
BEGIN
 SELECT * INTO a FROM doctor_private.actor_v30(p_token);
 sabado:=hoy+((6-extract(isodow FROM hoy)::int+7)%7);
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'nombre',concat_ws(' ',p.nombres,p.apellidos),'rol',p.rol,'supervisor_id',p.supervisor_id,'departamento_id',p.departamento_id,'servicios',p.servicios) ORDER BY p.id),'[]') INTO personal
 FROM doctor_v2.personal p WHERE p.activo AND p.eliminado_en IS NULL AND p.rol IN('visitador','supervisor','radiologo')
 AND(a.rol IN('admin','monitoreo','gerencia') OR p.id=a.usuario_id OR a.rol='supervisor' AND p.supervisor_id=a.usuario_id);
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'nombre',s.nombre,'servicio',s.tipo,'departamento_id',s.departamento_id,'lat',s.latitud,'lng',s.longitud) ORDER BY s.id),'[]') INTO sitios
 FROM doctor_v2.sucursales s WHERE s.activo AND s.eliminado_en IS NULL AND a.rol IN('admin','monitoreo','supervisor');
 SELECT coalesce(jsonb_agg(jsonb_build_object('usuario_id',p.usuario_id,'fecha',p.fecha,'duracion',p.duracion)),'[]') INTO programacion
 FROM doctor_v2.programacion_fin_semana p WHERE p.fecha IN(sabado,sabado+1)
 AND(a.rol IN('admin','monitoreo') OR p.usuario_id=a.usuario_id OR a.rol='supervisor' AND EXISTS(SELECT FROM doctor_v2.personal x WHERE x.id=p.usuario_id AND x.supervisor_id=a.usuario_id));
 RETURN jsonb_build_object('hoy',hoy,'viernes',extract(isodow FROM hoy)=5,'sabado',sabado,'domingo',sabado+1,'actor',jsonb_build_object('id',a.usuario_id,'rol',a.rol),'personal',personal,'sitios',sitios,'programacion',programacion,
 'departamentos',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'nombre',nombre) ORDER BY nombre),'[]') FROM doctor_v2.departamentos),
 'servicios',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'nombre',nombre,'icono',icono) ORDER BY nombre),'[]') FROM doctor_v2.servicios WHERE activo),
 'enlaces',public.formularios_enlaces_operar(p_token,'listar'),
 'archivo_diario',(SELECT jsonb_build_object('worker_habilitado',worker_habilitado,'lector_hibrido_listo',lector_hibrido_listo,'purga_habilitada',purga_habilitada,'endpoint_lector',endpoint_lector,'retencion_horas',retencion_horas)FROM doctor_v2.archivo_diario_config WHERE id));
END $f$;

CREATE OR REPLACE FUNCTION public.panel_v30_incidencia(p_token text,p_folio text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $f$
DECLARE a record;i doctor_v2.incidencias%ROWTYPE;rol_reportante text;sup text;cabecera jsonb;fotos jsonb;historial jsonb;
BEGIN
 SELECT * INTO a FROM doctor_private.actor_v30(p_token);
 SELECT * INTO i FROM doctor_v2.incidencias WHERE folio=p_folio;
 IF NOT FOUND THEN RAISE EXCEPTION 'Incidencia no encontrada';END IF;
 SELECT p.rol,p.supervisor_id INTO rol_reportante,sup FROM doctor_v2.personal p WHERE p.id=i.reportado_por;
 IF NOT(a.rol IN('admin','monitoreo') OR a.usuario_id=i.reportado_por OR a.rol='supervisor' AND sup=a.usuario_id
 OR a.rol='gerencia' AND EXISTS(SELECT FROM doctor_v2.incidencia_escalamientos WHERE folio=i.folio)
 OR a.rol='gerente_incidencias' AND doctor_v2.alcance_gerente_incidencia(a.usuario_id,i.folio)) THEN RAISE EXCEPTION 'Incidencia fuera de alcance';END IF;
 SELECT jsonb_build_object('visitador_id',p.id,'visitador',concat_ws(' ',p.nombres,p.apellidos),'rol_reportante',p.rol,'supervisor_id',s.id,'supervisor',concat_ws(' ',s.nombres,s.apellidos),'sitio_id',b.id,'sitio',b.nombre,'departamento',d.nombre,'departamento_id',d.id,'servicio',coalesce(i.servicio,b.tipo)) INTO cabecera
 FROM doctor_v2.personal p LEFT JOIN doctor_v2.personal s ON s.id=p.supervisor_id LEFT JOIN doctor_v2.sucursales b ON b.id=i.sucursal_id LEFT JOIN doctor_v2.departamentos d ON d.id=b.departamento_id WHERE p.id=i.reportado_por;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',f.id,'slot',f.slot,'nombre',f.nombre,'bucket',f.bucket,'storage_path',f.storage_path,'uri','storage://'||f.bucket||'/'||f.storage_path) ORDER BY f.slot),'[]') INTO fotos
 FROM doctor_v2.incidencia_fotos_v30 f WHERE f.incidencia_id=i.folio AND f.confirmado_en IS NOT NULL;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',m.id,'autor',coalesce(m.autor_nombre,concat_ws(' ',p.nombres,p.apellidos)),'rol',coalesce(m.autor_rol,p.rol),'texto',m.texto,'fecha',m.creado_en,'visibilidad',m.visibilidad,'accion',m.accion,
 'adjunto',(SELECT jsonb_build_object('bucket',x.storage_bucket,'storage_path',coalesce(x.storage_path,x.ruta),'nombre',x.nombre,'uri','storage://'||x.storage_bucket||'/'||coalesce(x.storage_path,x.ruta)) FROM doctor_v2.incidencia_mensaje_adjuntos x WHERE x.mensaje_id=m.id AND x.confirmado_en IS NOT NULL)) ORDER BY m.creado_en,m.id),'[]') INTO historial
 FROM doctor_v2.incidencia_mensajes m LEFT JOIN doctor_v2.personal p ON p.id=m.autor_id WHERE m.folio=i.folio AND(a.rol NOT IN('visitador','supervisor') OR m.visibilidad='CAMPO');
 RETURN jsonb_build_object('folio',i.folio,'estado',i.estado,'fecha',i.reportado_en,'actualizado_en',i.actualizado_en,'cabecera',cabecera,'motivo',i.motivo,'respuestas',coalesce(i.formulario->'Respuestas',i.formulario),
 'comentario',i.formulario->>'Comentario_Breve','etiquetas',doctor_v2.etiquetas_formulario_p5(i.formulario)||coalesce(i.formulario->'_etiquetas','{}'),'fotos',fotos,'historial',historial,'reportado_por',i.reportado_por,
 'puede_gestionar',a.rol IN('admin','monitoreo'),'puede_actualizar',a.rol IN('visitador','supervisor') AND a.usuario_id=i.reportado_por,'puede_resolver_gerencia',a.rol IN('gerencia','gerente_incidencias') AND i.estado='ESCALADA_GERENCIA');
END $f$;

CREATE OR REPLACE FUNCTION public.formularios_enlaces_operar(p_token text,p_accion text,p_datos jsonb DEFAULT '{}') RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $f$
DECLARE a record;r jsonb;
BEGIN
 SELECT * INTO a FROM doctor_private.actor_v30(p_token);
 IF p_accion='listar' THEN
 SELECT coalesce(jsonb_agg(to_jsonb(f) ORDER BY orden,titulo),'[]') INTO r FROM doctor_v2.formularios_enlaces f WHERE f.activo OR a.rol='admin';RETURN r;
 END IF;
 IF a.rol<>'admin' THEN RAISE EXCEPTION 'Solo Admin administra enlaces externos';END IF;
 IF p_accion='eliminar' THEN
 UPDATE doctor_v2.formularios_enlaces SET activo=false,actualizado_en=clock_timestamp() WHERE id=(p_datos->>'id')::uuid RETURNING to_jsonb(formularios_enlaces.*) INTO r;
 IF NOT FOUND THEN RAISE EXCEPTION 'Enlace no encontrado';END IF;RETURN r;END IF;
 IF p_accion<>'guardar' THEN RAISE EXCEPTION 'Acción de enlaces desconocida';END IF;
 INSERT INTO doctor_v2.formularios_enlaces(id,titulo,url_externa,icono,activo,orden,creado_por)
 VALUES(coalesce((p_datos->>'id')::uuid,gen_random_uuid()),btrim(p_datos->>'titulo'),btrim(p_datos->>'url_externa'),coalesce(p_datos->>'icono','external-link'),coalesce((p_datos->>'activo')::boolean,true),coalesce((p_datos->>'orden')::integer,0),a.usuario_id)
 ON CONFLICT(id) DO UPDATE SET titulo=excluded.titulo,url_externa=excluded.url_externa,icono=excluded.icono,activo=excluded.activo,orden=excluded.orden,actualizado_en=clock_timestamp()
 RETURNING to_jsonb(formularios_enlaces.*) INTO r;RETURN r;
END $f$;

CREATE OR REPLACE FUNCTION public.archivo_diario_pendientes(p_limite integer DEFAULT 4) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $f$
 SELECT coalesce(jsonb_agg(jsonb_build_object('lote_id',b.id,'tipo',b.tipo,'sha256',b.sha256,'estado',b.estado,'json_canonico',CASE WHEN b.estado='PREPARADO' THEN b.documento::text END) ORDER BY b.created_at),'[]')
 FROM(SELECT * FROM doctor_v2.archivo_diario_lotes WHERE estado='PREPARADO' OR estado='VERIFICADO' AND EXISTS(SELECT FROM doctor_v2.archivo_diario_config WHERE id AND purga_habilitada) ORDER BY CASE WHEN estado='PREPARADO' THEN 0 ELSE 1 END,created_at LIMIT least(greatest(p_limite,1),10))b;
$f$;
REVOKE ALL ON FUNCTION public.archivo_diario_pendientes(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.archivo_diario_pendientes(integer) TO service_role;
REVOKE ALL ON FUNCTION public.panel_v30_contexto(text),public.panel_v30_incidencia(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.panel_v30_contexto(text),public.panel_v30_incidencia(text,text) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
