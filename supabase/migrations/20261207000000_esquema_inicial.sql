-- =============================================================================
-- Control Vehicular · Fase 1 · Esquema inicial
-- Creado por EE Solutions
--
-- Multiempresa: cada tabla de negocio lleva empresa_id y Row Level Security
-- (RLS) impide que una empresa vea o modifique datos de otra.
-- Permisos por rol: la tabla permisos_rol guarda la matriz del plan y las
-- políticas la consultan con la función tiene_permiso(modulo, accion).
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------
create type rol_usuario as enum (
  'super_admin',     -- dueño de la plataforma (EE Solutions)
  'admin_empresa',
  'gerente_flotilla',
  'capturista',      -- secretaria / capturista
  'taller',
  'contador',
  'chofer',
  'auditor'
);

create type accion_permiso as enum ('ver', 'crear', 'editar', 'borrar', 'aprobar');

create type estado_vehiculo as enum ('activo', 'en_renta', 'en_taller', 'fuera_servicio', 'baja');
create type tipo_costo as enum ('fijo', 'variable');
create type periodicidad as enum ('unica', 'mensual', 'anual');
create type tipo_mantenimiento as enum ('preventivo', 'correctivo');
create type estado_orden as enum ('abierta', 'en_proceso', 'cerrada', 'cancelada');
create type estado_renta as enum ('reservada', 'en_renta', 'devuelta', 'cancelada');
create type estado_aprobacion as enum ('pendiente', 'aprobado', 'rechazado');

-- -----------------------------------------------------------------------------
-- Empresas, sucursales y usuarios
-- -----------------------------------------------------------------------------
create table empresas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  rfc text,
  -- Módulos opcionales encendidos para esta empresa. 'rentas' activa Rentas y Clientes.
  modulos_activos text[] not null default '{}',
  activa boolean not null default true,
  creado_en timestamptz not null default now()
);

create table sucursales (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  nombre text not null,
  creado_en timestamptz not null default now()
);

-- Un perfil por usuario de Supabase Auth.
create table perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  empresa_id uuid references empresas(id) on delete cascade, -- null solo para super_admin
  nombre text not null,
  rol rol_usuario not null default 'capturista',
  -- Si no está vacío, el usuario solo ve estas sucursales.
  sucursales_permitidas uuid[] not null default '{}',
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  constraint perfil_empresa_requerida check (rol = 'super_admin' or empresa_id is not null)
);

-- Matriz de permisos (modulo × rol × acción). Ver seed.sql.
create table permisos_rol (
  rol rol_usuario not null,
  modulo text not null,
  accion accion_permiso not null,
  solo_propios boolean not null default false, -- "P" en la matriz: solo lo suyo
  primary key (rol, modulo, accion)
);

-- -----------------------------------------------------------------------------
-- Funciones de seguridad (security definer para evitar recursión de RLS)
-- -----------------------------------------------------------------------------
create or replace function mi_empresa_id() returns uuid
language sql stable security definer set search_path = public as $$
  select empresa_id from perfiles where id = auth.uid() and activo
$$;

create or replace function mi_rol() returns rol_usuario
language sql stable security definer set search_path = public as $$
  select rol from perfiles where id = auth.uid() and activo
$$;

create or replace function es_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(mi_rol() = 'super_admin', false)
$$;

create or replace function tiene_permiso(p_modulo text, p_accion accion_permiso) returns boolean
language sql stable security definer set search_path = public as $$
  select es_super_admin() or exists (
    select 1 from permisos_rol
    where rol = mi_rol() and modulo = p_modulo and accion = p_accion
  )
$$;

-- Acceso a una fila de la propia empresa con permiso sobre el módulo.
create or replace function puede(p_empresa uuid, p_modulo text, p_accion accion_permiso) returns boolean
language sql stable security definer set search_path = public as $$
  select es_super_admin() or (p_empresa = mi_empresa_id() and tiene_permiso(p_modulo, p_accion))
$$;

create or replace function modulo_activo(p_empresa uuid, p_modulo text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select p_modulo = any(modulos_activos) from empresas where id = p_empresa), false)
$$;

-- -----------------------------------------------------------------------------
-- Catálogos configurables por empresa
-- (sustituyen los valores fijos de la app anterior: tipos de unidad, bancos,
--  formas de pago, talleres, destinos, conceptos de gasto, tipos de documento)
-- -----------------------------------------------------------------------------
create table catalogos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  tipo text not null check (tipo in (
    'tipo_unidad', 'forma_pago', 'taller', 'destino', 'concepto_gasto', 'tipo_documento', 'combustible'
  )),
  nombre text not null,
  activo boolean not null default true,
  orden int not null default 0,
  unique (empresa_id, tipo, nombre)
);

