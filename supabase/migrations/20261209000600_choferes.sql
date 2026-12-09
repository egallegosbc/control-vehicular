-- =============================================================================
-- Choferes · reglas en la base de datos · Creado por EE Solutions
--
-- 1. Tipo de licencia de una lista fija de México (federal SCT A–F y estatal).
--    Los valores escritos a mano antes de esta migración pasan a las notas.
-- 2. Un número de licencia no se repite dentro de la empresa.
-- 3. Alcance: sucursales permitidas y, para el rol chofer, solo su propio
--    expediente. El chofer solo consulta y cambia su teléfono, correo y
--    contacto de emergencia; no da de alta choferes.
-- 4. Baja lógica: solo gerente / admin (permiso "borrar"). Al dar de baja se
--    guarda la fecha y sus unidades quedan sin chofer.
-- 5. En Vehículos solo se puede asignar un chofer activo de la misma empresa.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Tipo de licencia
-- -----------------------------------------------------------------------------
-- Lo que no esté en la lista no se pierde: se mueve a las notas.
update choferes
set notas = concat_ws(E'\n', nullif(btrim(notas), ''), 'Tipo de licencia anterior: ' || btrim(licencia_tipo)),
    licencia_tipo = null
where licencia_tipo is not null
  and licencia_tipo not in (
    'federal_a', 'federal_b', 'federal_c', 'federal_d', 'federal_e', 'federal_f',
    'estatal_automovilista', 'estatal_chofer', 'estatal_motociclista'
  );

alter table choferes add constraint choferes_licencia_tipo check (licencia_tipo in (
  'federal_a', 'federal_b', 'federal_c', 'federal_d', 'federal_e', 'federal_f',
  'estatal_automovilista', 'estatal_chofer', 'estatal_motociclista'
));

-- Fechas razonables (not valid: no revisa las filas viejas, sí las nuevas).
alter table choferes add constraint choferes_licencia_vence
  check (licencia_vence between date '1990-01-01' and date '2100-12-31') not valid;

-- -----------------------------------------------------------------------------
-- 2. Número de licencia único por empresa
-- -----------------------------------------------------------------------------
-- Si ya hubiera repetidos, no falla la migración: avisa y no crea el índice.
do $$
begin
  if exists (
    select 1 from choferes where licencia_numero is not null
    group by empresa_id, upper(btrim(licencia_numero)) having count(*) > 1
  ) then
    raise notice 'Hay números de licencia repetidos; no se creó el índice único. Corrígelos y créalo después.';
  else
    create unique index if not exists choferes_licencia_unica
      on choferes (empresa_id, upper(btrim(licencia_numero))) where licencia_numero is not null;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 3. Alcance (sucursal y "solo lo propio")
-- -----------------------------------------------------------------------------
create or replace function puede_chofer(
  p_empresa uuid, p_sucursal uuid, p_usuario uuid, p_accion accion_permiso
) returns boolean
language sql stable security definer set search_path = public as $$
  select puede(p_empresa, 'choferes', p_accion)
     and en_mi_sucursal(p_sucursal)
     and (not solo_propios('choferes', p_accion) or p_usuario = auth.uid())
$$;

drop policy if exists choferes_ver on choferes;
drop policy if exists choferes_crear on choferes;
drop policy if exists choferes_editar on choferes;
drop policy if exists choferes_borrar on choferes;

create policy choferes_ver on choferes for select
  using (puede_chofer(empresa_id, sucursal_id, usuario_id, 'ver'));
create policy choferes_crear on choferes for insert
  with check (puede_chofer(empresa_id, sucursal_id, usuario_id, 'crear'));
create policy choferes_editar on choferes for update
  using (puede_chofer(empresa_id, sucursal_id, usuario_id, 'editar'))
  with check (puede_chofer(empresa_id, sucursal_id, usuario_id, 'editar'));
create policy choferes_borrar on choferes for delete
  using (puede_chofer(empresa_id, sucursal_id, usuario_id, 'borrar'));

