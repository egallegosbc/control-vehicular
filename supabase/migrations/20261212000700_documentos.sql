-- =============================================================================
-- Documentos y seguros + base de archivos · Creado por EE Solutions
--
-- 1. Documentos: notas, datos de seguro (cobertura, deducible, teléfono de
--    siniestros), renovación con historial y reglas (misma empresa, fechas en
--    orden, de un vehículo O de un chofer).
-- 2. Alcance: el documento se ve según la sucursal de su vehículo o chofer; el
--    rol chofer (solo lo propio) ve los suyos y los de sus unidades.
-- 3. Tabla `archivos`: fotos y PDF adjuntos. La reutilizarán Inspección,
--    Combustible y Mantenimiento. Los archivos viven en Storage (bucket
--    "archivos") y solo se pueden abrir si el usuario puede ver su registro.
-- 4. Vista documentos_resumen con el estado de vencimiento (hora de México).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Documentos
-- -----------------------------------------------------------------------------
alter table documentos add column if not exists notas text;
alter table documentos add column if not exists cobertura text;
alter table documentos add column if not exists deducible text;
alter table documentos add column if not exists telefono_siniestros text;
-- Renovación: el documento nuevo apunta al que renueva; el viejo queda "reemplazado".
alter table documentos add column if not exists renueva_a uuid references documentos(id) on delete set null;
alter table documentos add column if not exists reemplazado boolean not null default false;

alter table documentos add constraint documentos_cobertura
  check (cobertura in ('amplia', 'limitada', 'rc'));
alter table documentos add constraint documentos_fechas
  check (vence_el is null or vigente_desde is null or vence_el >= vigente_desde);
alter table documentos add constraint documentos_dias_aviso
  check (dias_aviso between 0 and 365);
alter table documentos add constraint documentos_costo
  check (costo is null or costo >= 0);
-- De un vehículo O de un chofer, no de los dos (not valid: no revisa filas viejas).
alter table documentos add constraint documentos_de_uno
  check (num_nonnulls(vehiculo_id, chofer_id) = 1) not valid;

-- Un documento se renueva una sola vez (la renovación de la renovación sigue la cadena).
create unique index if not exists documentos_renueva_unica on documentos (renueva_a) where renueva_a is not null;
create index if not exists documentos_vehiculo_idx on documentos (vehiculo_id);
create index if not exists documentos_chofer_idx on documentos (chofer_id);

create or replace function documentos_reglas() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_anterior documentos%rowtype;
begin
  if tg_op = 'UPDATE' then
    if new.empresa_id is distinct from old.empresa_id then
      raise exception 'Un documento no puede cambiar de empresa.' using errcode = '42501';
    end if;
    -- La cadena de renovación y la marca de reemplazo solo las maneja la base
    -- (el trigger documentos_cadena, que corre "dentro" de otro trigger: profundidad > 1).
    -- (También cuando se borra el documento anterior: la base pone renueva_a en null.)
    if pg_trigger_depth() <= 1 then
      new.renueva_a := old.renueva_a;
      new.reemplazado := old.reemplazado;
    end if;
  else
    new.reemplazado := false;
  end if;

  if new.vehiculo_id is not null
     and not exists (select 1 from vehiculos where id = new.vehiculo_id and empresa_id = new.empresa_id) then
    raise exception 'El vehículo no existe en la empresa.';
  end if;
  if new.chofer_id is not null
     and not exists (select 1 from choferes where id = new.chofer_id and empresa_id = new.empresa_id) then
    raise exception 'El chofer no existe en la empresa.';
  end if;
  if new.tipo_id is not null and not exists (
    select 1 from catalogos where id = new.tipo_id and empresa_id = new.empresa_id and tipo = 'tipo_documento'
  ) then
    raise exception 'Tipo de documento no válido.';
  end if;

  if tg_op = 'INSERT' and new.renueva_a is not null then
    select * into v_anterior from documentos where id = new.renueva_a;
    if not found or v_anterior.empresa_id <> new.empresa_id then
      raise exception 'El documento que se renueva no existe.';
    end if;
    if v_anterior.reemplazado then
      raise exception 'Ese documento ya se renovó; renueva el más reciente.';
    end if;
    if v_anterior.vehiculo_id is distinct from new.vehiculo_id or v_anterior.chofer_id is distinct from new.chofer_id then
      raise exception 'La renovación debe ser del mismo vehículo o chofer.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists documentos_reglas on documentos;
