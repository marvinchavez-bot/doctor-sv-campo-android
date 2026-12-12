-- Fecha original para consultas históricas; fecha_dato conserva la versión
-- modificada que protege la purga. No se habilita limpieza en esta migración.
ALTER TABLE doctor_v2.archivo_diario_items ADD COLUMN IF NOT EXISTS fecha_origen date;
CREATE INDEX IF NOT EXISTS archivo_diario_origen_v30 ON doctor_v2.archivo_diario_items(usuario_id,fecha_origen DESC,tipo);
ALTER TABLE doctor_v2.archivo_diario_fotos ADD COLUMN IF NOT EXISTS incidencia_id text;
ALTER TABLE doctor_v2.archivo_diario_fotos ADD COLUMN IF NOT EXISTS usuario_id text;
ALTER TABLE doctor_v2.archivo_diario_fotos ADD COLUMN IF NOT EXISTS visibilidad text NOT NULL DEFAULT 'CAMPO';
ALTER TABLE doctor_v2.archivo_diario_fotos ADD COLUMN IF NOT EXISTS mime text;

CREATE OR REPLACE FUNCTION public.archivo_diario_confirmar_foto(p_bucket text,p_path text,p_drive_file_id text,p_sha256_releido text,p_peso_bytes bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $f$
DECLARE o storage.objects%ROWTYPE;foto record;
BEGIN
 IF p_drive_file_id IS NULL OR p_drive_file_id!~'^[A-Za-z0-9_-]{10,200}$' OR p_sha256_releido IS NULL OR p_sha256_releido!~'^[a-f0-9]{64}$' OR p_peso_bytes IS NULL OR p_peso_bytes<=0 THEN RAISE EXCEPTION 'Confirmación de foto inválida';END IF;
 SELECT * INTO o FROM storage.objects WHERE bucket_id=p_bucket AND name=p_path;
 IF o.id IS NULL OR(o.metadata->>'size')::bigint IS DISTINCT FROM p_peso_bytes THEN RAISE EXCEPTION 'Foto de origen inexistente o tamaño distinto';END IF;
 SELECT x.* INTO foto FROM(
 SELECT f.incidencia_id folio,i.reportado_por usuario_id,f.sha256,'CAMPO'::text visibilidad,f.mime FROM doctor_v2.incidencia_fotos_v30 f JOIN doctor_v2.incidencias i ON i.folio=f.incidencia_id WHERE f.bucket=p_bucket AND f.storage_path=p_path
 UNION ALL SELECT f.folio,i.reportado_por,f.sha256,'CAMPO',f.mime FROM doctor_v2.incidencia_adjuntos f JOIN doctor_v2.incidencias i ON i.folio=f.folio WHERE f.storage_bucket=p_bucket AND coalesce(f.storage_path,f.ruta)=p_path
 UNION ALL SELECT f.folio,i.reportado_por,f.sha256,m.visibilidad,f.mime FROM doctor_v2.incidencia_mensaje_adjuntos f JOIN doctor_v2.incidencias i ON i.folio=f.folio LEFT JOIN doctor_v2.incidencia_mensajes m ON m.id=f.mensaje_id WHERE f.storage_bucket=p_bucket AND coalesce(f.storage_path,f.ruta)=p_path)x LIMIT 1;
 IF NOT FOUND OR foto.sha256 IS DISTINCT FROM p_sha256_releido THEN RAISE EXCEPTION 'Evidencia sin propietario o huella distinta del original';END IF;
 INSERT INTO doctor_v2.archivo_diario_fotos(bucket,storage_path,sha256,drive_file_id,peso_bytes,incidencia_id,usuario_id,visibilidad,mime)
 VALUES(p_bucket,p_path,p_sha256_releido,p_drive_file_id,p_peso_bytes,foto.folio,foto.usuario_id,coalesce(foto.visibilidad,'INTERNO'),foto.mime)
 ON CONFLICT(bucket,storage_path,sha256) DO UPDATE SET drive_file_id=excluded.drive_file_id,peso_bytes=excluded.peso_bytes,verificado_en=clock_timestamp(),incidencia_id=excluded.incidencia_id,usuario_id=excluded.usuario_id,visibilidad=excluded.visibilidad,mime=excluded.mime;
 RETURN jsonb_build_object('ok',true);
END $f$;
CREATE OR REPLACE FUNCTION public.archivo_diario_foto_consultar(p_token text,p_bucket text,p_path text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $f$
DECLARE a record;f doctor_v2.archivo_diario_fotos%ROWTYPE;
BEGIN
 SELECT * INTO a FROM doctor_private.actor_v30(p_token);
 SELECT * INTO f FROM doctor_v2.archivo_diario_fotos WHERE bucket=p_bucket AND storage_path=p_path AND verificado_en IS NOT NULL ORDER BY verificado_en DESC LIMIT 1;
 IF NOT FOUND OR NOT(a.rol IN('admin','monitoreo') OR f.usuario_id=a.usuario_id AND f.visibilidad='CAMPO' OR a.rol='supervisor' AND f.visibilidad='CAMPO' AND EXISTS(SELECT FROM doctor_v2.personal WHERE id=f.usuario_id AND supervisor_id=a.usuario_id)) THEN RAISE EXCEPTION 'Foto histórica fuera de alcance';END IF;
 RETURN jsonb_build_object('drive_file_id',f.drive_file_id,'sha256',f.sha256,'peso_bytes',f.peso_bytes,'mime',f.mime);
END $f$;
REVOKE ALL ON FUNCTION public.archivo_diario_foto_consultar(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.archivo_diario_foto_consultar(text,text,text) TO anon,authenticated;
REVOKE ALL ON FUNCTION public.archivo_diario_confirmar_foto(text,text,text,text,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.archivo_diario_confirmar_foto(text,text,text,text,bigint) TO service_role;
CREATE OR REPLACE FUNCTION public.archivo_diario_extraer(p_tipo text, p_fecha_hasta date DEFAULT NULL::date, p_limite integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_fecha date:=coalesce(p_fecha_hasta,(now() AT TIME ZONE 'America/El_Salvador')::date-1);corte timestamptz:=clock_timestamp()-interval '24 hours';
 x record;snapshot jsonb;v_huella text;items jsonb:='[]';metas jsonb:='[]';doc jsonb;id uuid:=gen_random_uuid();
BEGIN
 IF NOT(SELECT worker_habilitado FROM doctor_v2.archivo_diario_config WHERE archivo_diario_config.id) THEN RETURN jsonb_build_object('ok',false,'pendiente','Configura y verifica el worker Drive institucional antes de habilitarlo');END IF;
 IF p_tipo NOT IN('RUTAS_GPS','LOGS','JORNADAS_MARCACIONES','INCIDENCIAS') OR p_limite NOT BETWEEN 1 AND 100 OR v_fecha>=(now() AT TIME ZONE 'America/El_Salvador')::date THEN RAISE EXCEPTION 'Tipo/v_fecha/límite de exportación inválidos';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('archivo-diario-v30:'||p_tipo,0));
 FOR x IN
 WITH candidatos AS(
 SELECT r.usuario_id||'|'||r.fecha clave,r.usuario_id usuario,r.actualizado_en fecha_dato
 FROM doctor_v2.tracking_rutas_diarias r WHERE p_tipo='RUTAS_GPS' AND r.fecha<=v_fecha AND r.actualizado_en<corte
 AND NOT EXISTS(SELECT FROM doctor_v2.tracking_sesiones t WHERE t.personal_id=r.usuario_id AND t.fin IS NULL AND t.inicio<(r.fecha+1)::timestamp AT TIME ZONE 'America/El_Salvador')
 UNION ALL SELECT j.id::text,j.personal_id,greatest(j.fin,j.archivo_actualizado_en) FROM doctor_v2.jornadas j WHERE p_tipo='JORNADAS_MARCACIONES' AND j.fecha<=v_fecha AND j.fin<corte AND coalesce(j.archivo_actualizado_en,j.fin)<corte
 UNION ALL SELECT i.folio,i.reportado_por,coalesce(i.actualizado_en,i.reportado_en) FROM doctor_v2.incidencias i WHERE p_tipo='INCIDENCIAS' AND i.estado IN('FINALIZADA','FINALIZADO') AND coalesce(i.actualizado_en,i.reportado_en)<corte AND(coalesce(i.actualizado_en,i.reportado_en) AT TIME ZONE 'America/El_Salvador')::date<=v_fecha
 UNION ALL SELECT l.numero_log::text,l.visitador_id,(l.fecha+l.hora) AT TIME ZONE 'America/El_Salvador' FROM doctor_v2.logs_auditoria l WHERE p_tipo='LOGS' AND l.fecha<=v_fecha AND(l.fecha+l.hora) AT TIME ZONE 'America/El_Salvador'<corte)
 SELECT * FROM candidatos c WHERE NOT EXISTS(SELECT FROM doctor_v2.archivo_diario_items i JOIN doctor_v2.archivo_diario_lotes b ON b.id=i.lote_id WHERE i.tipo=p_tipo AND i.clave=c.clave AND i.fecha_dato>=c.fecha_dato AND b.estado IN('PREPARADO','VERIFICADO','PURGADO') AND i.estado<>'CAMBIO_ORIGEN') ORDER BY fecha_dato,clave LIMIT p_limite LOOP
  snapshot:=doctor_private.snapshot_diario_v30(p_tipo,x.clave);IF snapshot IS NULL THEN CONTINUE;END IF;
  v_huella:=encode(extensions.digest(convert_to(snapshot::text,'UTF8'),'sha256'),'hex');
  IF EXISTS(SELECT FROM doctor_v2.archivo_diario_items WHERE tipo=p_tipo AND clave=x.clave AND archivo_diario_items.huella=v_huella AND estado<>'CAMBIO_ORIGEN') THEN CONTINUE;END IF;
  items:=items||jsonb_build_array(jsonb_build_object('clave',x.clave,'usuario_id',x.usuario,'sha256',v_huella,'datos',snapshot));
  metas:=metas||jsonb_build_array(jsonb_build_object('clave',x.clave,'usuario',x.usuario,'fecha',x.fecha_dato,'huella',v_huella,'fecha_origen',CASE WHEN p_tipo='INCIDENCIAS' THEN ((snapshot#>>'{fila,reportado_en}')::timestamptz AT TIME ZONE 'America/El_Salvador')::date ELSE (snapshot#>>'{fila,fecha}')::date END));
 END LOOP;
 IF jsonb_array_length(items)=0 THEN RETURN jsonb_build_object('ok',true,'vacio',true,'tipo',p_tipo);END IF;
 doc:=jsonb_build_object('formato','doctorsv-diario-v30','id',id,'tipo',p_tipo,'fecha_hasta',v_fecha,'registros',items);
 IF octet_length(doc::text)>8*1024*1024 THEN RAISE EXCEPTION 'Lote mayor de 8 MiB: repite con un límite inferior, sin truncar datos';END IF;
 v_huella:=encode(extensions.digest(convert_to(doc::text,'UTF8'),'sha256'),'hex');
 INSERT INTO doctor_v2.archivo_diario_lotes(id,tipo,fecha_hasta,documento,sha256)VALUES(id,p_tipo,v_fecha,doc,v_huella);
 INSERT INTO doctor_v2.archivo_diario_items(lote_id,tipo,clave,usuario_id,fecha_dato,huella,fecha_origen)
 SELECT id,p_tipo,m->>'clave',m->>'usuario',(m->>'fecha')::timestamptz,m->>'huella',(m->>'fecha_origen')::date FROM jsonb_array_elements(metas)m
 ON CONFLICT(tipo,clave,huella) DO UPDATE SET lote_id=excluded.lote_id,estado='PENDIENTE',fecha_origen=excluded.fecha_origen;
 -- Escribir EXACTAMENTE json_canonico en UTF-8, comprimir externamente si se
 -- desea, volver a leer/descomprimir Drive y calcular SHA-256 sobre esos bytes.
 RETURN jsonb_build_object('ok',true,'lote_id',id,'sha256',v_huella,'json_canonico',doc::text,'registros',jsonb_array_length(items));
END $function$
;
CREATE OR REPLACE FUNCTION public.archivo_diario_consultar(p_token text, p_tipo text, p_usuario text, p_desde date, p_hasta date, p_cursor jsonb DEFAULT NULL::jsonb, p_limite integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;u text;r jsonb;
BEGIN
 SELECT * INTO a FROM doctor_private.actor_v30(p_token);u:=CASE WHEN p_usuario IS NULL AND a.rol IN('admin','monitoreo') THEN NULL ELSE coalesce(p_usuario,a.usuario_id) END;
 IF p_hasta<p_desde OR p_hasta-p_desde>31 OR p_limite NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Consulta hasta 31 días y cien lotes por petición';END IF;
 IF NOT(a.rol IN('admin','monitoreo','gerencia') OR u=a.usuario_id OR a.rol='supervisor' AND EXISTS(SELECT FROM doctor_v2.personal WHERE id=u AND supervisor_id=a.usuario_id)) THEN RAISE EXCEPTION 'Archivo fuera de alcance';END IF;
 IF p_tipo='LOGS' AND a.rol<>'admin' THEN RAISE EXCEPTION 'Solo Admin consulta auditoría';END IF;
 IF a.rol IN('gerencia','gerente_incidencias') AND p_tipo='INCIDENCIAS' THEN RAISE EXCEPTION 'La vista de Gerencia necesita índice de escalamiento por ticket';END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') INTO r FROM(
 SELECT b.id,b.tipo,b.drive_file_id,b.sha256,b.created_at,jsonb_agg(i.clave ORDER BY i.clave) claves,coalesce(jsonb_agg(i.clave ORDER BY i.clave) FILTER(WHERE i.estado='PURGADO'),'[]') claves_purgadas
 FROM doctor_v2.archivo_diario_lotes b JOIN doctor_v2.archivo_diario_items i ON i.lote_id=b.id
 WHERE(u IS NULL OR i.usuario_id=u) AND b.tipo=p_tipo AND b.verificado_en IS NOT NULL AND i.estado IN('PENDIENTE','PURGADO')
 AND(p_cursor IS NULL OR(b.created_at,b.id)<((p_cursor->>'created_at')::timestamptz,(p_cursor->>'id')::uuid))
 AND (i.fecha_origen BETWEEN p_desde AND p_hasta OR i.fecha_origen IS NULL AND i.fecha_dato>=p_desde::timestamp AT TIME ZONE 'America/El_Salvador' AND i.fecha_dato<(p_hasta+1)::timestamp AT TIME ZONE 'America/El_Salvador')
 GROUP BY b.id ORDER BY b.created_at DESC,b.id DESC LIMIT p_limite)t;
 RETURN jsonb_build_object('archivos',r,'usuario_id',u,'rol',a.rol,'solo_claves_autorizadas',true,'limite',p_limite,
 'puede_haber_mas',jsonb_array_length(r)=p_limite,'siguiente',CASE WHEN jsonb_array_length(r)>0 THEN jsonb_build_object('created_at',r->-1->>'created_at','id',r->-1->>'id') END);
END $function$
;
