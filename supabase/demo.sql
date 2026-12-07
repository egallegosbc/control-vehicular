-- =============================================================================
-- Control Vehicular · Datos de demostración · Creado por EE Solutions
--
-- NO es una migración: solo se corre a mano, en una empresa de prueba o demo.
-- Cómo usarlo: Supabase → SQL Editor → pega todo este archivo → Run.
--
-- Qué crea en la empresa elegida:
--   · 3 sucursales (Sucursal A, B y C)
--   · 4 choferes
--   · 12 vehículos repartidos en sucursales, tipos y estados
-- Los tipos de unidad ya vienen en los catálogos base de cada empresa.
--
-- Se puede correr varias veces: lo que ya existe (mismo nombre) no se duplica.
-- No crea unidades "En renta": ese estado solo lo debe poner el módulo de Rentas.
-- =============================================================================

do $$
declare
  -- Si tienes más de una empresa, escribe aquí su nombre exacto, ej. 'Mi Empresa'.
  v_nombre_empresa text := null;

  v_empresa uuid;
  v_suc_a uuid;
  v_suc_b uuid;
  v_suc_c uuid;
  v_auto uuid;
  v_camioneta uuid;
  v_camion uuid;
  v_moto uuid;
  v_ch1 uuid;
  v_ch2 uuid;
  v_ch3 uuid;
  v_ch4 uuid;
