CREATE OR REPLACE FUNCTION public.panel_v30_guardar_sucursal_codigo(p_token text, p_datos jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;d jsonb:=p_datos;s doctor_v2.sucursales%ROWTYPE;code text;sid text;dep text;result jsonb;clave text;oldcode text;v_lat text;v_lng text;
BEGIN
SELECT * INTO a FROM doctor_private.actor_v30(p_token);
IF a.rol IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Solo Admin puede administrar sucursales e identificadores' USING ERRCODE='42501';END IF;
IF jsonb_typeof(d) IS DISTINCT FROM 'object' OR octet_length(d::text)>12000 THEN RAISE EXCEPTION 'Solicitud inválida';END IF;
PERFORM pg_advisory_xact_lock(hashtextextended('doctor_v2.codigos_sucursal',0));
sid:=nullif(d->>'id','');
IF sid IS NOT NULL THEN SELECT * INTO s FROM doctor_v2.sucursales WHERE id=sid AND eliminado_en IS NULL FOR UPDATE;IF NOT FOUND THEN RAISE EXCEPTION 'Sucursal inexistente';END IF;END IF;
oldcode:=coalesce(s.importacion->>'codigo_externo_rutas',s.id);
code:=coalesce(nullif(upper(btrim(d->>'excelCode')),''),oldcode);
IF code IS NULL OR (code IS DISTINCT FROM oldcode AND code!~'^[A-Z0-9][A-Z0-9._/-]{0,79}$') THEN RAISE EXCEPTION 'Indica un identificador para Excel válido de 1 a 80 caracteres';END IF;
IF EXISTS(SELECT FROM doctor_v2.sucursales b WHERE b.id IS DISTINCT FROM sid AND (upper(btrim(b.id))=code OR upper(btrim(b.importacion->>'codigo_externo_rutas'))=code)) THEN RAISE EXCEPTION 'Ya existe una sucursal con ese identificador: %',code USING ERRCODE='23505';END IF;
SELECT id INTO dep FROM doctor_v2.departamentos WHERE id=d->>'department' OR nombre=d->>'department';
IF dep IS NULL THEN RAISE EXCEPTION 'Selecciona un departamento válido';END IF;
v_lat:=CASE WHEN d ? 'lat' THEN nullif(btrim(d->>'lat'),'') WHEN d ? 'latitude' THEN nullif(btrim(d->>'latitude'),'') ELSE s.latitud::text END;
v_lng:=CASE WHEN d ? 'lng' THEN nullif(btrim(d->>'lng'),'') WHEN d ? 'longitude' THEN nullif(btrim(d->>'longitude'),'') ELSE s.longitud::text END;
IF (v_lat IS NULL)<>(v_lng IS NULL) THEN RAISE EXCEPTION 'Completa ambas coordenadas: latitud y longitud, o deja ambas vacías';END IF;
IF v_lat IS NOT NULL AND (v_lat::double precision NOT BETWEEN -90 AND 90 OR v_lng::double precision NOT BETWEEN -90.3 AND -87.5) THEN RAISE EXCEPTION 'Coordenadas inválidas: verifica latitud y longitud de El Salvador';END IF;
clave:=encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex');
result:=doctor_v2.portal(clave,'guardarSucursal',jsonb_build_object('id',coalesce(s.id,''),'nombre',d->>'name','tipo',coalesce(s.tipo,d->>'type'),'cadena',d->>'chain','direccion',d->>'address','telefono',d->>'phone','latitud',v_lat,'longitud',v_lng,'radio_m',coalesce(nullif(d->>'radius','')::integer,s.radio_m,100),'departamento_id',dep,'activo',coalesce((d->>'active')::boolean,true),'nuevo',s.id IS NULL,'revision',CASE WHEN s.id IS NOT NULL THEN md5(to_jsonb(s)::text) END));
sid:=result->>'id';
SELECT coalesce(importacion->>'codigo_externo_rutas',id) INTO oldcode FROM doctor_v2.sucursales WHERE id=sid;
IF code IS DISTINCT FROM oldcode THEN
PERFORM public.panel_v30_editar_codigo_sucursal(p_token,sid,code,oldcode,CASE WHEN s.id IS NULL THEN 'Creación de sucursal con identificador para Excel desde Admin' ELSE 'Actualización de sucursal e identificador para Excel desde Admin' END);
END IF;
RETURN result||jsonb_build_object('ok',true,'codigo',code);
END $function$
