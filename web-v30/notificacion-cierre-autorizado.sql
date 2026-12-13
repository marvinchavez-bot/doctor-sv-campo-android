CREATE OR REPLACE FUNCTION doctor_v2.notificacion_para_persona_46(p_personal text, p_tipo text, p_folio text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE dest text[];
BEGIN
 IF p_tipo='CIERRE' AND p_folio LIKE 'AUT-%' THEN RETURN EXISTS(SELECT FROM doctor_v2.jornadas j JOIN doctor_v2.personal p ON p.id=j.personal_id WHERE 'AUT-'||j.id=p_folio AND j.personal_id=p_personal AND j.salida_anticipada_aprobada AND p.activo AND p.eliminado_en IS NULL);END IF;
 IF p_tipo='CIERRE' AND p_folio LIKE 'CIE-%' THEN RETURN EXISTS(SELECT FROM doctor_v2.personal p WHERE p.id=p_personal AND p.rol IN('admin','monitoreo') AND p.activo) AND EXISTS(SELECT FROM doctor_v2.tracking_cierre_solicitudes x WHERE 'CIE-'||x.id=p_folio);END IF;
 IF p_tipo IN('ACTUALIZACION','ESCALAMIENTO') THEN
 SELECT destinatarios INTO dest FROM doctor_v2.incidencia_eventos_p2 WHERE folio=p_folio ORDER BY id DESC LIMIT 1;
 IF FOUND THEN RETURN EXISTS(SELECT FROM doctor_v2.personal p JOIN doctor_v2.cuentas c ON c.personal_id=p.id AND c.activo WHERE p.id=p_personal AND p.activo AND p.eliminado_en IS NULL AND p.id=ANY(dest));END IF;
 END IF;
 RETURN doctor_v2.notificacion_para_persona_pre_p2(p_personal,p_tipo,p_folio);
END $function$
;
CREATE OR REPLACE FUNCTION doctor_v2.notificacion_visible(p_rol text, p_tipo text, p_folio text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT CASE WHEN p_tipo='ACTUALIZACION' AND EXISTS(SELECT FROM doctor_v2.incidencia_eventos_p2 WHERE folio=p_folio) THEN doctor_v2.notificacion_para_persona_46(current_setting('doctor_v2.notificacion_personal',true),p_tipo,p_folio) WHEN p_tipo='INCIDENCIA' THEN false WHEN p_tipo='CIERRE' THEN doctor_v2.notificacion_para_persona_46(current_setting('doctor_v2.notificacion_personal',true),p_tipo,p_folio) ELSE CASE p_rol
 WHEN 'admin' THEN true
 WHEN 'monitoreo' THEN p_tipo IN ('PERMISO','ACTUALIZACION')
 WHEN 'gerente_incidencias' THEN p_tipo IN ('ESCALAMIENTO','ACTUALIZACION') AND doctor_v2.alcance_gerente_incidencia(current_setting('doctor_v2.notificacion_personal',true),p_folio)
 WHEN 'gerencia' THEN p_tipo IN ('ESCALAMIENTO','ACTUALIZACION') AND EXISTS(SELECT FROM doctor_v2.incidencia_escalamientos e WHERE e.folio=p_folio)
 ELSE p_tipo='PERMISO' OR (p_tipo='ACTUALIZACION' AND (NOT EXISTS(SELECT FROM doctor_v2.incidencia_escalamientos e WHERE e.folio=p_folio) OR EXISTS(SELECT FROM doctor_v2.incidencias i WHERE i.folio=p_folio AND i.estado='FINALIZADO')))
 END END;
$function$
;
CREATE OR REPLACE FUNCTION public.doctor_v2_notificaciones_gestion(p_clave text, p_accion text DEFAULT 'listar'::text, p_tipo text DEFAULT NULL::text, p_referencia text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a record; salida jsonb;
begin
 select * into a from doctor_v2.contexto_sesion(p_clave,'notifications');
 if not found or a.rol not in ('admin','monitoreo','gerencia','gerente_incidencias','visitador','supervisor') then raise exception 'Sin acceso a notificaciones de gestión'; end if;
 perform set_config('doctor_v2.notificacion_personal',a.personal_id,true);
 if p_accion='leer' then
  update doctor_v2.notificaciones_gestion set leido_en=coalesce(leido_en,clock_timestamp())
  where destinatario_id=a.personal_id and tipo=p_tipo and referencia=p_referencia;
 elsif p_accion='leerTodas' then
  update doctor_v2.notificaciones_gestion set leido_en=coalesce(leido_en,clock_timestamp()) where destinatario_id=a.personal_id and leido_en is null;
 elsif p_accion<>'listar' then raise exception 'Acción de notificaciones inválida';end if;
 select jsonb_build_object('pendientes',(select count(*) from doctor_v2.notificaciones_gestion n where n.destinatario_id=a.personal_id AND doctor_v2.notificacion_para_persona_46(a.personal_id,n.tipo,n.referencia) AND doctor_v2.notificacion_visible(a.rol,n.tipo,n.referencia) AND (n.leido_en IS NULL OR n.leido_en>clock_timestamp()-interval '24 hours') and n.leido_en is null),
 'rows',coalesce((select jsonb_agg(to_jsonb(x) order by (x.leido_en is null) desc,x.creado_en desc,x.referencia) from (
  select n.destinatario_id,a.cuenta_id as cuenta_destinataria,n.tipo,n.referencia,n.creado_en,n.leido_en,
  case n.tipo when 'CIERRE' then CASE WHEN n.referencia LIKE 'AUT-%' THEN 'Cierre anticipado autorizado' ELSE 'Solicitud de cierre anticipado' END when 'INCIDENCIA' then 'Nueva incidencia' when 'ESCALAMIENTO' then 'Nueva incidencia escalada' when 'ACTUALIZACION' then case when i.estado IN('FINALIZADO','FINALIZADA') then 'Incidencia solventada' when exists(select from doctor_v2.incidencia_mensajes mm where mm.folio=i.folio and mm.autor_rol='gerente_incidencias' and mm.accion='SOLVENTADA' and mm.creado_en=n.creado_en) then 'Solución enviada por Gerente de Incidencias' else 'Actualización de incidencia' end when 'PERMISO' then case when pe.estado='APROBADO' then 'Permiso aprobado' when pe.estado='PREAPROBADO' then 'Permiso preaprobado' when pe.estado like 'RECHAZADO%' then 'Permiso rechazado' else 'Nueva solicitud de permiso' end else 'Nueva solicitud de permiso' end titulo,
  case when n.tipo='CIERRE' AND n.referencia LIKE 'AUT-%' then 'Autorizado para '||au.fecha::text||'. Finaliza tracking y después marca fin de jornada en sitio verificado. Motivo: '||coalesce(au.salida_anticipada_motivo,'') when n.tipo='CIERRE' then cr.motivo when n.tipo<>'PERMISO' then s.nombre else pt.nombre end detalle,
  trim(coalesce(p.nombres,'')||' '||coalesce(p.apellidos,'')) nombre,
  coalesce(i.estado,pe.estado,CASE WHEN au.id IS NOT NULL THEN CASE WHEN au.fin IS NULL THEN 'AUTORIZADO' ELSE 'FINALIZADO' END END,CASE WHEN cr.resuelto_en IS NULL THEN 'PENDIENTE' ELSE 'ATENDIDA' END) estado,cr.sesion_id,coalesce(cr.personal_id,au.personal_id) personal_id,
 (select mm.autor_nombre from doctor_v2.incidencia_mensajes mm where mm.folio=i.folio order by mm.id desc limit 1) ultimo_autor,
 (select m.autor_rol from doctor_v2.incidencia_mensajes m where m.folio=i.folio order by m.id desc limit 1) ultimo_rol
  from doctor_v2.notificaciones_gestion n
  left join doctor_v2.incidencias i on n.tipo in ('INCIDENCIA','ESCALAMIENTO','ACTUALIZACION') and i.folio=n.referencia
  left join doctor_v2.sucursales s on s.id=i.sucursal_id
  left join doctor_v2.permisos pe on n.tipo='PERMISO' and pe.folio=n.referencia
  left join doctor_v2.permiso_tipos pt on pt.codigo=pe.tipo
  left join doctor_v2.tracking_cierre_solicitudes cr on n.tipo='CIERRE' and 'CIE-'||cr.id=n.referencia
  left join doctor_v2.jornadas au on n.tipo='CIERRE' and 'AUT-'||au.id=n.referencia
  left join doctor_v2.personal p on p.id=coalesce(i.reportado_por,pe.personal_id,cr.personal_id,au.personal_id)
  where n.destinatario_id=a.personal_id AND doctor_v2.notificacion_para_persona_46(a.personal_id,n.tipo,n.referencia) AND doctor_v2.notificacion_visible(a.rol,n.tipo,n.referencia) AND (n.leido_en IS NULL OR n.leido_en>clock_timestamp()-interval '24 hours')
  order by (n.leido_en is null) desc,n.creado_en desc,n.referencia limit 40
 )x),'[]'::jsonb)) into salida;
 return salida;
end;
$function$
;
CREATE OR REPLACE FUNCTION doctor_v2.notificar_cierre_autorizado() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $f$
BEGIN
 IF NEW.salida_anticipada_aprobada AND NEW.fin IS NULL AND (NEW.salida_anticipada_aprobada IS DISTINCT FROM OLD.salida_anticipada_aprobada OR NEW.salida_anticipada_aprobada_en IS DISTINCT FROM OLD.salida_anticipada_aprobada_en) THEN
 INSERT INTO doctor_v2.notificaciones_gestion(destinatario_id,tipo,referencia,creado_en,leido_en) VALUES(NEW.personal_id,'CIERRE','AUT-'||NEW.id,clock_timestamp(),NULL)
 ON CONFLICT(destinatario_id,tipo,referencia) DO UPDATE SET creado_en=excluded.creado_en,leido_en=NULL;
 END IF;RETURN NULL;
END $f$;
DROP TRIGGER IF EXISTS notificar_cierre_autorizado ON doctor_v2.jornadas;
CREATE TRIGGER notificar_cierre_autorizado AFTER UPDATE OF salida_anticipada_aprobada,salida_anticipada_aprobada_en ON doctor_v2.jornadas FOR EACH ROW EXECUTE FUNCTION doctor_v2.notificar_cierre_autorizado();
INSERT INTO doctor_v2.notificaciones_gestion(destinatario_id,tipo,referencia,creado_en)
SELECT j.personal_id,'CIERRE','AUT-'||j.id,coalesce(j.salida_anticipada_aprobada_en,clock_timestamp()) FROM doctor_v2.jornadas j WHERE j.fecha=(now() AT TIME ZONE 'America/El_Salvador')::date AND j.salida_anticipada_aprobada AND j.fin IS NULL ON CONFLICT DO NOTHING;
NOTIFY pgrst,'reload schema';
