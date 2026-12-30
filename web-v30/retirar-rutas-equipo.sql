create or replace function public.doctor_web_retirar_rutas_equipo(
  p_token text, p_supervisor text, p_fecha date, p_revision text default null, p_motivo text default null
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  clave text;
  actor record;
  rutas jsonb;
  revision text;
  ruta jsonb;
begin
  select * into actor from doctor_v2.actor_web_p4(p_token);
  if not found or actor.rol is distinct from 'admin' then
    raise exception 'Solo Admin puede retirar rutas del equipo';
  end if;
  if p_fecha is null or not isfinite(p_fecha) or not exists (
    select 1 from doctor_v2.personal where id=p_supervisor and rol='supervisor'
  ) then
    raise exception 'Selecciona un supervisor y una fecha válidos';
  end if;
  if length(p_motivo)>1000 then raise exception 'Motivo demasiado largo'; end if;
  perform pg_advisory_xact_lock(hashtextextended('doctor_v2.asignaciones_ruta_v77',0));
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'personal',p.id,
    'nombre',concat_ws(' ',p.nombres,p.apellidos),'rol',p.rol,'estado',r.estado,'version',s.version,'sitios',s.total)
    order by r.id),'[]'::jsonb) into rutas
  from doctor_v2.rutas r join doctor_v2.personal p on p.id=r.asignada_a
  cross join lateral (
    select count(*) total,md5(coalesce(jsonb_agg(to_jsonb(rs) order by rs.orden,rs.id)::text,'[]')) version,
      min(coalesce(rs.supervisor_id,m.supervisor_id)) supervisor_registrado,
      count(distinct coalesce(rs.supervisor_id,m.supervisor_id)) supervisores_registrados
    from doctor_v2.ruta_sitios rs
    left join doctor_v2.rutas_importacion_v30 m on m.ruta_sitio_id=rs.id
    where rs.ruta_id=r.id
  ) s
  where r.fecha=p_fecha
    and (
      (p.id=p_supervisor and p.rol='supervisor')
      or (p.rol='visitador' and coalesce(s.supervisor_registrado,p.supervisor_id)=p_supervisor
          and s.supervisores_registrados<=1)
    )
    and r.estado not in ('ELIMINADA','CANCELADA');
  revision:=md5(jsonb_build_array(p_supervisor,p_fecha,rutas)::text);
  if p_revision is null then
    return jsonb_build_object('revision',revision,'rutas',rutas);
  end if;
  if p_revision is distinct from revision then
    raise exception 'Las rutas cambiaron. Vuelve a revisar el equipo antes de confirmar';
  end if;
  clave:=encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex');
  for ruta in select value from jsonb_array_elements(rutas) loop
    perform doctor_v2.admin_ruta(clave,'eliminar',ruta||jsonb_build_object(
      'motivo',coalesce(nullif(trim(p_motivo),''),'Retiro de rutas del equipo de '||p_supervisor)));
  end loop;
  return jsonb_build_object('retiradas',jsonb_array_length(rutas));
end
$$;
revoke all on function public.doctor_web_retirar_rutas_equipo(text,text,date,text,text) from public;
grant execute on function public.doctor_web_retirar_rutas_equipo(text,text,date,text,text) to anon,authenticated;
