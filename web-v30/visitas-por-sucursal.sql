create or replace function public.doctor_web_visitas_sucursal(p_token text, p_sucursal text, p_fecha date)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  actor record;
  inicio timestamptz;
  fin timestamptz;
begin
  select * into actor from doctor_v2.actor_web_p4(p_token);
  if not found or actor.rol is null or actor.rol not in ('admin','monitoreo') then
    raise exception 'Consulta disponible para Admin y Monitoreo';
  end if;
  if p_fecha is null or not isfinite(p_fecha) or not exists (
    select 1 from doctor_v2.sucursales where id = p_sucursal
  ) then
    raise exception 'Selecciona una sucursal y una fecha válidas';
  end if;
  inicio := p_fecha::timestamp at time zone 'America/El_Salvador';
  fin := (p_fecha + 1)::timestamp at time zone 'America/El_Salvador';
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'codigo', personal.id,
      'nombre', concat_ws(' ', personal.nombres, personal.apellidos),
      'rol', personal.rol,
      'hora', to_char(visita.visitado_en at time zone 'America/El_Salvador','HH12:MI AM')
    ) order by visita.visitado_en, visita.id), '[]'::jsonb)
    from doctor_v2.ruta_sitios visita
    join doctor_v2.personal personal on personal.id = visita.visitado_por
    where visita.sucursal_id = p_sucursal
      and visita.visitado_en >= inicio and visita.visitado_en < fin
      and personal.rol in ('visitador','supervisor')
  );
end
$$;
revoke all on function public.doctor_web_visitas_sucursal(text,text,date) from public;
grant execute on function public.doctor_web_visitas_sucursal(text,text,date) to anon, authenticated;
