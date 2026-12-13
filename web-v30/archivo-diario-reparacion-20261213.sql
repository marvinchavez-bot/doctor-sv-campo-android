-- Reparación aplicada en producción el 2026-12-13. Conserva datos con referencias operativas.
ALTER TABLE doctor_v2.archivo_diario_lotes ADD COLUMN IF NOT EXISTS reintentar_en timestamptz, ADD COLUMN IF NOT EXISTS ultimo_error text;
CREATE TABLE IF NOT EXISTS doctor_v2.archivo_diario_operativo(fecha date NOT NULL,sha256 text NOT NULL,drive_file_id text NOT NULL,peso_bytes bigint NOT NULL CHECK(peso_bytes>0),verificado_en timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(fecha,sha256));
ALTER TABLE doctor_v2.archivo_diario_operativo ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON doctor_v2.archivo_diario_operativo FROM anon,authenticated;

CREATE OR REPLACE FUNCTION public.archivo_diario_aplazar(p_lote uuid, p_error text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN UPDATE doctor_v2.archivo_diario_lotes SET reintentar_en=clock_timestamp()+interval '1 hour',ultimo_error=left(p_error,400) WHERE id=p_lote AND estado IN ('PREPARADO','VERIFICADO');RETURN jsonb_build_object('ok',true);END $function$;

CREATE OR REPLACE FUNCTION public.archivo_diario_operativo_confirmar(p_fecha date, p_sha256 text, p_drive_file_id text, p_peso_bytes bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
IF p_sha256 !~ '^[a-f0-9]{64}$' OR p_drive_file_id !~ '^[A-Za-z0-9_-]{10,200}$' OR p_peso_bytes<=0 THEN RAISE EXCEPTION 'Copia inválida';END IF;
INSERT INTO doctor_v2.archivo_diario_operativo(fecha,sha256,drive_file_id,peso_bytes) VALUES(p_fecha,p_sha256,p_drive_file_id,p_peso_bytes) ON CONFLICT(fecha,sha256) DO NOTHING;
RETURN jsonb_build_object('ok',true);
END $function$;

CREATE OR REPLACE FUNCTION public.archivo_diario_operativo_extraer()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE doc jsonb; h text; d date:=(now() AT TIME ZONE 'America/El_Salvador')::date;
BEGIN
doc:=jsonb_build_object('formato','doctorsv-operativo-diario-v1','fecha',d,
'permisos',coalesce((select jsonb_agg(to_jsonb(p) order by folio) from doctor_v2.permisos p),'[]'::jsonb),
'permiso_consumo',coalesce((select jsonb_agg(to_jsonb(p)) from doctor_v2.permiso_consumo p),'[]'::jsonb),
'permiso_adjuntos',coalesce((select jsonb_agg(to_jsonb(p)) from doctor_v2.permiso_adjuntos p),'[]'::jsonb),
'permiso_tipos',coalesce((select jsonb_agg(to_jsonb(p)) from doctor_v2.permiso_tipos p),'[]'::jsonb),
'permiso_config_personal',coalesce((select jsonb_agg(to_jsonb(p)) from doctor_v2.permiso_config_personal p),'[]'::jsonb),
'rutas',coalesce((select jsonb_agg(to_jsonb(p)) from doctor_v2.rutas p),'[]'::jsonb),
'ruta_sitios',coalesce((select jsonb_agg(to_jsonb(p)) from doctor_v2.ruta_sitios p),'[]'::jsonb),
'sucursales',coalesce((select jsonb_agg(to_jsonb(p)) from doctor_v2.sucursales p),'[]'::jsonb),
'sucursal_servicios',coalesce((select jsonb_agg(to_jsonb(p)) from doctor_v2.sucursal_servicios p),'[]'::jsonb));
h:=encode(extensions.digest(convert_to(doc::text,'UTF8'),'sha256'),'hex');
RETURN jsonb_build_object('fecha',d,'sha256',h,'json_canonico',doc::text,'ya_verificado',exists(select from doctor_v2.archivo_diario_operativo where fecha=d and sha256=h));
END $function$;

CREATE OR REPLACE FUNCTION public.archivo_diario_pendientes(p_limite integer DEFAULT 4)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
SELECT coalesce(jsonb_agg(jsonb_build_object('lote_id',b.id,'tipo',b.tipo,'sha256',b.sha256,'estado',b.estado,'json_canonico',CASE WHEN b.estado='PREPARADO' THEN b.documento::text END) ORDER BY b.created_at),'[]')
FROM (SELECT * FROM doctor_v2.archivo_diario_lotes l WHERE (reintentar_en IS NULL OR reintentar_en<=now()) AND (estado='PREPARADO' OR estado='VERIFICADO' AND EXISTS(SELECT FROM doctor_v2.archivo_diario_config WHERE id AND purga_habilitada)) AND NOT (tipo='LOGS' AND estado='VERIFICADO' AND NOT EXISTS(SELECT FROM doctor_v2.archivo_diario_items i WHERE i.lote_id=l.id AND i.estado='PENDIENTE' AND NOT EXISTS(SELECT FROM doctor_v2.jornada_ediciones_web_p4 e WHERE e.numero_log=i.clave::bigint))) ORDER BY CASE WHEN estado='PREPARADO' THEN 0 ELSE 1 END,created_at LIMIT least(greatest(p_limite,1),10)) b
$function$;

CREATE OR REPLACE FUNCTION public.archivo_diario_purgar(p_lote uuid, p_limite integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE b doctor_v2.archivo_diario_lotes%ROWTYPE;x record;actual jsonb;foto record;faltantes boolean;suprimidos integer:=0;cambios integer:=0;rel regclass;v_bitacora bigint;original jsonb;
BEGIN
 IF p_limite NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Límite inválido';END IF;
 IF NOT EXISTS(SELECT FROM doctor_v2.archivo_diario_config WHERE id AND worker_habilitado AND lector_hibrido_listo AND purga_habilitada) THEN RAISE EXCEPTION 'Activa purga únicamente después de verificar worker y lector híbrido';END IF;
 SELECT * INTO b FROM doctor_v2.archivo_diario_lotes WHERE id=p_lote FOR UPDATE;
 IF NOT FOUND OR b.estado NOT IN('VERIFICADO','PURGADO') OR b.drive_file_id IS NULL OR b.drive_sha256 IS DISTINCT FROM b.sha256 THEN RAISE EXCEPTION 'Lote sin respaldo verificado';END IF;
 IF b.estado='PURGADO' THEN RETURN jsonb_build_object('ok',true,'repetido',true);END IF;
 -- El archivado ya tiene auditoría completa; no generar otra copia por DELETE.
 PERFORM set_config('doctor_v2.archivo_compactando','verificado-v2',true);
 FOR x IN SELECT * FROM doctor_v2.archivo_diario_items WHERE lote_id=p_lote AND estado='PENDIENTE' ORDER BY clave LIMIT p_limite FOR UPDATE LOOP
 BEGIN
  IF x.fecha_dato>=clock_timestamp()-interval '24 hours' THEN CONTINUE;END IF;
  actual:=doctor_private.snapshot_diario_v30(x.tipo,x.clave,true);
  IF actual IS NULL THEN
   -- No asumir que un borrado externo prueba un respaldo; conservar el índice.
   UPDATE doctor_v2.archivo_diario_items SET estado='CAMBIO_ORIGEN' WHERE lote_id=p_lote AND clave=x.clave;cambios:=cambios+1;CONTINUE;
  END IF;
  IF encode(extensions.digest(convert_to(actual::text,'UTF8'),'sha256'),'hex') IS DISTINCT FROM x.huella THEN
   UPDATE doctor_v2.archivo_diario_items SET estado='CAMBIO_ORIGEN' WHERE lote_id=p_lote AND clave=x.clave;cambios:=cambios+1;CONTINUE;
  END IF;
  IF x.tipo='INCIDENCIAS' THEN
   IF actual#>>'{fila,estado}' NOT IN('FINALIZADA','FINALIZADO') THEN CONTINUE;END IF;
   faltantes:=false;
   FOR foto IN
   SELECT storage_bucket bucket,coalesce(storage_path,ruta) ruta,sha256 FROM doctor_v2.incidencia_adjuntos WHERE folio=x.clave
   UNION SELECT storage_bucket,coalesce(storage_path,ruta),sha256 FROM doctor_v2.incidencia_mensaje_adjuntos WHERE folio=x.clave
   UNION SELECT f.bucket,f.storage_path,f.sha256 FROM doctor_v2.incidencia_fotos_v30 f WHERE incidencia_id=x.clave LOOP
    IF NOT EXISTS(SELECT FROM doctor_v2.archivo_diario_fotos f WHERE f.bucket=foto.bucket AND f.storage_path=foto.ruta AND f.sha256=foto.sha256 AND f.verificado_en IS NOT NULL) THEN faltantes:=true;EXIT;END IF;
   END LOOP;
   IF faltantes THEN CONTINUE;END IF;
  END IF;
  rel:=(actual->>'tabla')::regclass;
  IF x.tipo='LOGS' AND EXISTS(SELECT FROM doctor_v2.jornada_ediciones_web_p4 WHERE numero_log=x.clave::bigint) THEN CONTINUE;END IF;
  IF x.tipo='RUTAS_GPS' THEN
   IF EXISTS(SELECT FROM doctor_v2.tracking_sesiones WHERE personal_id=x.usuario_id AND fin IS NULL) THEN CONTINUE;END IF;
   FOR original IN SELECT value FROM jsonb_array_elements(actual->'puntos_originales') LOOP
    DELETE FROM doctor_v2.tracking_puntos WHERE sesion_id=(original->>'sesion_id')::bigint AND punto_id=original->>'punto_id';
   END LOOP;
   -- Mantener metadata de sesiones (credenciales/cierres la referencian).
  END IF;
  IF x.tipo='LOGS' THEN v_bitacora:=(actual#>>'{fila,bitacora_id}')::bigint;END IF;
  PERFORM doctor_private.borrar_arbol_v30(rel,actual->'fila');
  IF x.tipo='LOGS' AND v_bitacora IS NOT NULL AND NOT EXISTS(SELECT FROM doctor_v2.logs_auditoria WHERE bitacora_id=v_bitacora) THEN DELETE FROM doctor_v2.bitacora WHERE id=v_bitacora;END IF;
  UPDATE doctor_v2.archivo_diario_items SET estado='PURGADO' WHERE lote_id=p_lote AND clave=x.clave;suprimidos:=suprimidos+1;
 EXCEPTION WHEN foreign_key_violation THEN
  -- Evolución del esquema/referencias nuevas: retener el dato, nunca CASCADE a ciegas.
  cambios:=cambios+1;
 END;
 END LOOP;
 IF NOT EXISTS(SELECT FROM doctor_v2.archivo_diario_items WHERE lote_id=p_lote AND estado='PENDIENTE') THEN
  UPDATE doctor_v2.archivo_diario_lotes SET estado=CASE WHEN EXISTS(SELECT FROM doctor_v2.archivo_diario_items WHERE lote_id=p_lote AND estado='CAMBIO_ORIGEN') THEN 'CAMBIO_ORIGEN' ELSE 'PURGADO' END,purgado_en=clock_timestamp(),documento='{}' WHERE id=p_lote;
 END IF;
 RETURN jsonb_build_object('ok',true,'eliminados',suprimidos,'cambios_origen',cambios);
END $function$;


REVOKE ALL ON FUNCTION public.archivo_diario_aplazar(uuid,text),public.archivo_diario_operativo_extraer(),public.archivo_diario_operativo_confirmar(date,text,text,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.archivo_diario_aplazar(uuid,text),public.archivo_diario_operativo_extraer(),public.archivo_diario_operativo_confirmar(date,text,text,bigint) TO service_role;
NOTIFY pgrst,'reload schema';