-- -----------------------------------------------------------------------------
-- Vehículos y choferes
-- -----------------------------------------------------------------------------
create table choferes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  sucursal_id uuid references sucursales(id),
  usuario_id uuid references perfiles(id), -- si el chofer usa el sistema
  nombre text not null,
  telefono text,
  correo text,
  licencia_numero text,
  licencia_tipo text,
  licencia_vence date,
  contacto_emergencia text,
  activo boolean not null default true,
  notas text,
  creado_en timestamptz not null default now()
);

create table vehiculos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  sucursal_id uuid references sucursales(id),
  nombre text not null,            -- identificador interno, ej. Camioneta-01
  tipo_id uuid references catalogos(id),
  marca text,
  modelo text,
  anio int check (anio between 1950 and 2100),
  placa text,
  vin text,
  color text,
  kilometraje_actual numeric(12, 1) not null default 0,
  tarifa_diaria numeric(12, 2),    -- para el módulo de rentas
  estado estado_vehiculo not null default 'activo',
  chofer_id uuid references choferes(id),
  foto_path text,
  notas text,
  creado_en timestamptz not null default now(),
  unique (empresa_id, nombre)
);

-- -----------------------------------------------------------------------------
-- Documentos y seguros (con vencimiento para alertas)
-- -----------------------------------------------------------------------------
create table documentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  vehiculo_id uuid references vehiculos(id) on delete cascade,
  chofer_id uuid references choferes(id) on delete cascade,
  tipo_id uuid references catalogos(id),
  descripcion text,
  numero text,                 -- número de póliza, folio, etc.
  proveedor text,              -- aseguradora, dependencia
  costo numeric(12, 2),
  vigente_desde date,
  vence_el date,
  dias_aviso int not null default 30,
  archivo_path text,
  creado_en timestamptz not null default now(),
  constraint documento_de_algo check (vehiculo_id is not null or chofer_id is not null)
);

-- -----------------------------------------------------------------------------
-- Combustible
-- -----------------------------------------------------------------------------
create table cargas_combustible (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  vehiculo_id uuid not null references vehiculos(id) on delete cascade,
  chofer_id uuid references choferes(id),
  fecha date not null default current_date,
  litros numeric(10, 2) not null check (litros > 0),
  monto numeric(12, 2) not null check (monto >= 0),
  kilometraje numeric(12, 1),
  estacion text,
  forma_pago_id uuid references catalogos(id),
  ticket_path text,
  registrado_por uuid references perfiles(id) default auth.uid(),
  creado_en timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Mantenimiento
-- -----------------------------------------------------------------------------
create table planes_mantenimiento (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  vehiculo_id uuid not null references vehiculos(id) on delete cascade,
  servicio text not null,               -- ej. Cambio de aceite
  cada_km numeric(12, 1),
  cada_dias int,
  ultimo_km numeric(12, 1),
  ultima_fecha date,
  check (cada_km is not null or cada_dias is not null)
);

create table ordenes_servicio (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  vehiculo_id uuid not null references vehiculos(id) on delete cascade,
  tipo tipo_mantenimiento not null,
  plan_id uuid references planes_mantenimiento(id),
  descripcion text not null,
  taller_id uuid references catalogos(id),
  kilometraje numeric(12, 1),
  fecha_entrada date not null default current_date,
  fecha_salida date,
  costo_total numeric(12, 2) not null default 0,
  estado estado_orden not null default 'abierta',
  reportado_por uuid references perfiles(id) default auth.uid(),
  creado_en timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Gastos y costos (fijos y variables)
-- -----------------------------------------------------------------------------
create table gastos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  vehiculo_id uuid references vehiculos(id) on delete set null, -- null = gasto general
  orden_servicio_id uuid references ordenes_servicio(id) on delete set null,
  tipo tipo_costo not null default 'variable',
  concepto_id uuid references catalogos(id),
  concepto text not null,
  monto numeric(12, 2) not null check (monto >= 0),
  periodicidad periodicidad not null default 'unica',
  forma_pago_id uuid references catalogos(id),
  fecha date not null default current_date,
  comprobante_path text,
  aprobacion estado_aprobacion not null default 'pendiente',
  aprobado_por uuid references perfiles(id),
  descripcion text,
  registrado_por uuid references perfiles(id) default auth.uid(),
  creado_en timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Módulo de rentas (activable): clientes, rentas y pagos
-- -----------------------------------------------------------------------------
create table clientes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  nombre text not null,
  telefono text,
  correo text,
  identificacion text,          -- INE / pasaporte
  licencia text,
  rfc text,
  razon_social text,
  regimen_fiscal text,
  codigo_postal_fiscal text,
  limite_credito numeric(12, 2) not null default 0,
  bloqueado boolean not null default false, -- lista negra
  notas text,
  creado_en timestamptz not null default now()
);

create table rentas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  folio bigint generated always as identity,
  vehiculo_id uuid not null references vehiculos(id),
  cliente_id uuid references clientes(id),
  destino_id uuid references catalogos(id),
  estado estado_renta not null default 'en_renta',
  fecha_inicio date not null,
  fecha_fin date not null,
  km_salida numeric(12, 1),
  km_regreso numeric(12, 1),
  tarifa_diaria numeric(12, 2) not null check (tarifa_diaria >= 0),
  dias int generated always as (greatest(fecha_fin - fecha_inicio, 1)) stored,
  subtotal numeric(12, 2) generated always as (tarifa_diaria * greatest(fecha_fin - fecha_inicio, 1)) stored,
  aplica_iva boolean not null default true,
  tasa_iva numeric(5, 2) not null default 16,
  deposito numeric(12, 2) not null default 0,
  cargos_extra numeric(12, 2) not null default 0,
  notas text,
  registrado_por uuid references perfiles(id) default auth.uid(),
  creado_en timestamptz not null default now(),
  constraint fechas_validas check (fecha_fin >= fecha_inicio)
);

