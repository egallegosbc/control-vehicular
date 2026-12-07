-- =============================================================================
-- Rentas · reglas en la base de datos · Creado por EE Solutions
--
-- 1. Ciclo de vida de una renta y estado de la unidad (trigger):
--      reservada ──entregar──▶ en_renta ──devolver──▶ devuelta
--          └──────cancelar──────┴──────cancelar──────▶ cancelada
--    · Al pasar a "en_renta" la unidad debe estar "activo" y queda "en_renta".
--    · Al devolver se exige km de regreso ≥ km de salida; la unidad vuelve a
--      "activo" y su kilometraje se actualiza.
--    · Al cancelar una renta en curso, la unidad vuelve a "activo".
--    · Cancelar requiere el permiso "borrar" de rentas (gerente / admin).
--    · Unidad, cliente y destino deben ser de la misma empresa; un cliente
--      bloqueado (lista negra) no puede rentar.
-- 2. Pagos: misma empresa que la renta, no a rentas canceladas y sin pagar de más.
-- 3. Alcance por sucursal: quien tiene sucursales permitidas solo ve y opera
--    rentas (y sus pagos) de unidades de esas sucursales.
-- 4. registrar_renta(): alta de cliente nuevo (opcional) + renta + pagos en una
--    sola transacción. Corre con los permisos del usuario (RLS aplica).
-- 5. Destinos base ("Local", "Foráneo") en el catálogo de cada empresa.
-- 6. La vista rentas_resumen agrega la columna saldo (total − pagado).
-- 7. Folio por empresa: cada empresa numera sus rentas desde 1 (antes era un
--    contador compartido por todas las empresas del sistema).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 7. Folio por empresa (va primero: el trigger de rentas lo usa)
-- -----------------------------------------------------------------------------
-- Último folio usado por empresa y serie ('rentas'; después: órdenes, gastos…).
-- Solo lo tocan funciones internas; los usuarios no lo leen ni lo modifican.
create table if not exists folios (
  empresa_id uuid not null references empresas(id) on delete cascade,
  serie text not null,
  ultimo bigint not null default 0,
  primary key (empresa_id, serie)
);
alter table folios enable row level security;
revoke all on folios from public, anon, authenticated;

-- Siguiente folio de la serie. El upsert bloquea la fila: dos rentas registradas
-- al mismo tiempo en la misma empresa nunca reciben el mismo número.
create or replace function siguiente_folio(p_empresa uuid, p_serie text) returns bigint
language sql security definer set search_path = public as $$
  insert into folios (empresa_id, serie, ultimo) values (p_empresa, p_serie, 1)
  on conflict (empresa_id, serie) do update set ultimo = folios.ultimo + 1
  returning ultimo
$$;
revoke execute on function siguiente_folio(uuid, text) from public, anon, authenticated;

-- El folio deja de ser un contador global; las rentas que ya existan se
-- renumeran por empresa en orden de registro.
alter table rentas alter column folio drop identity if exists;
update rentas r set folio = n.num
from (select id, row_number() over (partition by empresa_id order by creado_en, folio) as num from rentas) n
where n.id = r.id;
insert into folios (empresa_id, serie, ultimo)
select empresa_id, 'rentas', max(folio) from rentas group by empresa_id
on conflict (empresa_id, serie) do update set ultimo = excluded.ultimo;
alter table rentas add constraint rentas_folio_por_empresa unique (empresa_id, folio);

-- -----------------------------------------------------------------------------
-- 6. Resumen con saldo (mismas columnas de antes + saldo al final)
-- -----------------------------------------------------------------------------
create or replace view rentas_resumen with (security_invoker = true) as
select
  r.*,
  round(r.subtotal + r.cargos_extra, 2) as importe,
  round(case when r.aplica_iva then (r.subtotal + r.cargos_extra) * r.tasa_iva / 100 else 0 end, 2) as iva,
  round((r.subtotal + r.cargos_extra) * (1 + case when r.aplica_iva then r.tasa_iva / 100 else 0 end), 2) as total,
  coalesce((select sum(p.monto) from pagos_renta p where p.renta_id = r.id), 0) as pagado,
  round((r.subtotal + r.cargos_extra) * (1 + case when r.aplica_iva then r.tasa_iva / 100 else 0 end), 2)
    - coalesce((select sum(p.monto) from pagos_renta p where p.renta_id = r.id), 0) as saldo
