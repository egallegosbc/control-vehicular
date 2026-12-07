-- =============================================================================
-- Clientes · reglas en la base de datos · Creado por EE Solutions
--
-- 1. Lista negra con motivo: solo gerente / admin (permiso "borrar" de
--    clientes) bloquean o desbloquean. Al bloquear se exige el motivo y se
--    guardan la fecha y quién lo hizo. Nadie más puede alterar esos campos.
-- 2. Datos fiscales con formato del SAT: RFC (persona moral 12, física 13),
--    régimen fiscal de 3 dígitos (catálogo c_RegimenFiscal) y CP de 5 dígitos.
--    Un RFC no se repite dentro de la empresa (salvo los genéricos del SAT).
-- 3. Vista clientes_resumen: número de rentas y saldo por cobrar por cliente.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Lista negra
-- -----------------------------------------------------------------------------
alter table clientes add column if not exists motivo_bloqueo text;
alter table clientes add column if not exists bloqueado_en timestamptz;
alter table clientes add column if not exists bloqueado_por uuid references perfiles(id);

-- Los clientes que ya estaban bloqueados (p. ej. datos de demostración) quedan
-- con un motivo genérico para cumplir la regla
-- (antes de crear el trigger, que protege estos campos).
update clientes set motivo_bloqueo = 'Bloqueado antes de registrar motivos', bloqueado_en = creado_en
where bloqueado and motivo_bloqueo is null;

create or replace function clientes_bloqueo() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_cambia boolean := case when tg_op = 'INSERT' then new.bloqueado
                           else new.bloqueado is distinct from old.bloqueado end;
begin
  if v_cambia then
    if not (es_super_admin() or tiene_permiso('clientes', 'borrar') or auth.uid() is null) then
      raise exception 'Solo gerente o administrador pueden cambiar la lista negra.' using errcode = '42501';
    end if;
    if new.bloqueado then
      if coalesce(btrim(new.motivo_bloqueo), '') = '' then
        raise exception 'Escribe el motivo del bloqueo.';
      end if;
      new.motivo_bloqueo := left(btrim(new.motivo_bloqueo), 500);
      new.bloqueado_en := now();
      new.bloqueado_por := auth.uid();
    else
      new.motivo_bloqueo := null;
      new.bloqueado_en := null;
      new.bloqueado_por := null;
    end if;
  elsif tg_op = 'UPDATE' then
    -- Sin cambio de bloqueo: el motivo, la fecha y el autor no se tocan.
    new.motivo_bloqueo := old.motivo_bloqueo;
    new.bloqueado_en := old.bloqueado_en;
    new.bloqueado_por := old.bloqueado_por;
  else
    new.motivo_bloqueo := null;
    new.bloqueado_en := null;
    new.bloqueado_por := null;
  end if;
  return new;
end;
$$;

drop trigger if exists clientes_bloqueo on clientes;
create trigger clientes_bloqueo before insert or update on clientes
  for each row execute function clientes_bloqueo();

-- -----------------------------------------------------------------------------
-- 2. Datos fiscales
-- -----------------------------------------------------------------------------
-- Formatos vacíos se guardan como null.
update clientes set rfc = nullif(upper(btrim(rfc)), ''),
  regimen_fiscal = nullif(btrim(regimen_fiscal), ''),
  codigo_postal_fiscal = nullif(btrim(codigo_postal_fiscal), '');

alter table clientes add constraint clientes_rfc_formato
  check (rfc is null or rfc ~ '^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$');
alter table clientes add constraint clientes_regimen_formato
  check (regimen_fiscal is null or regimen_fiscal ~ '^[0-9]{3}$');
alter table clientes add constraint clientes_cp_formato
  check (codigo_postal_fiscal is null or codigo_postal_fiscal ~ '^[0-9]{5}$');
alter table clientes add constraint clientes_limite_credito_positivo
  check (limite_credito >= 0);

-- Un RFC por empresa; los genéricos (público en general y extranjero) se repiten.
create unique index if not exists clientes_rfc_por_empresa on clientes (empresa_id, rfc)
  where rfc is not null and rfc not in ('XAXX010101000', 'XEXX010101000');

-- -----------------------------------------------------------------------------
-- 3. Resumen por cliente (respeta la RLS de quien consulta)
-- -----------------------------------------------------------------------------
create or replace view clientes_resumen with (security_invoker = true) as
select
  c.*,
  coalesce(r.rentas, 0) as rentas,
  coalesce(r.por_cobrar, 0) as por_cobrar,
  r.ultima_renta
from clientes c
left join lateral (
  select count(*) as rentas,
         sum(greatest(rr.saldo, 0)) filter (where rr.estado <> 'cancelada') as por_cobrar,
         max(rr.fecha_inicio) as ultima_renta
  from rentas_resumen rr
  where rr.cliente_id = c.id
) r on true;

create index if not exists rentas_cliente on rentas (cliente_id);

revoke execute on function clientes_bloqueo() from public, anon;
