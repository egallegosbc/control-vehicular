-- =============================================================================
-- Alcance de vehículos en la base de datos · Creado por EE Solutions
--
-- Hasta ahora la RLS de `vehiculos` solo separaba por empresa y rol. Esta
-- migración hace que la base también haga cumplir:
--   1. Sucursales permitidas: si el perfil tiene `sucursales_permitidas`, solo
--      ve y modifica unidades de esas sucursales (las unidades sin sucursal
--      quedan fuera para ese usuario).
--   2. "Solo lo propio" (chofer): solo ve y modifica las unidades asignadas a
--      su registro de chofer (`choferes.usuario_id = auth.uid()`).
-- El súper administrador sigue con acceso total.
-- =============================================================================

-- Sucursales permitidas del usuario actual ('{}' = todas).
create or replace function mis_sucursales() returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce((select sucursales_permitidas from perfiles where id = auth.uid() and activo), '{}')
$$;

-- ¿La fila está en una sucursal que el usuario puede ver?
create or replace function en_mi_sucursal(p_sucursal uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select es_super_admin()
      or cardinality(mis_sucursales()) = 0
      or coalesce(p_sucursal = any(mis_sucursales()), false)
$$;

-- ¿El rol actual tiene esta acción limitada a "solo lo propio"?
create or replace function solo_propios(p_modulo text, p_accion accion_permiso) returns boolean
language sql stable security definer set search_path = public as $$
  select not es_super_admin() and exists (
    select 1 from permisos_rol
    where rol = mi_rol() and modulo = p_modulo and accion = p_accion and solo_propios
  )
$$;

-- ¿Este chofer es el usuario actual?
create or replace function es_mi_chofer(p_chofer uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_chofer is not null and exists (
    select 1 from choferes where id = p_chofer and usuario_id = auth.uid()
  )
$$;

-- Regla completa para una fila de vehículos.
create or replace function puede_vehiculo(
  p_empresa uuid, p_sucursal uuid, p_chofer uuid, p_accion accion_permiso
) returns boolean
language sql stable security definer set search_path = public as $$
  select puede(p_empresa, 'vehiculos', p_accion)
     and en_mi_sucursal(p_sucursal)
     and (not solo_propios('vehiculos', p_accion) or es_mi_chofer(p_chofer))
$$;

-- Reemplaza las políticas estándar de vehículos.
drop policy if exists vehiculos_ver on vehiculos;
drop policy if exists vehiculos_crear on vehiculos;
drop policy if exists vehiculos_editar on vehiculos;
drop policy if exists vehiculos_borrar on vehiculos;

create policy vehiculos_ver on vehiculos for select
  using (puede_vehiculo(empresa_id, sucursal_id, chofer_id, 'ver'));

create policy vehiculos_crear on vehiculos for insert
  with check (puede_vehiculo(empresa_id, sucursal_id, chofer_id, 'crear'));

-- USING revisa la fila antes del cambio; WITH CHECK, cómo queda después
-- (impide mover una unidad a una sucursal o empresa ajena).
create policy vehiculos_editar on vehiculos for update
  using (puede_vehiculo(empresa_id, sucursal_id, chofer_id, 'editar'))
  with check (puede_vehiculo(empresa_id, sucursal_id, chofer_id, 'editar'));

create policy vehiculos_borrar on vehiculos for delete
  using (puede_vehiculo(empresa_id, sucursal_id, chofer_id, 'borrar'));

-- Solo usuarios con sesión pueden llamar estas funciones.
revoke execute on function mis_sucursales(), en_mi_sucursal(uuid), solo_propios(text, accion_permiso),
  es_mi_chofer(uuid), puede_vehiculo(uuid, uuid, uuid, accion_permiso) from public, anon;
grant execute on function mis_sucursales(), en_mi_sucursal(uuid), solo_propios(text, accion_permiso),
  es_mi_chofer(uuid), puede_vehiculo(uuid, uuid, uuid, accion_permiso) to authenticated;

-- El chofer solo CONSULTA sus unidades: no las da de alta ni las edita
-- (nivel "PV" en web/src/lib/permisos.ts). Así la base lo impide aunque
-- alguien use la API directamente con la sesión de un chofer.
delete from permisos_rol
where rol = 'chofer' and modulo = 'vehiculos' and accion <> 'ver';
