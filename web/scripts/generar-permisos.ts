/**
 * Genera la migración de permisos y catálogos a partir de la matriz de permisos de src/lib/permisos.ts,
 * para que la base de datos y la interfaz usen siempre la misma matriz.
 *
 * Uso:  npm run permisos:generar
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { filasPermisos } from "../src/lib/permisos.ts";

const valores = filasPermisos()
  .map((f) => `  ('${f.rol}', '${f.modulo}', '${f.accion}', ${f.soloPropios})`)
  .join(",\n");

const sql = `-- =============================================================================
-- Permisos y catálogos base · GENERADO por web/scripts/generar-permisos.ts · no editar a mano
-- Creado por EE Solutions
-- =============================================================================

-- Matriz de permisos por rol (el súper administrador tiene acceso total por código).
delete from permisos_rol;
insert into permisos_rol (rol, modulo, accion, solo_propios) values
${valores};

-- Catálogos base que se copian a cada empresa nueva. Cada empresa puede editarlos.
create or replace function sembrar_catalogos_empresa(p_empresa uuid) returns void
language sql security definer set search_path = public as $$
  insert into catalogos (empresa_id, tipo, nombre, orden) values
    (p_empresa, 'tipo_unidad', 'Automóvil', 1),
    (p_empresa, 'tipo_unidad', 'Camioneta', 2),
    (p_empresa, 'tipo_unidad', 'Camión', 3),
    (p_empresa, 'tipo_unidad', 'Remolque', 4),
    (p_empresa, 'tipo_unidad', 'Motocicleta', 5),
    (p_empresa, 'forma_pago', 'Efectivo', 1),
    (p_empresa, 'forma_pago', 'Transferencia', 2),
    (p_empresa, 'forma_pago', 'Tarjeta de crédito', 3),
    (p_empresa, 'forma_pago', 'Tarjeta de débito', 4),
    (p_empresa, 'forma_pago', 'Crédito al cliente', 5),
    (p_empresa, 'combustible', 'Gasolina regular', 1),
    (p_empresa, 'combustible', 'Gasolina premium', 2),
    (p_empresa, 'combustible', 'Diésel', 3),
    (p_empresa, 'tipo_documento', 'Póliza de seguro', 1),
    (p_empresa, 'tipo_documento', 'Tarjeta de circulación', 2),
    (p_empresa, 'tipo_documento', 'Tenencia / refrendo', 3),
    (p_empresa, 'tipo_documento', 'Verificación vehicular', 4),
    (p_empresa, 'tipo_documento', 'Licencia de conducir', 5),
    (p_empresa, 'tipo_documento', 'Permiso federal', 6),
    (p_empresa, 'concepto_gasto', 'Casetas', 1),
    (p_empresa, 'concepto_gasto', 'Estacionamiento', 2),
    (p_empresa, 'concepto_gasto', 'Lavado', 3),
    (p_empresa, 'concepto_gasto', 'Multa', 4),
    (p_empresa, 'concepto_gasto', 'Refacciones', 5),
    (p_empresa, 'concepto_gasto', 'Llantas', 6)
  on conflict do nothing;
$$;

-- Cada empresa nueva recibe sus catálogos base.
create or replace function al_crear_empresa() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform sembrar_catalogos_empresa(new.id);
  return new;
end;
$$;

drop trigger if exists empresas_catalogos on empresas;
create trigger empresas_catalogos after insert on empresas
  for each row execute function al_crear_empresa();
`;

const destino = fileURLToPath(new URL("../../supabase/migrations/20261207000100_permisos_y_catalogos.sql", import.meta.url));
writeFileSync(destino, sql);
console.log(`Migración generada con ${filasPermisos().length} permisos → ${destino}`);