begin
  -- 1. Empresa ---------------------------------------------------------------
  if v_nombre_empresa is null then
    if (select count(*) from empresas) <> 1 then
      raise exception 'Hay % empresas. Escribe el nombre de la tuya en v_nombre_empresa (arriba).',
        (select count(*) from empresas);
    end if;
    select id into v_empresa from empresas;
  else
    select id into v_empresa from empresas where nombre = v_nombre_empresa;
    if v_empresa is null then
      raise exception 'No existe una empresa llamada "%".', v_nombre_empresa;
    end if;
  end if;

  -- Por si la empresa se creó antes que los catálogos base.
  perform sembrar_catalogos_empresa(v_empresa);

  -- 2. Sucursales --------------------------------------------------------------
  insert into sucursales (empresa_id, nombre)
  select v_empresa, n
  from unnest(array['Sucursal A', 'Sucursal B', 'Sucursal C']) as n
  where not exists (select 1 from sucursales s where s.empresa_id = v_empresa and s.nombre = n);

  select id into v_suc_a from sucursales where empresa_id = v_empresa and nombre = 'Sucursal A';
  select id into v_suc_b from sucursales where empresa_id = v_empresa and nombre = 'Sucursal B';
  select id into v_suc_c from sucursales where empresa_id = v_empresa and nombre = 'Sucursal C';

  -- 3. Tipos de unidad (catálogo base) ------------------------------------------
  select id into v_auto      from catalogos where empresa_id = v_empresa and tipo = 'tipo_unidad' and nombre = 'Automóvil';
  select id into v_camioneta from catalogos where empresa_id = v_empresa and tipo = 'tipo_unidad' and nombre = 'Camioneta';
  select id into v_camion    from catalogos where empresa_id = v_empresa and tipo = 'tipo_unidad' and nombre = 'Camión';
  select id into v_moto      from catalogos where empresa_id = v_empresa and tipo = 'tipo_unidad' and nombre = 'Motocicleta';

  -- 4. Choferes (datos ficticios) ------------------------------------------------
  insert into choferes (empresa_id, sucursal_id, nombre, telefono, licencia_numero, licencia_tipo, licencia_vence)
  select v_empresa, c.suc, c.nombre, c.tel, c.lic, c.tipo, c.vence
  from (values
    (v_suc_a, 'Juan Pérez Ramírez',     '55 1234 5601', 'DEMO-0001', 'Tipo A', current_date + 400),
    (v_suc_a, 'María López Hernández',  '55 1234 5602', 'DEMO-0002', 'Tipo A', current_date + 20),
    (v_suc_b, 'Carlos Sánchez Torres',  '33 1234 5603', 'DEMO-0003', 'Tipo B', current_date + 250),
    (v_suc_c, 'Ana García Morales',     '81 1234 5604', 'DEMO-0004', 'Tipo A', current_date - 10)
  ) as c(suc, nombre, tel, lic, tipo, vence)
  where not exists (select 1 from choferes x where x.empresa_id = v_empresa and x.nombre = c.nombre);

  select id into v_ch1 from choferes where empresa_id = v_empresa and nombre = 'Juan Pérez Ramírez';
  select id into v_ch2 from choferes where empresa_id = v_empresa and nombre = 'María López Hernández';
  select id into v_ch3 from choferes where empresa_id = v_empresa and nombre = 'Carlos Sánchez Torres';
  select id into v_ch4 from choferes where empresa_id = v_empresa and nombre = 'Ana García Morales';

  -- 5. Vehículos (placas y VIN ficticios) -----------------------------------------
  insert into vehiculos (
    empresa_id, sucursal_id, nombre, tipo_id, marca, modelo, anio, placa, vin, color,
    kilometraje_actual, tarifa_diaria, estado, chofer_id, notas
  ) values
    (v_empresa, v_suc_a, 'Auto-01',      v_auto,      'Nissan',     'Versa',     2023, 'DEM-101-A', 'DEMO0000000000001', 'Blanco',  18450,  850.00, 'activo',         v_ch1, null),
    (v_empresa, v_suc_a, 'Auto-02',      v_auto,      'Chevrolet',  'Aveo',      2022, 'DEM-102-A', 'DEMO0000000000002', 'Gris',    42310,  750.00, 'activo',         null,  null),
    (v_empresa, v_suc_a, 'Camioneta-01', v_camioneta, 'Toyota',     'Hilux',     2024, 'DEM-103-A', 'DEMO0000000000003', 'Blanco',   9820, 1450.00, 'activo',         v_ch2, null),
    (v_empresa, v_suc_a, 'Camión-01',    v_camion,    'Isuzu',      'ELF 400',   2021, 'DEM-104-A', 'DEMO0000000000004', 'Blanco',  87600, 2200.00, 'en_taller',      null,  'Servicio de frenos en curso.'),
    (v_empresa, v_suc_b, 'Auto-03',      v_auto,      'Volkswagen', 'Virtus',    2024, 'DEM-201-B', 'DEMO0000000000005', 'Rojo',     6150,  950.00, 'activo',         v_ch3, null),
    (v_empresa, v_suc_b, 'Camioneta-02', v_camioneta, 'Nissan',     'NP300',     2023, 'DEM-202-B', 'DEMO0000000000006', 'Plata',   31200, 1300.00, 'activo',         null,  null),
    (v_empresa, v_suc_b, 'Camioneta-03', v_camioneta, 'Ford',       'Ranger',    2022, 'DEM-203-B', 'DEMO0000000000007', 'Azul',    55400, 1350.00, 'fuera_servicio', null,  'Espera de refacción de transmisión.'),
    (v_empresa, v_suc_b, 'Moto-01',      v_moto,      'Italika',    'FT150',     2024, 'DEM-204-B', 'DEMO0000000000008', 'Negro',    3200,  350.00, 'activo',         null,  'Unidad para mensajería.'),
    (v_empresa, v_suc_c, 'Auto-04',      v_auto,      'Kia',        'Rio',       2023, 'DEM-301-C', 'DEMO0000000000009', 'Blanco',  22780,  880.00, 'activo',         v_ch4, null),
    (v_empresa, v_suc_c, 'Camioneta-04', v_camioneta, 'Chevrolet',  'Tornado',   2024, 'DEM-302-C', 'DEMO0000000000010', 'Blanco',  12040, 1200.00, 'activo',         null,  null),
    (v_empresa, v_suc_c, 'Camión-02',    v_camion,    'Hino',       'Serie 300', 2020, 'DEM-303-C', 'DEMO0000000000011', 'Blanco', 132500, 2500.00, 'en_taller',      null,  'Afinación mayor programada.'),
    (v_empresa, v_suc_c, 'Auto-05',      v_auto,      'Nissan',     'Tsuru',     2017, 'DEM-304-C', 'DEMO0000000000012', 'Gris',   198300,    null, 'baja',           null,  'Dada de baja por antigüedad.')
  on conflict (empresa_id, nombre) do nothing;

  raise notice 'Datos de demostración listos.';
end $$;