from rentas r;

-- -----------------------------------------------------------------------------
-- 1. Ciclo de vida de la renta
-- -----------------------------------------------------------------------------
create or replace function rentas_ciclo() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v record;
  c record;
begin
  if tg_op = 'INSERT' then
    new.folio := siguiente_folio(new.empresa_id, 'rentas');
  end if;

  if tg_op = 'UPDATE' then
    if new.vehiculo_id <> old.vehiculo_id or new.empresa_id <> old.empresa_id or new.folio <> old.folio then
      raise exception 'No se puede cambiar la unidad, la empresa ni el folio de una renta.';
    end if;
    if old.estado in ('devuelta', 'cancelada') and new.estado <> old.estado then
      raise exception 'La renta ya está cerrada (%); no se puede cambiar su estado.', old.estado;
    end if;
    if old.estado = 'en_renta' and new.estado = 'reservada' then
      raise exception 'Una renta en curso no puede volver a reservada.';
    end if;
  end if;

  -- Unidad (bloqueada mientras se revisa, para evitar dos salidas a la vez).
  select id, empresa_id, estado, kilometraje_actual into v
  from vehiculos where id = new.vehiculo_id for update;
  if v.id is null or v.empresa_id <> new.empresa_id then
    raise exception 'La unidad no existe en esta empresa.';
  end if;

  -- Cliente y destino de la misma empresa (solo al crear o si cambian).
  if tg_op = 'INSERT' or new.cliente_id is distinct from old.cliente_id then
    if new.cliente_id is not null then
      select id, empresa_id, bloqueado into c from clientes where id = new.cliente_id;
      if c.id is null or c.empresa_id <> new.empresa_id then
        raise exception 'El cliente no existe en esta empresa.';
      end if;
      if c.bloqueado then
        raise exception 'El cliente está bloqueado (lista negra); no puede rentar.';
      end if;
    end if;
  end if;
  if (tg_op = 'INSERT' or new.destino_id is distinct from old.destino_id) and new.destino_id is not null then
    if not exists (select 1 from catalogos where id = new.destino_id and empresa_id = new.empresa_id and tipo = 'destino') then
      raise exception 'El destino no existe en esta empresa.';
    end if;
  end if;

  if tg_op = 'INSERT' and new.estado not in ('reservada', 'en_renta') then
    raise exception 'Una renta nueva debe empezar reservada o en renta.';
  end if;

  if tg_op = 'INSERT' and new.estado = 'reservada' and v.estado = 'baja' then
    raise exception 'La unidad está dada de baja.';
  end if;

  -- Salida: reservada → en_renta, o alta directa en renta.
  if new.estado = 'en_renta' and (tg_op = 'INSERT' or old.estado <> 'en_renta') then
    if v.estado <> 'activo' then
      raise exception 'La unidad no está disponible (estado: %).', replace(v.estado::text, '_', ' ');
    end if;
    new.km_salida := coalesce(new.km_salida, v.kilometraje_actual);
    update vehiculos set estado = 'en_renta' where id = v.id;
  end if;

  -- Devolución.
  if tg_op = 'UPDATE' and old.estado = 'en_renta' and new.estado = 'devuelta' then
    if new.km_regreso is null then
      raise exception 'Captura el kilometraje de regreso.';
    end if;
    if new.km_salida is not null and new.km_regreso < new.km_salida then
      raise exception 'El kilometraje de regreso no puede ser menor que el de salida.';
    end if;
    update vehiculos
    set estado = case when estado = 'en_renta' then 'activo'::estado_vehiculo else estado end,
        kilometraje_actual = greatest(kilometraje_actual, new.km_regreso)
    where id = v.id;
  end if;

  -- Cancelación.
  if tg_op = 'UPDATE' and new.estado = 'cancelada' and old.estado <> 'cancelada' then
    if not (es_super_admin() or tiene_permiso('rentas', 'borrar') or auth.uid() is null) then
      raise exception 'No tienes permiso para cancelar rentas.' using errcode = '42501';
    end if;
    if old.estado = 'en_renta' then
      update vehiculos set estado = 'activo' where id = v.id and estado = 'en_renta';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists rentas_ciclo on rentas;
