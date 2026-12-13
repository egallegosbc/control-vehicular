-- =============================================================================
-- Control Vehicular · Datos de demostración · Creado por EE Solutions
--
-- NO es una migración: solo se corre a mano, en una empresa de prueba o demo.
-- Cómo usarlo: Supabase → SQL Editor → pega todo este archivo → Run.
--
-- Qué crea en la empresa elegida:
--   · 3 sucursales (Sucursal A, B y C)
--   · 5 choferes (uno dado de baja), con licencias vigentes, por vencer y vencidas
--   · 12 vehículos repartidos en sucursales, tipos y estados
--   · Módulo de Rentas encendido, 3 destinos, 4 clientes (uno en lista negra)
--   · 4 rentas: una en curso, una atrasada, una reservada y una devuelta
--   · Documentos: pólizas (vigente, por vencer, vencida y una renovada), tarjeta de
--     circulación, verificaciones y la copia de una licencia (sin archivos adjuntos)
--   · 2 inspecciones (una con pendiente), sin fotos
-- Los tipos de unidad ya vienen en los catálogos base de cada empresa.
-- Requiere las migraciones hasta 20261212000800_inspecciones.sql aplicadas.
--
-- Se puede correr varias veces: lo que ya existe (mismo nombre) no se duplica.
-- Las unidades quedan "En renta" a través de rentas reales (el trigger de la base).
-- =============================================================================

