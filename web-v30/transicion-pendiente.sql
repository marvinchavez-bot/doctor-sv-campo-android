CREATE OR REPLACE FUNCTION doctor_v2.transicion_incidencia_p2(p_clave text, p_folio text, p_accion text, p_texto text, p_solicitud uuid, p_adjunto uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;i doctor_v2.incidencias%ROWTYPE;e doctor_v2.incidencia_eventos_p2%ROWTYPE;m doctor_v2.incidencia_mensajes%ROWTYPE;
 op text:=upper(p_accion);dest text[]:='{}';nuevo text;payload jsonb;gerencia boolean;file doctor_v2.incidencia_mensaje_adjuntos%ROWTYPE;prevflag text;
BEGIN
 SELECT * INTO a FROM doctor_v2.contexto_sesion(p_clave,'incidentUpdate');
 IF NOT FOUND OR a.cambio_obligatorio THEN RAISE EXCEPTION 'Inicia sesión y completa tu acceso';END IF;
 IF p_solicitud IS NULL OR nullif(btrim(p_texto),'') IS NULL OR length(p_texto)>6000 OR op NOT IN('PENDIENTE','SEGUIMIENTO','SOLICITAR_INFO','ACTUALIZAR_VISITADOR','ESCALAR_GERENCIA','RESOLVER_GERENCIA','FINALIZAR') THEN RAISE EXCEPTION 'Acción, comentario o solicitud inválidos';END IF;
 SELECT * INTO i FROM doctor_v2.incidencias WHERE folio=p_folio FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Incidencia no encontrada';END IF;
 payload:=jsonb_build_object('folio',p_folio,'accion',op,'texto',btrim(p_texto),'adjunto',p_adjunto);
 SELECT * INTO e FROM doctor_v2.incidencia_eventos_p2 WHERE actor_id=a.personal_id AND solicitud=p_solicitud;
 IF FOUND THEN
 IF e.payload<>payload THEN RAISE EXCEPTION 'Solicitud reutilizada con otros datos';END IF;
 RETURN jsonb_build_object('ok',true,'folio',e.folio,'estado',e.estado_nuevo,'evento',e.id,'ID','MSG-'||e.mensaje_id);
 END IF;
 IF i.estado IN('FINALIZADO','FINALIZADA') THEN RAISE EXCEPTION 'La incidencia está finalizada';END IF;
 gerencia:=EXISTS(SELECT FROM doctor_v2.incidencia_escalamientos WHERE folio=i.folio);
 IF op IN('PENDIENTE','SEGUIMIENTO','SOLICITAR_INFO','ESCALAR_GERENCIA','FINALIZAR') AND a.rol NOT IN('admin','monitoreo') THEN RAISE EXCEPTION 'Acción exclusiva de Admin y Monitor';END IF;
 IF op='ACTUALIZAR_VISITADOR' AND (a.rol NOT IN('visitador','supervisor') OR i.reportado_por<>a.personal_id) THEN RAISE EXCEPTION 'Solo el reportante puede actualizar su incidencia';END IF;
 IF op='RESOLVER_GERENCIA' AND (a.rol NOT IN('gerencia','gerente_incidencias') OR NOT gerencia OR i.estado<>'ESCALADA_GERENCIA' OR (a.rol='gerente_incidencias' AND NOT doctor_v2.alcance_gerente_incidencia(a.personal_id,i.folio))) THEN RAISE EXCEPTION 'Resolución fuera del alcance de Gerencia';END IF;
 IF gerencia AND op IN('PENDIENTE','SEGUIMIENTO','SOLICITAR_INFO','ACTUALIZAR_VISITADOR','ESCALAR_GERENCIA') THEN RAISE EXCEPTION 'La incidencia está en gestión de Gerencia';END IF;
 IF op='FINALIZAR' AND gerencia AND i.estado<>'RESUELTA_GERENCIA' THEN RAISE EXCEPTION 'Gerencia debe resolver antes del cierre';END IF;
 IF p_adjunto IS NOT NULL THEN
 SELECT * INTO file FROM doctor_v2.incidencia_mensaje_adjuntos WHERE solicitud=p_adjunto AND folio=i.folio AND autor_id=a.personal_id AND confirmado_en IS NOT NULL AND mensaje_id IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Adjunto no confirmado o ajeno a esta incidencia';END IF;
 END IF;
 nuevo:=CASE op WHEN 'PENDIENTE' THEN 'PENDIENTE' WHEN 'SEGUIMIENTO' THEN 'EN_SEGUIMIENTO' WHEN 'SOLICITAR_INFO' THEN 'REQUIERE_INFO_VISITADOR'
 WHEN 'ACTUALIZAR_VISITADOR' THEN 'INFO_ACTUALIZADA_VISITADOR' WHEN 'ESCALAR_GERENCIA' THEN 'ESCALADA_GERENCIA'
 WHEN 'RESOLVER_GERENCIA' THEN 'RESUELTA_GERENCIA' ELSE 'FINALIZADA' END;
 IF op IN('PENDIENTE','SEGUIMIENTO','SOLICITAR_INFO') THEN dest:=ARRAY[i.reportado_por];
 ELSIF op IN('ACTUALIZAR_VISITADOR','RESOLVER_GERENCIA') THEN
 SELECT coalesce(array_agg(p.id),'{}') INTO dest FROM doctor_v2.personal p WHERE p.activo AND p.eliminado_en IS NULL AND p.rol IN('admin','monitoreo') AND EXISTS(SELECT FROM doctor_v2.cuentas c WHERE c.personal_id=p.id AND c.activo);
 ELSIF op='ESCALAR_GERENCIA' THEN
 SELECT coalesce(array_agg(p.id),'{}') INTO dest FROM doctor_v2.personal p WHERE p.activo AND p.eliminado_en IS NULL AND(p.id=i.reportado_por OR p.rol='gerencia' OR(p.rol='gerente_incidencias' AND(i.servicio=ANY(p.servicios)))) AND EXISTS(SELECT FROM doctor_v2.cuentas c WHERE c.personal_id=p.id AND c.activo);
 ELSIF op='FINALIZAR' AND i.estado='RESUELTA_GERENCIA' THEN dest:=ARRAY[i.reportado_por];
 END IF;
 PERFORM set_config('doctor_v2.actor_id',a.personal_id,true);
 PERFORM set_config('doctor_v2.motivo',btrim(p_texto),true);
 prevflag:=current_setting('doctor_v2.transicion_p2',true);
 PERFORM set_config('doctor_v2.transicion_p2','on',true);
 IF op='ESCALAR_GERENCIA' THEN
 INSERT INTO doctor_v2.incidencia_escalamientos(folio,escalado_por,motivo) VALUES(i.folio,a.personal_id,btrim(p_texto));
 END IF;
 INSERT INTO doctor_v2.incidencia_mensajes(folio,autor_id,accion,texto,solicitud,visibilidad)
 VALUES(i.folio,a.personal_id,CASE WHEN op='FINALIZAR' THEN 'FINALIZAR' ELSE 'ACTUALIZAR' END,btrim(p_texto),p_solicitud,
 CASE WHEN op='FINALIZAR' AND i.estado='RESUELTA_GERENCIA' THEN 'CAMPO' WHEN op IN('RESOLVER_GERENCIA','ESCALAR_GERENCIA','FINALIZAR') THEN 'INTERNO' ELSE 'CAMPO' END) RETURNING * INTO m;
 IF file.solicitud IS NOT NULL THEN UPDATE doctor_v2.incidencia_mensaje_adjuntos SET mensaje_id=m.id WHERE solicitud=file.solicitud;END IF;
 UPDATE doctor_v2.incidencias SET estado=nuevo,actualizado_por=a.personal_id,actualizado_en=m.creado_en,nota_seguimiento=btrim(p_texto),
 resolucion_publica=CASE WHEN op='FINALIZAR' AND i.estado='RESUELTA_GERENCIA' THEN btrim(p_texto) ELSE resolucion_publica END,
 resuelto_publico_en=CASE WHEN op='FINALIZAR' AND i.estado='RESUELTA_GERENCIA' THEN m.creado_en ELSE resuelto_publico_en END WHERE folio=i.folio;
 INSERT INTO doctor_v2.incidencia_eventos_p2(folio,actor_id,solicitud,accion,payload,estado_anterior,estado_nuevo,mensaje_id,destinatarios)
 VALUES(i.folio,a.personal_id,p_solicitud,op,payload,i.estado,nuevo,m.id,dest) RETURNING * INTO e;
 INSERT INTO doctor_v2.notificaciones_gestion(destinatario_id,tipo,referencia,creado_en,leido_en)
 SELECT DISTINCT p.id,'ACTUALIZACION',i.folio,e.creado_en,NULL::timestamptz FROM doctor_v2.personal p
 WHERE p.id=ANY(dest) AND p.activo AND p.eliminado_en IS NULL AND EXISTS(SELECT FROM doctor_v2.cuentas c WHERE c.personal_id=p.id AND c.activo)
 ON CONFLICT(destinatario_id,tipo,referencia) DO UPDATE SET creado_en=excluded.creado_en,leido_en=NULL;
 PERFORM set_config('doctor_v2.transicion_p2',coalesce(prevflag,''),true);
 RETURN jsonb_build_object('ok',true,'folio',i.folio,'estado',nuevo,'evento',e.id,'ID','MSG-'||m.id,'storage_path',file.ruta);
END $function$
;