create trigger rentas_ciclo before insert or update on rentas
  for each row execute function rentas_ciclo();

-- -----------------------------------------------------------------------------
-- 2. Pagos
-- -----------------------------------------------------------------------------
create or replace function pagos_renta_revisar() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_pagado numeric;
begin
  -- Bloquea la renta para que dos pagos simultáneos no rebasen el total.
  select id, empresa_id, estado into r from rentas where id = new.renta_id for update;
  if r.id is null or r.empresa_id <> new.empresa_id then
    raise exception 'La renta no existe en esta empresa.';
  end if;
  if r.estado = 'cancelada' then
    raise exception 'No se pueden registrar pagos en una renta cancelada.';
  end if;
  if new.forma_pago_id is not null and not exists (
    select 1 from catalogos where id = new.forma_pago_id and empresa_id = new.empresa_id and tipo = 'forma_pago'
  ) then
    raise exception 'La forma de pago no existe en esta empresa.';
  end if;

  select coalesce(sum(monto), 0) into v_pagado from pagos_renta where renta_id = new.renta_id;
  if v_pagado + new.monto > (select total from rentas_resumen where id = new.renta_id) then
    raise exception 'Los pagos superan el total de la renta.';
  end if;
  return new;
end;
$$;

drop trigger if exists pagos_renta_revisar on pagos_renta;
create trigger pagos_renta_revisar before insert on pagos_renta
  for each row execute function pagos_renta_revisar();