-- Una renta puede pagarse con varios métodos (pago dividido) y en abonos.
create table pagos_renta (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  renta_id uuid not null references rentas(id) on delete cascade,
  forma_pago_id uuid references catalogos(id),
  monto numeric(12, 2) not null check (monto > 0),
  fecha date not null default current_date,
  referencia text,
  creado_en timestamptz not null default now()
);

-- Evita rentar dos veces la misma unidad en fechas que se cruzan.
create extension if not exists btree_gist;
alter table rentas add constraint sin_doble_renta exclude using gist (
  vehiculo_id with =,
  daterange(fecha_inicio, fecha_fin, '[]') with &&
) where (estado in ('reservada', 'en_renta'));

-- Total con IVA calculado al leer.
create view rentas_resumen with (security_invoker = true) as
select
  r.*,
  round(r.subtotal + r.cargos_extra, 2) as importe,
  round(case when r.aplica_iva then (r.subtotal + r.cargos_extra) * r.tasa_iva / 100 else 0 end, 2) as iva,
  round((r.subtotal + r.cargos_extra) * (1 + case when r.aplica_iva then r.tasa_iva / 100 else 0 end), 2) as total,
  coalesce((select sum(p.monto) from pagos_renta p where p.renta_id = r.id), 0) as pagado
from rentas r;

-- -----------------------------------------------------------------------------
-- Bitácora de auditoría (quién cambió qué)
-- -----------------------------------------------------------------------------
create table bitacora (
  id bigint generated always as identity primary key,
  empresa_id uuid,
  tabla text not null,
  registro_id uuid,
  operacion text not null,
  usuario_id uuid default auth.uid(),
  antes jsonb,
  despues jsonb,
  creado_en timestamptz not null default now()
);

create or replace function registrar_bitacora() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  fila jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  insert into bitacora (empresa_id, tabla, registro_id, operacion, antes, despues)
  values (
    (fila ->> 'empresa_id')::uuid,
    tg_table_name,
    (fila ->> 'id')::uuid,
    tg_op,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return null;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'vehiculos', 'choferes', 'documentos', 'cargas_combustible', 'planes_mantenimiento',
    'ordenes_servicio', 'gastos', 'clientes', 'rentas', 'pagos_renta', 'catalogos', 'sucursales'
  ] loop
    execute format(
      'create trigger %I after insert or update or delete on %I for each row execute function registrar_bitacora()',
      'bitacora_' || t, t
    );
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- Índices
-- -----------------------------------------------------------------------------
create index on vehiculos (empresa_id);
create index on choferes (empresa_id);
create index on documentos (empresa_id, vence_el);
create index on cargas_combustible (empresa_id, vehiculo_id, fecha);
create index on ordenes_servicio (empresa_id, vehiculo_id);
create index on gastos (empresa_id, fecha);
create index on clientes (empresa_id);
create index on rentas (empresa_id, fecha_inicio);
create index on pagos_renta (renta_id);
create index on bitacora (empresa_id, creado_en desc);

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table empresas enable row level security;
alter table sucursales enable row level security;
alter table perfiles enable row level security;
alter table permisos_rol enable row level security;
alter table catalogos enable row level security;