create trigger documentos_reglas before insert or update on documentos
  for each row execute function documentos_reglas();

-- Al renovar, el anterior queda reemplazado; si se borra la renovación, vuelve a estar vigente.
create or replace function documentos_cadena() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.renueva_a is not null then
    update documentos set reemplazado = true where id = new.renueva_a;
  elsif tg_op = 'DELETE' and old.renueva_a is not null then
    update documentos set reemplazado = false where id = old.renueva_a;
  end if;
  return null;
end;
$$;

drop trigger if exists documentos_cadena on documentos;
create trigger documentos_cadena after insert or delete on documentos
  for each row execute function documentos_cadena();

-- -----------------------------------------------------------------------------
-- 2. Alcance
-- -----------------------------------------------------------------------------
create or replace function puede_documento(
  p_empresa uuid, p_vehiculo uuid, p_chofer uuid, p_accion accion_permiso
) returns boolean
language sql stable security definer set search_path = public as $$
  select puede(p_empresa, 'documentos', p_accion)
     and (p_vehiculo is null or exists (
           select 1 from vehiculos v where v.id = p_vehiculo and en_mi_sucursal(v.sucursal_id)
             and (not solo_propios('documentos', p_accion) or es_mi_chofer(v.chofer_id))))
     and (p_chofer is null or exists (
           select 1 from choferes c where c.id = p_chofer and en_mi_sucursal(c.sucursal_id)
             and (not solo_propios('documentos', p_accion) or c.usuario_id = auth.uid())))
$$;

drop policy if exists documentos_ver on documentos;
drop policy if exists documentos_crear on documentos;
drop policy if exists documentos_editar on documentos;
drop policy if exists documentos_borrar on documentos;

create policy documentos_ver on documentos for select
  using (puede_documento(empresa_id, vehiculo_id, chofer_id, 'ver'));
create policy documentos_crear on documentos for insert
  with check (puede_documento(empresa_id, vehiculo_id, chofer_id, 'crear'));
create policy documentos_editar on documentos for update
  using (puede_documento(empresa_id, vehiculo_id, chofer_id, 'editar'))
  with check (puede_documento(empresa_id, vehiculo_id, chofer_id, 'editar'));
create policy documentos_borrar on documentos for delete
  using (puede_documento(empresa_id, vehiculo_id, chofer_id, 'borrar'));

revoke execute on function puede_documento(uuid, uuid, uuid, accion_permiso) from public, anon;
grant execute on function puede_documento(uuid, uuid, uuid, accion_permiso) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Archivos adjuntos (fotos y PDF)
-- -----------------------------------------------------------------------------
-- Cada archivo pertenece a UN registro. Hoy: documentos; después se agregan
-- columnas para inspecciones, cargas de combustible y órdenes de servicio.
create table if not exists archivos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  documento_id uuid references documentos(id) on delete cascade,
  ruta text not null unique,          -- ruta en Storage: {empresa}/documentos/{documento}/{archivo}
  nombre text not null,               -- nombre original, para mostrar y descargar
  tipo_mime text not null,
  tamano int not null check (tamano > 0 and tamano <= 10485760),
  subido_por uuid references perfiles(id) default auth.uid(),
  creado_en timestamptz not null default now(),
  constraint archivos_de_algo check (num_nonnulls(documento_id) = 1),
  constraint archivos_tipo check (tipo_mime in (
    'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'
  )),
  constraint archivos_ruta_empresa check (split_part(ruta, '/', 1) = empresa_id::text)
);
create index if not exists archivos_documento_idx on archivos (documento_id);

