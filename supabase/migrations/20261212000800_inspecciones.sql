-- =============================================================================
-- Inspecciones de la unidad con fotos · Creado por EE Solutions
--
-- 1. Módulo nuevo "inspecciones" en la matriz de permisos (el chofer
--    inspecciona sus unidades; el taller y el contador consultan).
-- 2. Tabla inspecciones: kilometraje, gasolina, lista Bien/Mal, daños y, si
--    es de una renta, el momento (salida o regreso). El km actualiza el de la
--    unidad si es mayor.
-- 3. Archivos: ahora también de inspecciones, con el ángulo de la foto
--    (frente, atrás, lados, tablero, llantas u otra).
-- 4. Vista inspecciones_resumen: fotos, si están las 5 obligatorias y si hay
--    pendientes.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Permisos (misma matriz que web/src/lib/permisos.ts)
-- -----------------------------------------------------------------------------
insert into permisos_rol (rol, modulo, accion, solo_propios) values
  ('admin_empresa', 'inspecciones', 'ver', false),
  ('admin_empresa', 'inspecciones', 'crear', false),
  ('admin_empresa', 'inspecciones', 'editar', false),
  ('admin_empresa', 'inspecciones', 'borrar', false),
  ('admin_empresa', 'inspecciones', 'aprobar', false),
  ('gerente_flotilla', 'inspecciones', 'ver', false),
  ('gerente_flotilla', 'inspecciones', 'crear', false),
  ('gerente_flotilla', 'inspecciones', 'editar', false),
  ('gerente_flotilla', 'inspecciones', 'borrar', false),
  ('gerente_flotilla', 'inspecciones', 'aprobar', false),
  ('capturista', 'inspecciones', 'ver', false),
  ('capturista', 'inspecciones', 'crear', false),
  ('capturista', 'inspecciones', 'editar', false),
  ('taller', 'inspecciones', 'ver', false),
  ('contador', 'inspecciones', 'ver', false),
  ('chofer', 'inspecciones', 'ver', true),
  ('chofer', 'inspecciones', 'crear', true),
  ('chofer', 'inspecciones', 'editar', true),
  ('auditor', 'inspecciones', 'ver', false)
on conflict (rol, modulo, accion) do nothing;

-- -----------------------------------------------------------------------------
-- 2. Inspecciones
-- -----------------------------------------------------------------------------
create table if not exists inspecciones (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  vehiculo_id uuid not null references vehiculos(id) on delete cascade,
  renta_id uuid references rentas(id) on delete set null,
  momento text not null default 'general' check (momento in ('general', 'salida', 'regreso')),
  fecha timestamptz not null default now(),
  kilometraje numeric(12, 1) not null check (kilometraje >= 0 and kilometraje < 10000000),
  gasolina text check (gasolina in ('reserva', 'cuarto', 'medio', 'tres_cuartos', 'lleno')),
  -- {"luces": "bien", "llantas": "mal", ...}
  revision jsonb not null default '{}' check (jsonb_typeof(revision) = 'object'),
  danos text,
  -- Algo en "mal" o daños anotados.
  con_pendientes boolean generated always as (
    jsonb_path_exists(revision, '$.* ? (@ == "mal")') or coalesce(btrim(danos), '') <> ''
  ) stored,
  registrado_por uuid references perfiles(id) default auth.uid(),
  creado_en timestamptz not null default now(),
  constraint inspecciones_general_sin_renta check (momento <> 'general' or renta_id is null)
);

create index if not exists inspecciones_empresa_idx on inspecciones (empresa_id, fecha desc);
create index if not exists inspecciones_vehiculo_idx on inspecciones (vehiculo_id, fecha desc);
-- Una inspección de salida y una de regreso por renta.
create unique index if not exists inspecciones_renta_momento on inspecciones (renta_id, momento) where renta_id is not null;

create or replace function inspecciones_reglas() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_renta rentas%rowtype;
  v_clave text;
