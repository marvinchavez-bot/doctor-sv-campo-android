CREATE OR REPLACE FUNCTION public.panel_v30_guardar_sucursal_codigo(p_token text, p_datos jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;d jsonb:=p_datos;s doctor_v2.sucursales%ROWTYPE;code text;sid text;dep text;result jsonb;clave text;oldcode text;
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
clave:=encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex');
result:=doctor_v2.portal(clave,'guardarSucursal',jsonb_build_object('id',coalesce(s.id,''),'nombre',d->>'name','tipo',coalesce(s.tipo,d->>'type'),'cadena',d->>'chain','direccion',d->>'address','telefono',d->>'phone','latitud',nullif(d->>'latitude',''),'longitud',nullif(d->>'longitude',''),'radio_m',coalesce(nullif(d->>'radius','')::integer,s.radio_m,100),'departamento_id',dep,'activo',coalesce((d->>'active')::boolean,true),'nuevo',s.id IS NULL,'revision',CASE WHEN s.id IS NOT NULL THEN md5(to_jsonb(s)::text) END));
sid:=result->>'id';
SELECT coalesce(importacion->>'codigo_externo_rutas',id) INTO oldcode FROM doctor_v2.sucursales WHERE id=sid;
IF code IS DISTINCT FROM oldcode THEN
PERFORM public.panel_v30_editar_codigo_sucursal(p_token,sid,code,oldcode,CASE WHEN s.id IS NULL THEN 'Creación de sucursal con identificador para Excel desde Admin' ELSE 'Actualización de sucursal e identificador para Excel desde Admin' END);
END IF;
RETURN result||jsonb_build_object('ok',true,'codigo',code);
END $function$
;
CREATE OR REPLACE FUNCTION public.panel_v30_contexto(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;hoy date:=(now() AT TIME ZONE 'America/El_Salvador')::date;sabado date;personal jsonb;sitios jsonb;programacion jsonb;
BEGIN
 SELECT * INTO a FROM doctor_private.actor_v30(p_token);
 sabado:=CASE WHEN extract(isodow FROM hoy)=7 THEN hoy-1 ELSE hoy+((6-extract(isodow FROM hoy)::int+7)%7) END;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'nombre',concat_ws(' ',p.nombres,p.apellidos),'rol',p.rol,'supervisor_id',p.supervisor_id,'departamento_id',p.departamento_id,'servicios',coalesce(p.servicios,(SELECT array_agg(id ORDER BY id) FROM doctor_v2.servicios WHERE activo))) ORDER BY p.id),'[]') INTO personal
 FROM doctor_v2.personal p WHERE p.activo AND p.eliminado_en IS NULL AND p.rol IN('visitador','supervisor','radiologo')
 AND(a.rol IN('admin','monitoreo','gerencia') OR p.id=a.usuario_id OR a.rol='supervisor' AND p.supervisor_id=a.usuario_id);
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'nombre',s.nombre,'codigos_externos',CASE WHEN s.importacion ? 'codigo_externo_rutas' THEN jsonb_build_array(s.importacion->>'codigo_externo_rutas') ELSE '[]'::jsonb END,'nombres_alias',CASE WHEN s.importacion ? 'nombre_externo_rutas' THEN jsonb_build_array(s.importacion->>'nombre_externo_rutas') ELSE '[]'::jsonb END,'servicio',s.tipo,'departamento_id',s.departamento_id,'lat',s.latitud,'lng',s.longitud) ORDER BY s.id),'[]') INTO sitios
 FROM doctor_v2.sucursales s WHERE s.activo AND s.eliminado_en IS NULL AND a.rol IN('admin','monitoreo','supervisor');
 SELECT coalesce(jsonb_agg(jsonb_build_object('usuario_id',p.usuario_id,'fecha',p.fecha,'duracion',p.duracion)),'[]') INTO programacion
 FROM doctor_v2.programacion_fin_semana p WHERE p.fecha IN(sabado,sabado+1)
 AND(a.rol IN('admin','monitoreo') OR p.usuario_id=a.usuario_id OR a.rol='supervisor' AND EXISTS(SELECT FROM doctor_v2.personal x WHERE x.id=p.usuario_id AND x.supervisor_id=a.usuario_id));
 RETURN jsonb_build_object('hoy',hoy,'viernes',extract(isodow FROM hoy)=5,'programacion_disponible',true,'sabado',sabado,'domingo',sabado+1,'actor',jsonb_build_object('id',a.usuario_id,'rol',a.rol),'personal',personal,'sitios',sitios,'programacion',programacion,
 'sitios_asignados_supervisor',coalesce((SELECT jsonb_agg(ss.sucursal_id) FROM doctor_v2.supervisor_sitios ss WHERE ss.supervisor_id=a.usuario_id),'[]'::jsonb),
 'sitios_inactivos_admin',CASE WHEN a.rol='admin' THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'nombre',s.nombre,'servicio',s.tipo,'departamento_id',s.departamento_id,'codigos_externos',CASE WHEN s.importacion ? 'codigo_externo_rutas' THEN jsonb_build_array(s.importacion->>'codigo_externo_rutas') ELSE '[]'::jsonb END,'activo',false) ORDER BY s.id),'[]'::jsonb) FROM doctor_v2.sucursales s WHERE NOT s.activo AND s.eliminado_en IS NULL) ELSE '[]'::jsonb END,
 'departamentos',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'nombre',nombre) ORDER BY nombre),'[]') FROM doctor_v2.departamentos),
 'servicios',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'nombre',nombre,'icono',icono) ORDER BY nombre),'[]') FROM doctor_v2.servicios WHERE activo),
 'enlaces',public.formularios_enlaces_operar(p_token,'listar'),
 'archivo_diario',(SELECT jsonb_build_object('worker_habilitado',worker_habilitado,'lector_hibrido_listo',lector_hibrido_listo,'purga_habilitada',purga_habilitada,'endpoint_lector',endpoint_lector,'retencion_horas',retencion_horas)FROM doctor_v2.archivo_diario_config WHERE id));
END $function$
;