-- Permisos del archivo = permisos sobre su registro. Subir o quitar un archivo
-- cuenta como editar el registro.
create or replace function puede_archivo(p_documento uuid, p_accion accion_permiso) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from documentos d
    where d.id = p_documento and puede_documento(d.empresa_id, d.vehiculo_id, d.chofer_id, p_accion)
  )
$$;

create or replace function archivos_reglas() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.documento_id is not null and not exists (
    select 1 from documentos where id = new.documento_id and empresa_id = new.empresa_id
  ) then
    raise exception 'El documento no existe en la empresa.';
  end if;
  if split_part(new.ruta, '/', 3) <> new.documento_id::text or split_part(new.ruta, '/', 2) <> 'documentos' then
    raise exception 'Ruta de archivo no válida.';
  end if;
  new.subido_por := coalesce(auth.uid(), new.subido_por);
  return new;
end;
$$;

drop trigger if exists archivos_reglas on archivos;
create trigger archivos_reglas before insert on archivos
  for each row execute function archivos_reglas();

alter table archivos enable row level security;
create policy archivos_ver on archivos for select using (puede_archivo(documento_id, 'ver'));
create policy archivos_crear on archivos for insert with check (puede_archivo(documento_id, 'editar'));
create policy archivos_borrar on archivos for delete using (puede_archivo(documento_id, 'editar'));
-- No hay política de UPDATE: un archivo no se modifica, se quita y se sube otro.

revoke execute on function puede_archivo(uuid, accion_permiso) from public, anon;
grant execute on function puede_archivo(uuid, accion_permiso) to authenticated;

create trigger bitacora_archivos after insert or update or delete on archivos
  for each row execute function registrar_bitacora();

-- Storage: límite de 10 MB y solo fotos o PDF en el bucket.
update storage.buckets
set file_size_limit = 10485760,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']
where id = 'archivos';

-- Storage: antes bastaba con ser de la empresa para abrir cualquier archivo.
-- Ahora solo se abre, sube o borra si el usuario puede ver/editar su registro.
drop policy if exists archivos_ver on storage.objects;
drop policy if exists archivos_subir on storage.objects;
drop policy if exists archivos_borrar on storage.objects;

create policy archivos_ver on storage.objects for select using (
  bucket_id = 'archivos' and (
    es_super_admin()
    -- La fila de `archivos` se registra antes de subir (y su RLS decide quién la ve).
    or exists (select 1 from public.archivos a where a.ruta = name)
  )
);
create policy archivos_subir on storage.objects for insert with check (
  bucket_id = 'archivos'
  and (storage.foldername(name))[1] = mi_empresa_id()::text
  and (storage.foldername(name))[2] = 'documentos'
  and puede_archivo(((storage.foldername(name))[3])::uuid, 'editar')
);
create policy archivos_borrar on storage.objects for delete using (
  bucket_id = 'archivos'
  and (storage.foldername(name))[1] = mi_empresa_id()::text
  and (storage.foldername(name))[2] = 'documentos'
  and puede_archivo(((storage.foldername(name))[3])::uuid, 'editar')
);

-- -----------------------------------------------------------------------------
-- 4. Vista con el estado de vencimiento
-- -----------------------------------------------------------------------------
create or replace view documentos_resumen with (security_invoker = true) as
select d.*,
  case
    when d.vence_el is null then 'sin_fecha'
    when d.vence_el < (now() at time zone 'America/Mexico_City')::date then 'vencido'
    when d.vence_el <= (now() at time zone 'America/Mexico_City')::date + d.dias_aviso then 'por_vencer'
    else 'vigente'
  end as estado_vencimiento,
  (select count(*) from archivos a where a.documento_id = d.id) as archivos
from documentos d;
