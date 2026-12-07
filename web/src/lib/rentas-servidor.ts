/** Consultas de rentas (solo servidor). */
import { crearClienteServidor } from "./supabase/server";
import type { UsuarioActual } from "./usuario-actual";
import type { ClienteOpcion, OpcionesRenta, Renta, UnidadRentable } from "./rentas";
import type { Opcion } from "./vehiculos";

const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const COLUMNAS_RENTA =
  "id, empresa_id, folio, vehiculo_id, cliente_id, destino_id, estado, fecha_inicio, fecha_fin, " +
  "km_salida, km_regreso, tarifa_diaria, dias, subtotal, aplica_iva, tasa_iva, deposito, cargos_extra, " +
  "notas, creado_en, importe, iva, total, pagado";

/** Unidades que se pueden rentar (sin bajas, en las sucursales del usuario), clientes y catálogos. */
export async function cargarOpcionesRenta(usuario: UsuarioActual): Promise<OpcionesRenta> {
  const supabase = await crearClienteServidor();

  let unidades = supabase
    .from("vehiculos")
    .select("id, nombre, estado, tarifa_diaria, kilometraje_actual, sucursal:sucursales(nombre)")
    .neq("estado", "baja")
    .order("nombre");
  if (usuario.sucursalesPermitidas.length) unidades = unidades.in("sucursal_id", usuario.sucursalesPermitidas);

  const catalogo = (tipo: string) =>
    supabase.from("catalogos").select("id, nombre").eq("tipo", tipo).eq("activo", true).order("orden").order("nombre");

  const [u, c, d, f] = await Promise.all([
    unidades,
    supabase.from("clientes_resumen").select("id, nombre, telefono, bloqueado, limite_credito, por_cobrar")
      .order("nombre").limit(1000),
    catalogo("destino"),
    catalogo("forma_pago"),
  ]);

  type FilaUnidad = Omit<UnidadRentable, "sucursal"> & { sucursal: { nombre: string } | null };
  return {
    unidades: ((u.data ?? []) as unknown as FilaUnidad[]).map((x) => ({
      ...x,
      tarifa_diaria: x.tarifa_diaria === null ? null : Number(x.tarifa_diaria),
      kilometraje_actual: Number(x.kilometraje_actual),
      sucursal: x.sucursal?.nombre ?? null,
    })),
    clientes: ((c.data ?? []) as unknown as ClienteOpcion[]).map((x) => ({
      ...x, limite_credito: Number(x.limite_credito), por_cobrar: Number(x.por_cobrar),
    })),
    destinos: (d.data ?? []) as Opcion[],
    formasPago: (f.data ?? []) as Opcion[],
  };
}

/** Los montos llegan como texto desde la base (numeric); aquí se vuelven números. */
function normalizar(fila: Record<string, unknown>): Renta {
  const num = (k: string) => (fila[k] === null || fila[k] === undefined ? null : Number(fila[k]));
  return {
    ...(fila as unknown as Renta),
    folio: Number(fila.folio),
    km_salida: num("km_salida"),
    km_regreso: num("km_regreso"),
    tarifa_diaria: Number(fila.tarifa_diaria),
    dias: Number(fila.dias),
    subtotal: Number(fila.subtotal),
    tasa_iva: Number(fila.tasa_iva),
    deposito: Number(fila.deposito),
    cargos_extra: Number(fila.cargos_extra),
    importe: Number(fila.importe),
    iva: Number(fila.iva),
    total: Number(fila.total),
    pagado: Number(fila.pagado),
  };
}

export type DetalleRenta = Renta & {
  vehiculo: { id: string; nombre: string; placa: string | null; kilometraje_actual: number } | null;
  cliente: { nombre: string; telefono: string | null; bloqueado: boolean } | null;
  destino: string | null;
  pagos: { id: string; monto: number; fecha: string; referencia: string | null; forma: string | null }[];
};

/** Una renta con su unidad, cliente, destino y pagos (la RLS decide si se puede ver). */
export async function cargarRenta(id: string): Promise<DetalleRenta | null> {
  if (!ES_UUID.test(id)) return null;
  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("rentas_resumen")
    .select(
      `${COLUMNAS_RENTA}, vehiculo:vehiculos(id, nombre, placa, kilometraje_actual), ` +
        "cliente:clientes(nombre, telefono, bloqueado), destino:catalogos(nombre)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;

  const { data: pagos } = await supabase
    .from("pagos_renta")
    .select("id, monto, fecha, referencia, forma:catalogos(nombre)")
    .eq("renta_id", id)
    .order("fecha")
    .order("creado_en");

  const fila = data as unknown as Record<string, unknown> & {
    vehiculo: DetalleRenta["vehiculo"];
    cliente: DetalleRenta["cliente"];
    destino: { nombre: string } | null;
  };
  type FilaPago = { id: string; monto: string; fecha: string; referencia: string | null; forma: { nombre: string } | null };

  return {
    ...normalizar(fila),
    vehiculo: fila.vehiculo
      ? { ...fila.vehiculo, kilometraje_actual: Number(fila.vehiculo.kilometraje_actual) }
      : null,
    cliente: fila.cliente,
    destino: fila.destino?.nombre ?? null,
    pagos: ((pagos ?? []) as unknown as FilaPago[]).map((p) => ({
      id: p.id,
      monto: Number(p.monto),
      fecha: p.fecha,
      referencia: p.referencia,
      forma: p.forma?.nombre ?? null,
    })),
  };
}

export { normalizar as normalizarRenta };