begin
  if tg_op = 'UPDATE' then
    -- De qué unidad, renta y momento es, y quién y cuándo la hizo, no cambian.
    new.empresa_id := old.empresa_id;
    new.vehiculo_id := old.vehiculo_id;
    new.renta_id := old.renta_id;
    new.momento := old.momento;
    new.fecha := old.fecha;
    new.registrado_por := old.registrado_por;
    new.creado_en := old.creado_en;
  else
    new.registrado_por := coalesce(auth.uid(), new.registrado_por);
    new.fecha := now();
    if not exists (
      select 1 from vehiculos where id = new.vehiculo_id and empresa_id = new.empresa_id and estado <> 'baja'
    ) then
      raise exception 'La unidad no existe en la empresa o está dada de baja.';
    end if;
    if new.momento in ('salida', 'regreso') then
      select * into v_renta from rentas where id = new.renta_id;
      if not found or v_renta.empresa_id <> new.empresa_id then
        raise exception 'La renta no existe.';
      end if;
      if v_renta.vehiculo_id <> new.vehiculo_id then
        raise exception 'La inspección debe ser de la unidad de la renta.';
      end if;
      if new.momento = 'salida' and v_renta.estado not in ('reservada', 'en_renta') then
        raise exception 'La inspección de salida se hace antes o al entregar la unidad.';
      end if;
      if new.momento = 'regreso' and v_renta.estado not in ('en_renta', 'devuelta') then
        raise exception 'La inspección de regreso se hace cuando la unidad está rentada o ya se devolvió.';
      end if;
    end if;
  end if;

  -- Lista Bien/Mal: solo puntos conocidos con "bien" o "mal".
  for v_clave in select jsonb_object_keys(new.revision) loop
    if v_clave not in ('luces', 'llantas', 'niveles', 'limpieza', 'refaccion', 'herramienta') then
      raise exception 'Punto de revisión no válido: %', v_clave;
    end if;
    if new.revision ->> v_clave not in ('bien', 'mal') then
      raise exception 'La revisión solo acepta "bien" o "mal".';
    end if;
  end loop;
  new.danos := nullif(left(btrim(coalesce(new.danos, '')), 2000), '');
  return new;
end;
$$;

drop trigger if exists inspecciones_reglas on inspecciones;
create trigger inspecciones_reglas before insert or update on inspecciones
  for each row execute function inspecciones_reglas();

-- El kilometraje de la inspección sube el de la unidad (nunca lo baja).
-- security definer: el chofer no puede editar vehículos, pero su inspección sí cuenta.
create or replace function inspecciones_km() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update vehiculos set kilometraje_actual = new.kilometraje
  where id = new.vehiculo_id and kilometraje_actual < new.kilometraje;
  return null;
end;
$$;

drop trigger if exists inspecciones_km on inspecciones;
create trigger inspecciones_km after insert or update of kilometraje on inspecciones
  for each row execute function inspecciones_km();

create trigger bitacora_inspecciones after insert or update or delete on inspecciones
  for each row execute function registrar_bitacora();

-- Alcance: sucursal de la unidad y, para el chofer, solo sus unidades.
create or replace function puede_inspeccion(p_empresa uuid, p_vehiculo uuid, p_accion accion_permiso) returns boolean
language sql stable security definer set search_path = public as $$
  select puede(p_empresa, 'inspecciones', p_accion)
     and exists (
       select 1 from vehiculos v where v.id = p_vehiculo and en_mi_sucursal(v.sucursal_id)
         and (not solo_propios('inspecciones', p_accion) or es_mi_chofer(v.chofer_id))
     )
$$;

alter table inspecciones enable row level security;
create policy inspecciones_ver on inspecciones for select
  using (puede_inspeccion(empresa_id, vehiculo_id, 'ver'));
create policy inspecciones_crear on inspecciones for insert
  with check (puede_inspeccion(empresa_id, vehiculo_id, 'crear'));
create policy inspecciones_editar on inspecciones for update
  using (puede_inspeccion(empresa_id, vehiculo_id, 'editar'))
  with check (puede_inspeccion(empresa_id, vehiculo_id, 'editar'));
create policy inspecciones_borrar on inspecciones for delete
  using (puede_inspeccion(empresa_id, vehiculo_id, 'borrar'));

revoke execute on function puede_inspeccion(uuid, uuid, accion_permiso) from public, anon;
grant execute on function puede_inspeccion(uuid, uuid, accion_permiso) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Archivos de inspecciones
-- -----------------------------------------------------------------------------
alter table archivos add column if not exists inspeccion_id uuid references inspecciones(id) on delete cascade;
alter table archivos add column if not exists angulo text
  check (angulo in ('frente', 'atras', 'izquierdo', 'derecho', 'tablero', 'llantas', 'otro'));