create policy empresas_ver on empresas for select
  using (es_super_admin() or id = mi_empresa_id());
create policy empresas_editar on empresas for update
  using (es_super_admin() or (id = mi_empresa_id() and mi_rol() = 'admin_empresa'));
create policy empresas_crear on empresas for insert with check (es_super_admin());

create policy perfiles_ver on perfiles for select
  using (id = auth.uid() or puede(empresa_id, 'usuarios', 'ver'));
create policy perfiles_crear on perfiles for insert
  with check (puede(empresa_id, 'usuarios', 'crear') and (rol <> 'super_admin' or es_super_admin()));
create policy perfiles_editar on perfiles for update
  using (puede(empresa_id, 'usuarios', 'editar'))
  with check (rol <> 'super_admin' or es_super_admin());
create policy perfiles_borrar on perfiles for delete
  using (puede(empresa_id, 'usuarios', 'borrar'));

create policy permisos_ver on permisos_rol for select using (auth.uid() is not null);
create policy permisos_admin on permisos_rol for all using (es_super_admin()) with check (es_super_admin());

create policy sucursales_ver on sucursales for select
  using (es_super_admin() or empresa_id = mi_empresa_id());
create policy sucursales_admin on sucursales for all
  using (puede(empresa_id, 'configuracion', 'editar'))
  with check (puede(empresa_id, 'configuracion', 'editar'));

create policy catalogos_ver on catalogos for select
  using (es_super_admin() or empresa_id = mi_empresa_id());
create policy catalogos_admin on catalogos for all
  using (puede(empresa_id, 'configuracion', 'editar'))
  with check (puede(empresa_id, 'configuracion', 'editar'));

-- Políticas estándar para cada tabla de negocio según su módulo.
do $$
declare
  par text[];
  t text;
  m text;
  extra text;
begin
  foreach par slice 1 in array array[
    array['vehiculos', 'vehiculos'],
    array['choferes', 'choferes'],
    array['documentos', 'documentos'],
    array['cargas_combustible', 'combustible'],
    array['planes_mantenimiento', 'mantenimiento'],
    array['ordenes_servicio', 'mantenimiento'],
    array['gastos', 'gastos'],
    array['clientes', 'clientes'],
    array['rentas', 'rentas'],
    array['pagos_renta', 'rentas']
  ] loop
    t := par[1];
    m := par[2];
    -- Rentas y clientes solo funcionan si la empresa tiene el módulo activo.
    extra := case when m in ('rentas', 'clientes')
      then format(' and (es_super_admin() or modulo_activo(empresa_id, %L))', 'rentas') else '' end;

    execute format('alter table %I enable row level security', t);
    execute format('create policy %I on %I for select using (puede(empresa_id, %L, ''ver'')%s)',
      t || '_ver', t, m, extra);
    execute format('create policy %I on %I for insert with check (puede(empresa_id, %L, ''crear'')%s)',
      t || '_crear', t, m, extra);
    execute format('create policy %I on %I for update using (puede(empresa_id, %L, ''editar'')%s)',
      t || '_editar', t, m, extra);
    execute format('create policy %I on %I for delete using (puede(empresa_id, %L, ''borrar'')%s)',
      t || '_borrar', t, m, extra);
  end loop;
end $$;

alter table bitacora enable row level security;
create policy bitacora_ver on bitacora for select
  using (puede(empresa_id, 'bitacora', 'ver'));
-- Nadie escribe en la bitácora directamente: solo el trigger (security definer).

-- -----------------------------------------------------------------------------
-- Archivos (Supabase Storage): carpeta por empresa → {empresa_id}/...
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('archivos', 'archivos', false)
on conflict (id) do nothing;

create policy archivos_ver on storage.objects for select
  using (bucket_id = 'archivos' and (es_super_admin() or (storage.foldername(name))[1] = mi_empresa_id()::text));
create policy archivos_subir on storage.objects for insert
  with check (bucket_id = 'archivos' and (storage.foldername(name))[1] = mi_empresa_id()::text);
create policy archivos_borrar on storage.objects for delete
  using (bucket_id = 'archivos' and (storage.foldername(name))[1] = mi_empresa_id()::text
         and mi_rol() in ('admin_empresa', 'gerente_flotilla'));
