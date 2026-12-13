ALTER FUNCTION public.doctor_v2_admin_ruta(text,text,jsonb) SECURITY DEFINER;
GRANT EXECUTE ON FUNCTION public.doctor_v2_admin_ruta(text,text,jsonb) TO anon,authenticated;
CREATE OR REPLACE FUNCTION public.panel_v30_editar_codigo_sucursal(p_token text, p_sucursal text, p_codigo text, p_codigo_anterior text, p_motivo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;s doctor_v2.sucursales%ROWTYPE;c text:=upper(btrim(p_codigo));prev text;outrow jsonb;
BEGIN
SELECT * INTO a FROM doctor_private.actor_v30(p_token);
IF a.rol IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Solo Admin puede cambiar el identificador de sucursal' USING ERRCODE='42501';END IF;
IF c IS NULL OR c!~'^[A-Z0-9][A-Z0-9._/-]{0,79}$' THEN RAISE EXCEPTION 'Código inválido: usa de 1 a 80 letras, números, punto, guion, barra o guion bajo';END IF;
IF length(btrim(coalesce(p_motivo,''))) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'Escribe un motivo de 10 a 1000 caracteres';END IF;
PERFORM pg_advisory_xact_lock(hashtextextended('doctor_v2.codigos_sucursal',0));
SELECT * INTO s FROM doctor_v2.sucursales WHERE id=p_sucursal AND eliminado_en IS NULL FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Sucursal inexistente';END IF;
prev:=coalesce(s.importacion->>'codigo_externo_rutas',s.id);
IF prev IS DISTINCT FROM p_codigo_anterior THEN RAISE EXCEPTION 'El código cambió. Actualiza el catálogo antes de guardar';END IF;
IF EXISTS(SELECT FROM doctor_v2.sucursales b WHERE b.id<>s.id AND (upper(btrim(b.id))=c OR upper(btrim(b.importacion->>'codigo_externo_rutas'))=c)) THEN RAISE EXCEPTION 'Ya existe una sucursal con ese identificador: %',c USING ERRCODE='23505';END IF;
IF prev=c THEN RETURN jsonb_build_object('ok',true,'id',s.id,'codigo',c,'sin_cambios',true);END IF;
PERFORM set_config('doctor_v2.actor_id',a.usuario_id,true);
PERFORM set_config('doctor_v2.motivo',btrim(p_motivo),true);
UPDATE doctor_v2.sucursales SET importacion=coalesce(importacion,'{}')||jsonb_build_object('codigo_externo_rutas',c,'nombre_externo_rutas',coalesce(importacion->>'nombre_externo_rutas',nombre),'codigo_editado_por',a.usuario_id,'codigo_editado_en',clock_timestamp(),'codigo_motivo',btrim(p_motivo))
WHERE id=s.id RETURNING to_jsonb(sucursales) INTO outrow;
INSERT INTO doctor_v2.bitacora(actor_id,actor_nombre,tabla,movimiento,anterior,nuevo)
SELECT a.usuario_id,concat_ws(' ',p.nombres,p.apellidos),'sucursales','EDITAR_CODIGO_EXCEL_ADMIN',jsonb_build_object('id',s.id,'codigo',prev),jsonb_build_object('id',s.id,'codigo',c,'motivo',btrim(p_motivo)) FROM doctor_v2.personal p WHERE p.id=a.usuario_id;
RETURN jsonb_build_object('ok',true,'id',s.id,'nombre',s.nombre,'codigo',c,'codigo_anterior',prev,'historial_conservado',true);
END $function$;
REVOKE ALL ON FUNCTION public.panel_v30_editar_codigo_sucursal(text,text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.panel_v30_editar_codigo_sucursal(text,text,text,text,text) TO anon,authenticated,service_role;
NOTIFY pgrst,'reload schema';