do $$
declare
  -- Si tienes más de una empresa, escribe aquí su nombre exacto, ej. 'Mi Empresa'.
  v_nombre_empresa text := null;

  v_empresa uuid;
  v_suc_a uuid;
  v_suc_b uuid;
  v_suc_c uuid;
  v_baja uuid;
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
  -- Semáforo de licencia: Juan y Carlos vigentes, María por vencer, Ana vencida.
  insert into choferes (empresa_id, sucursal_id, nombre, telefono, correo, licencia_numero, licencia_tipo,
    licencia_vence, contacto_emergencia)
  select v_empresa, c.suc, c.nombre, c.tel, c.correo, c.lic, c.tipo, c.vence, c.emergencia
  from (values
    (v_suc_a, 'Juan Pérez Ramírez',    '55 1234 5601', 'juan.perez@ejemplo.com',  'DEMO-0001', 'federal_c',             current_date + 400, 'Rosa Ramírez (esposa) · 55 1234 5701'),
    (v_suc_a, 'María López Hernández', '55 1234 5602', 'maria.lopez@ejemplo.com', 'DEMO-0002', 'estatal_chofer',        current_date + 20,  'Luis López (hermano) · 55 1234 5702'),
    (v_suc_b, 'Carlos Sánchez Torres', '33 1234 5603', null,                      'DEMO-0003', 'federal_b',             current_date + 250, 'Elena Torres (madre) · 33 1234 5703'),
    (v_suc_c, 'Ana García Morales',    '81 1234 5604', 'ana.garcia@ejemplo.com',  'DEMO-0004', 'estatal_automovilista', current_date - 10,  null)
  ) as c(suc, nombre, tel, correo, lic, tipo, vence, emergencia)
  where not exists (select 1 from choferes x where x.empresa_id = v_empresa and x.nombre = c.nombre);

  -- Antes de la migración 0600 el tipo se escribía a mano ("Tipo A"); aquí se pasa a la lista.
  update choferes x
  set licencia_tipo = c.tipo,
      notas = nullif(btrim(regexp_replace(coalesce(x.notas, ''), 'Tipo de licencia anterior: [^\n]*', '', 'g')), '')
  from (values ('DEMO-0001', 'federal_c'), ('DEMO-0002', 'estatal_chofer'),
               ('DEMO-0003', 'federal_b'), ('DEMO-0004', 'estatal_automovilista')) as c(lic, tipo)
  where x.empresa_id = v_empresa and x.licencia_numero = c.lic and x.licencia_tipo is null;

  -- Un chofer dado de baja, para ver el filtro "Bajas" (solo la primera vez).
  v_baja := null;
  insert into choferes (empresa_id, sucursal_id, nombre, telefono, licencia_numero, licencia_tipo, licencia_vence)
  select v_empresa, v_suc_b, 'Pedro Ruiz Ochoa', '33 1234 5605', 'DEMO-0005', 'federal_c', current_date + 90
  where not exists (select 1 from choferes x where x.empresa_id = v_empresa and x.nombre = 'Pedro Ruiz Ochoa')
  returning id into v_baja;
  if v_baja is not null then
    update choferes set activo = false, notas = 'Dejó la empresa (dato de ejemplo).' where id = v_baja;
  end if;

  -- Solo choferes activos: si diste de baja a alguno al probar, su unidad queda sin chofer
  -- (la base no deja asignar choferes dados de baja).
  select id into v_ch1 from choferes where empresa_id = v_empresa and nombre = 'Juan Pérez Ramírez' and activo;
  select id into v_ch2 from choferes where empresa_id = v_empresa and nombre = 'María López Hernández' and activo;
  select id into v_ch3 from choferes where empresa_id = v_empresa and nombre = 'Carlos Sánchez Torres' and activo;
  select id into v_ch4 from choferes where empresa_id = v_empresa and nombre = 'Ana García Morales' and activo;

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

  -- 6. Rentas ------------------------------------------------------------------
  -- Enciende el módulo de Rentas (y Clientes) en la empresa.
  update empresas set modulos_activos = array_append(modulos_activos, 'rentas')
  where id = v_empresa and not ('rentas' = any(modulos_activos));

  -- Destinos de ejemplo (además de "Local" y "Foráneo", que vienen de base).
  insert into catalogos (empresa_id, tipo, nombre, orden)
  select v_empresa, 'destino', d.nombre, d.orden
  from (values ('Querétaro', 3), ('Guadalajara', 4), ('Monterrey', 5)) as d(nombre, orden)
  on conflict do nothing;

  -- Clientes ficticios (uno en lista negra).
  insert into clientes (empresa_id, nombre, telefono, identificacion, bloqueado, motivo_bloqueo)
  select v_empresa, c.nombre, c.tel, c.ident, c.bloq,
         case when c.bloq then 'Dejó dos rentas sin pagar (dato de ejemplo)' end
  from (values
    ('Constructora Demo SA de CV', '55 4000 1001', 'DEMO-RFC-001', false),
    ('Laura Méndez Ruiz',          '55 4000 1002', 'INE-DEMO-002', false),
    ('Roberto Díaz Campos',        '33 4000 1003', 'INE-DEMO-003', false),
    ('Cliente Moroso Demo',        '81 4000 1004', 'INE-DEMO-004', true)
  ) as c(nombre, tel, ident, bloq)
  where not exists (select 1 from clientes x where x.empresa_id = v_empresa and x.nombre = c.nombre);

  -- Rentas de ejemplo (fechas relativas a hoy). El trigger de rentas cambia solo
  -- el estado y el kilometraje de las unidades. Si una ya existe, no se repite.
  declare
    r record;
    v_id uuid;
  begin
    for r in
      select * from (values
        -- unidad,         cliente,                       inicio,              fin,                 estado,      pago
        ('Auto-02',      'Laura Méndez Ruiz',           current_date - 2,    current_date + 3,    'en_renta',  1500.00),
        ('Camioneta-02', 'Constructora Demo SA de CV',  current_date - 10,   current_date - 1,    'en_renta',  0.00),
        ('Auto-04',      'Roberto Díaz Campos',         current_date + 5,    current_date + 8,    'reservada', 500.00),
        ('Camioneta-04', 'Constructora Demo SA de CV',  current_date - 20,   current_date - 15,   'devuelta',  null)
      ) as t(unidad, cliente, inicio, fin, estado, pago)
    loop
      if exists (
        select 1 from rentas x join vehiculos v on v.id = x.vehiculo_id
        where x.empresa_id = v_empresa and v.nombre = r.unidad and x.fecha_inicio = r.inicio
      ) then
        continue;
      end if;

      begin
        insert into rentas (empresa_id, vehiculo_id, cliente_id, destino_id, estado, fecha_inicio, fecha_fin, tarifa_diaria)
        select v_empresa, v.id, c.id,
               (select id from catalogos where empresa_id = v_empresa and tipo = 'destino' order by orden limit 1),
               case when r.estado = 'reservada' then 'reservada' else 'en_renta' end::estado_renta,
               r.inicio, r.fin, coalesce(v.tarifa_diaria, 800)
        from vehiculos v, clientes c
        where v.empresa_id = v_empresa and v.nombre = r.unidad
          and c.empresa_id = v_empresa and c.nombre = r.cliente
        returning id into v_id;

        -- La devuelta se cierra con km de regreso (el trigger actualiza la unidad).
        if r.estado = 'devuelta' then
          update rentas set estado = 'devuelta', km_regreso = km_salida + 640 where id = v_id;
          insert into pagos_renta (empresa_id, renta_id, forma_pago_id, monto, fecha)
          select v_empresa, v_id, (select id from catalogos where empresa_id = v_empresa and tipo = 'forma_pago' and nombre = 'Transferencia'),
                 total, r.fin
          from rentas_resumen where id = v_id;
        elsif r.pago > 0 then
          insert into pagos_renta (empresa_id, renta_id, forma_pago_id, monto, fecha)
          values (v_empresa, v_id, (select id from catalogos where empresa_id = v_empresa and tipo = 'forma_pago' and nombre = 'Efectivo'),
                  r.pago, r.inicio);
        end if;
      exception when others then
        -- Si la unidad no está disponible (p. ej. ya se rentó a mano), se omite esa renta.
        raise notice 'Renta de ejemplo omitida (%): %', r.unidad, sqlerrm;
      end;
    end loop;
  end;

  -- 7. Documentos y seguros (solo si la empresa aún no tiene documentos de ejemplo) ----
  -- Pólizas vigente, por vencer y vencida; una póliza renovada (con su historial);
  -- tarjeta de circulación, verificación y la copia de la licencia de un chofer.
  if not exists (select 1 from documentos where empresa_id = v_empresa and numero like 'DEMO-%') then
    declare
      v_tipo_poliza uuid := (select id from catalogos where empresa_id = v_empresa and tipo = 'tipo_documento' and nombre = 'Póliza de seguro');
      v_tipo_tarjeta uuid := (select id from catalogos where empresa_id = v_empresa and tipo = 'tipo_documento' and nombre = 'Tarjeta de circulación');
      v_tipo_verif uuid := (select id from catalogos where empresa_id = v_empresa and tipo = 'tipo_documento' and nombre = 'Verificación vehicular');
      v_tipo_lic uuid := (select id from catalogos where empresa_id = v_empresa and tipo = 'tipo_documento' and nombre = 'Licencia de conducir');
      v_anterior uuid;
    begin
      insert into documentos (empresa_id, vehiculo_id, tipo_id, descripcion, numero, proveedor, costo,
        vigente_desde, vence_el, dias_aviso, cobertura, deducible, telefono_siniestros)
      select v_empresa, v.id, v_tipo_poliza, 'Seguro anual', d.numero, d.aseguradora, d.costo,
             d.vence - 365, d.vence, 30, d.cobertura, d.deducible, d.telefono
      from (values
        ('Auto-01',      'DEMO-POL-001', 'Aseguradora Ejemplo',  9800.00, current_date + 200, 'amplia',   '5% daños materiales, 10% robo total', '800 000 0001'),
        ('Camioneta-01', 'DEMO-POL-002', 'Aseguradora Ejemplo', 14500.00, current_date + 18,  'amplia',   '5% daños materiales, 10% robo total', '800 000 0001'),
        ('Auto-03',      'DEMO-POL-003', 'Seguros Muestra',      7200.00, current_date - 5,   'limitada', '10% robo total',                     '800 000 0002'),
        ('Camioneta-02', 'DEMO-POL-004', 'Seguros Muestra',      4100.00, current_date + 300, 'rc',       null,                                 '800 000 0002')
      ) as d(unidad, numero, aseguradora, costo, vence, cobertura, deducible, telefono)
      join vehiculos v on v.empresa_id = v_empresa and v.nombre = d.unidad;

      -- Auto-02: póliza del año pasado y su renovación (queda el historial con el costo de cada año).
      insert into documentos (empresa_id, vehiculo_id, tipo_id, descripcion, numero, proveedor, costo,
        vigente_desde, vence_el, cobertura, deducible, telefono_siniestros)
      select v_empresa, v.id, v_tipo_poliza, 'Seguro anual', 'DEMO-POL-005', 'Aseguradora Ejemplo', 8900.00,
             current_date - 400, current_date - 35, 'amplia', '5% daños materiales, 10% robo total', '800 000 0001'
      from vehiculos v where v.empresa_id = v_empresa and v.nombre = 'Auto-02'
      returning id into v_anterior;
      insert into documentos (empresa_id, vehiculo_id, tipo_id, descripcion, numero, proveedor, costo,
        vigente_desde, vence_el, cobertura, deducible, telefono_siniestros, renueva_a)
      select v_empresa, vehiculo_id, tipo_id, descripcion, 'DEMO-POL-006', proveedor, 9450.00,
             current_date - 35, current_date + 330, cobertura, deducible, telefono_siniestros, id
      from documentos where id = v_anterior;

      insert into documentos (empresa_id, vehiculo_id, tipo_id, descripcion, numero, proveedor, vigente_desde, vence_el, dias_aviso)
      select v_empresa, v.id, d.tipo, d.descripcion, d.numero, d.proveedor, d.desde, d.vence, d.aviso
      from (values
        ('Auto-01',      v_tipo_tarjeta, 'Tarjeta de circulación', 'DEMO-TC-001',  'Secretaría de Movilidad', current_date - 300, current_date + 800, 60),
        ('Auto-01',      v_tipo_verif,   'Verificación 2.º semestre', 'DEMO-VER-001', 'Verificentro Ejemplo', current_date - 170, current_date + 10, 15),
        ('Camioneta-01', v_tipo_verif,   'Verificación 2.º semestre', 'DEMO-VER-002', 'Verificentro Ejemplo', current_date - 100, current_date + 80, 15)
      ) as d(unidad, tipo, descripcion, numero, proveedor, desde, vence, aviso)
      join vehiculos v on v.empresa_id = v_empresa and v.nombre = d.unidad;

      insert into documentos (empresa_id, chofer_id, tipo_id, descripcion, numero, proveedor, vence_el)
      select v_empresa, c.id, v_tipo_lic, 'Copia de la licencia', 'DEMO-LIC-001', 'Gobierno del Estado', c.licencia_vence
      from choferes c where c.empresa_id = v_empresa and c.nombre = 'Juan Pérez Ramírez';
    end;
  end if;

  -- 8. Inspecciones (solo si la empresa aún no tiene) -------------------------------
  -- Sin fotos (se toman desde la app): aparecen como "Faltan fotos". Una con pendiente.
  if not exists (select 1 from inspecciones where empresa_id = v_empresa) then
    insert into inspecciones (empresa_id, vehiculo_id, kilometraje, gasolina, revision, danos)
    select v_empresa, v.id, v.kilometraje_actual, d.gasolina, d.revision::jsonb, d.danos
    from (values
      ('Auto-01',      'tres_cuartos', '{"luces":"bien","llantas":"mal","niveles":"bien","limpieza":"bien","refaccion":"bien","herramienta":"bien"}', 'Llanta trasera derecha baja de presión (dato de ejemplo).'),
      ('Camioneta-01', 'lleno',        '{"luces":"bien","llantas":"bien","niveles":"bien","limpieza":"bien","refaccion":"bien","herramienta":"bien"}', null)
    ) as d(unidad, gasolina, revision, danos)
    join vehiculos v on v.empresa_id = v_empresa and v.nombre = d.unidad;
  end if;

  raise notice 'Datos de demostración listos.';
end $$;