create index if not exists archivos_inspeccion_idx on archivos (inspeccion_id);
-- Una sola foto por ángulo obligatorio (para cambiarla se quita y se toma otra).
create unique index if not exists archivos_angulo_unico on archivos (inspeccion_id, angulo)
  where inspeccion_id is not null and angulo in ('frente', 'atras', 'izquierdo', 'derecho', 'tablero');

alter table archivos drop constraint if exists archivos_de_algo;
alter table archivos add constraint archivos_de_algo check (num_nonnulls(documento_id, inspeccion_id) = 1);

-- ¿El usuario puede ver/editar el registro dueño de esta carpeta? ({empresa}/{carpeta}/{id}/archivo)
create or replace function puede_registro_archivo(p_carpeta text, p_id text, p_accion accion_permiso) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if p_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  if p_carpeta = 'documentos' then
    return exists (select 1 from documentos d where d.id = p_id::uuid
                   and puede_documento(d.empresa_id, d.vehiculo_id, d.chofer_id, p_accion));
  elsif p_carpeta = 'inspecciones' then
    return exists (select 1 from inspecciones i where i.id = p_id::uuid
                   and puede_inspeccion(i.empresa_id, i.vehiculo_id, p_accion));
  end if;
  return false;
end;
$$;

revoke execute on function puede_registro_archivo(text, text, accion_permiso) from public, anon;
grant execute on function puede_registro_archivo(text, text, accion_permiso) to authenticated;

create or replace function archivos_reglas() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_carpeta text := split_part(new.ruta, '/', 2);
  v_id text := split_part(new.ruta, '/', 3);
begin
  if new.documento_id is not null then
    if not exists (select 1 from documentos where id = new.documento_id and empresa_id = new.empresa_id) then
      raise exception 'El documento no existe en la empresa.';
    end if;
    if v_carpeta <> 'documentos' or v_id <> new.documento_id::text then
      raise exception 'Ruta de archivo no válida.';
    end if;
    new.angulo := null;
  else
    if not exists (select 1 from inspecciones where id = new.inspeccion_id and empresa_id = new.empresa_id) then
      raise exception 'La inspección no existe en la empresa.';
    end if;
    if v_carpeta <> 'inspecciones' or v_id <> new.inspeccion_id::text then
      raise exception 'Ruta de archivo no válida.';
    end if;
    if new.tipo_mime = 'application/pdf' then
      raise exception 'En una inspección solo se aceptan fotos.';
    end if;
    new.angulo := coalesce(new.angulo, 'otro');
  end if;
  new.subido_por := coalesce(auth.uid(), new.subido_por);
  return new;
end;
$$;

-- Las políticas de archivos ahora usan la carpeta de la ruta (documentos o inspecciones).
drop policy if exists archivos_ver on archivos;
drop policy if exists archivos_crear on archivos;
drop policy if exists archivos_borrar on archivos;
create policy archivos_ver on archivos for select
  using (puede_registro_archivo(split_part(ruta, '/', 2), split_part(ruta, '/', 3), 'ver'));
create policy archivos_crear on archivos for insert
  with check (puede_registro_archivo(split_part(ruta, '/', 2), split_part(ruta, '/', 3), 'editar'));
create policy archivos_borrar on archivos for delete
  using (puede_registro_archivo(split_part(ruta, '/', 2), split_part(ruta, '/', 3), 'editar'));

-- Storage: subir y borrar según el registro dueño de la carpeta.
drop policy if exists archivos_subir on storage.objects;
drop policy if exists archivos_borrar on storage.objects;
create policy archivos_subir on storage.objects for insert with check (
  bucket_id = 'archivos'
  and (storage.foldername(name))[1] = mi_empresa_id()::text
  and puede_registro_archivo((storage.foldername(name))[2], (storage.foldername(name))[3], 'editar')
);
create policy archivos_borrar on storage.objects for delete using (
  bucket_id = 'archivos'
  and (storage.foldername(name))[1] = mi_empresa_id()::text
  and puede_registro_archivo((storage.foldername(name))[2], (storage.foldername(name))[3], 'editar')
);

-- -----------------------------------------------------------------------------
-- 4. Vista con fotos y estado
-- -----------------------------------------------------------------------------
create or replace view inspecciones_resumen with (security_invoker = true) as
select i.*,
  (select count(*) from archivos a where a.inspeccion_id = i.id) as fotos,
  (select count(distinct a.angulo) from archivos a
    where a.inspeccion_id = i.id and a.angulo in ('frente', 'atras', 'izquierdo', 'derecho', 'tablero')) as obligatorias
from inspecciones i;
