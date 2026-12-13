-- =============================================================================
-- Inspecciones: km de regreso y última inspección por unidad · Creado por EE Solutions
--
-- 1. En una renta, el km de la inspección de regreso no puede ser menor que el
--    de salida (el km de salida de la renta o el de la inspección de salida).
--    Tampoco se puede corregir la salida a un km mayor que el regreso ya guardado.
-- 2. Vista inspecciones_ultimas: la inspección más reciente de cada unidad
--    activa (para el tablero y el filtro "solo la última de cada unidad").
-- =============================================================================

create or replace function inspecciones_km_renta() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_minimo numeric;
  v_maximo numeric;
begin
  if new.renta_id is null then
    return new;
  end if;

  if new.momento = 'regreso' then
    select greatest(
      (select km_salida from rentas where id = new.renta_id),
      (select kilometraje from inspecciones where renta_id = new.renta_id and momento = 'salida')
    ) into v_minimo;
    if v_minimo is not null and new.kilometraje < v_minimo then
      raise exception 'El km de regreso no puede ser menor que el de salida (% km).',
        to_char(v_minimo, 'FM999,999,990.0');
    end if;
  elsif new.momento = 'salida' then
    select kilometraje into v_maximo from inspecciones where renta_id = new.renta_id and momento = 'regreso';
    if v_maximo is not null and new.kilometraje > v_maximo then
      raise exception 'El km de salida no puede ser mayor que el de regreso (% km).',
        to_char(v_maximo, 'FM999,999,990.0');
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists inspecciones_km_renta on inspecciones;
create trigger inspecciones_km_renta before insert or update of kilometraje on inspecciones
  for each row execute function inspecciones_km_renta();

create or replace view inspecciones_ultimas with (security_invoker = true) as
select distinct on (r.vehiculo_id) r.*
from inspecciones_resumen r
join vehiculos v on v.id = r.vehiculo_id and v.estado <> 'baja'
order by r.vehiculo_id, r.fecha desc, r.creado_en desc;