revoke execute on function puede_chofer(uuid, uuid, uuid, accion_permiso) from public, anon;
grant execute on function puede_chofer(uuid, uuid, uuid, accion_permiso) to authenticated;

-- El chofer consulta y edita solo su expediente; no da de alta choferes
-- (nivel "PE" en web/src/lib/permisos.ts).
delete from permisos_rol where rol = 'chofer' and modulo = 'choferes' and accion = 'crear';

-- -----------------------------------------------------------------------------
-- 4. Reglas al guardar y baja lógica
-- -----------------------------------------------------------------------------
alter table choferes add column if not exists baja_en timestamptz;
update choferes set baja_en = creado_en where not activo and baja_en is null;

create or replace function choferes_reglas() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_libres constant text[] := array['telefono', 'correo', 'contacto_emergencia'];
begin
  if tg_op = 'INSERT' then
    -- Todo chofer nace activo.
    new.activo := true;
    new.baja_en := null;
  else
    if new.empresa_id is distinct from old.empresa_id then
      raise exception 'Un chofer no puede cambiar de empresa.' using errcode = '42501';
    end if;
    -- El chofer (solo lo propio) solo cambia sus datos de contacto.
    if solo_propios('choferes', 'editar')
       and (to_jsonb(new) - v_libres) is distinct from (to_jsonb(old) - v_libres) then
      raise exception 'Solo puedes cambiar tu teléfono, correo y contacto de emergencia.' using errcode = '42501';
    end if;
    if new.activo is distinct from old.activo then
      if not (es_super_admin() or tiene_permiso('choferes', 'borrar') or auth.uid() is null) then
        raise exception 'Solo gerente o administrador pueden dar de baja o reactivar choferes.' using errcode = '42501';
      end if;
      new.baja_en := case when new.activo then null else now() end;
    else
      new.baja_en := old.baja_en;
    end if;
  end if;

  -- El usuario del sistema ligado debe ser de la misma empresa.
  if new.usuario_id is not null
     and (tg_op = 'INSERT' or new.usuario_id is distinct from old.usuario_id)
     and not exists (select 1 from perfiles where id = new.usuario_id and empresa_id = new.empresa_id) then
    raise exception 'El usuario ligado no pertenece a la empresa.';
  end if;
  return new;
end;
$$;

drop trigger if exists choferes_reglas on choferes;
create trigger choferes_reglas before insert or update on choferes
  for each row execute function choferes_reglas();

-- Al dar de baja, sus unidades quedan sin chofer (todas, aunque el usuario
-- no vea algunas por su sucursal: por eso es security definer).
create or replace function choferes_liberar_unidades() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update vehiculos set chofer_id = null where chofer_id = new.id;
  return null;
end;
$$;

drop trigger if exists choferes_liberar_unidades on choferes;
create trigger choferes_liberar_unidades after update of activo on choferes
  for each row when (old.activo and not new.activo)
  execute function choferes_liberar_unidades();

-- -----------------------------------------------------------------------------
-- 5. Vehículos: solo choferes activos de la misma empresa
-- -----------------------------------------------------------------------------
create or replace function vehiculos_chofer_valido() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.chofer_id is not null
     and (tg_op = 'INSERT' or new.chofer_id is distinct from old.chofer_id or new.empresa_id is distinct from old.empresa_id)
     and not exists (select 1 from choferes where id = new.chofer_id and empresa_id = new.empresa_id and activo) then
    raise exception 'El chofer no existe en la empresa o está dado de baja.';
  end if;
  return new;
end;
$$;

drop trigger if exists vehiculos_chofer_valido on vehiculos;
create trigger vehiculos_chofer_valido before insert or update of chofer_id, empresa_id on vehiculos
  for each row execute function vehiculos_chofer_valido();

-- Para listar rápido las unidades de cada chofer.
create index if not exists vehiculos_chofer_idx on vehiculos (chofer_id);