-- -----------------------------------------------------------------------------
-- 3. Alcance por sucursal en rentas y pagos
-- -----------------------------------------------------------------------------
create or replace function renta_vehiculo_en_alcance(p_vehiculo uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select en_mi_sucursal((select sucursal_id from vehiculos where id = p_vehiculo))
$$;

create or replace function pago_en_alcance(p_renta uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select renta_vehiculo_en_alcance((select vehiculo_id from rentas where id = p_renta))
$$;

drop policy if exists rentas_ver on rentas;
drop policy if exists rentas_crear on rentas;
drop policy if exists rentas_editar on rentas;
drop policy if exists rentas_borrar on rentas;

create policy rentas_ver on rentas for select using (
  puede(empresa_id, 'rentas', 'ver') and (es_super_admin() or modulo_activo(empresa_id, 'rentas'))
  and renta_vehiculo_en_alcance(vehiculo_id));
create policy rentas_crear on rentas for insert with check (
  puede(empresa_id, 'rentas', 'crear') and (es_super_admin() or modulo_activo(empresa_id, 'rentas'))
  and renta_vehiculo_en_alcance(vehiculo_id));
create policy rentas_editar on rentas for update using (
  puede(empresa_id, 'rentas', 'editar') and (es_super_admin() or modulo_activo(empresa_id, 'rentas'))
  and renta_vehiculo_en_alcance(vehiculo_id));
create policy rentas_borrar on rentas for delete using (
  puede(empresa_id, 'rentas', 'borrar') and (es_super_admin() or modulo_activo(empresa_id, 'rentas'))
  and renta_vehiculo_en_alcance(vehiculo_id));

drop policy if exists pagos_renta_ver on pagos_renta;
drop policy if exists pagos_renta_crear on pagos_renta;
drop policy if exists pagos_renta_editar on pagos_renta;
drop policy if exists pagos_renta_borrar on pagos_renta;

create policy pagos_renta_ver on pagos_renta for select using (
  puede(empresa_id, 'rentas', 'ver') and (es_super_admin() or modulo_activo(empresa_id, 'rentas'))
  and pago_en_alcance(renta_id));
create policy pagos_renta_crear on pagos_renta for insert with check (
  puede(empresa_id, 'rentas', 'crear') and (es_super_admin() or modulo_activo(empresa_id, 'rentas'))
  and pago_en_alcance(renta_id));
create policy pagos_renta_editar on pagos_renta for update using (
  puede(empresa_id, 'rentas', 'editar') and (es_super_admin() or modulo_activo(empresa_id, 'rentas'))
  and pago_en_alcance(renta_id));
create policy pagos_renta_borrar on pagos_renta for delete using (
  puede(empresa_id, 'rentas', 'borrar') and (es_super_admin() or modulo_activo(empresa_id, 'rentas'))
  and pago_en_alcance(renta_id));

-- -----------------------------------------------------------------------------
-- 4. Registrar una renta completa en una sola transacción
--    p_renta:   { empresa_id, vehiculo_id, cliente_id?, destino_id?, estado,
--                 fecha_inicio, fecha_fin, tarifa_diaria, aplica_iva, deposito,
--                 km_salida?, notas? }
--    p_cliente: null o { nombre, telefono?, identificacion? } (cliente nuevo)
--    p_pagos:   [ { forma_pago_id, monto, referencia? } ]
--    Devuelve el id de la renta. Si algo falla, no se guarda nada.
-- -----------------------------------------------------------------------------
create or replace function registrar_renta(p_renta jsonb, p_cliente jsonb, p_pagos jsonb, p_fecha_pago date)
returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_empresa uuid := (p_renta ->> 'empresa_id')::uuid;
  v_cliente uuid := nullif(p_renta ->> 'cliente_id', '')::uuid;
  v_renta uuid;
  p jsonb;
begin
  if p_cliente is not null and jsonb_typeof(p_cliente) = 'object' then
    insert into clientes (empresa_id, nombre, telefono, identificacion)
    values (v_empresa, p_cliente ->> 'nombre', nullif(p_cliente ->> 'telefono', ''),
            nullif(p_cliente ->> 'identificacion', ''))
    returning id into v_cliente;
  end if;

  insert into rentas (
    empresa_id, vehiculo_id, cliente_id, destino_id, estado, fecha_inicio, fecha_fin,
    tarifa_diaria, aplica_iva, deposito, km_salida, notas
  ) values (
    v_empresa,
    (p_renta ->> 'vehiculo_id')::uuid,
    v_cliente,
    nullif(p_renta ->> 'destino_id', '')::uuid,
    (p_renta ->> 'estado')::estado_renta,
    (p_renta ->> 'fecha_inicio')::date,
    (p_renta ->> 'fecha_fin')::date,
    (p_renta ->> 'tarifa_diaria')::numeric,
    coalesce((p_renta ->> 'aplica_iva')::boolean, true),
    coalesce((p_renta ->> 'deposito')::numeric, 0),
    nullif(p_renta ->> 'km_salida', '')::numeric,
    nullif(p_renta ->> 'notas', '')
  ) returning id into v_renta;

  for p in select * from jsonb_array_elements(coalesce(p_pagos, '[]'::jsonb)) loop
    insert into pagos_renta (empresa_id, renta_id, forma_pago_id, monto, fecha, referencia)
    values (v_empresa, v_renta, nullif(p ->> 'forma_pago_id', '')::uuid, (p ->> 'monto')::numeric,
            coalesce(p_fecha_pago, current_date), nullif(p ->> 'referencia', ''));
  end loop;

  return v_renta;
end;
$$;

revoke execute on function rentas_ciclo(), pagos_renta_revisar(), renta_vehiculo_en_alcance(uuid),
  pago_en_alcance(uuid), registrar_renta(jsonb, jsonb, jsonb, date) from public, anon;
grant execute on function renta_vehiculo_en_alcance(uuid), pago_en_alcance(uuid),
  registrar_renta(jsonb, jsonb, jsonb, date) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Destinos base para cada empresa (las nuevas y las que ya existen)
-- -----------------------------------------------------------------------------
create or replace function sembrar_destinos_empresa(p_empresa uuid) returns void
language sql security definer set search_path = public as $$
  insert into catalogos (empresa_id, tipo, nombre, orden) values
    (p_empresa, 'destino', 'Local', 1),
    (p_empresa, 'destino', 'Foráneo', 2)
  on conflict do nothing;
$$;

create or replace function al_crear_empresa() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform sembrar_catalogos_empresa(new.id);
  perform sembrar_destinos_empresa(new.id);
  return new;
end;
$$;

select sembrar_destinos_empresa(id) from empresas;

-- Sembrar catálogos es interno (lo llama el trigger de empresas). La migración de
-- acceso dio permiso de ejecutar todas las funciones a los usuarios con sesión; se
-- retira aquí para que nadie siembre catálogos en otra empresa desde la API.
revoke execute on function sembrar_destinos_empresa(uuid), sembrar_catalogos_empresa(uuid), al_crear_empresa()
  from public, anon, authenticated;
