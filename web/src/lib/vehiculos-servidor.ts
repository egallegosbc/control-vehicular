/** Consultas de vehículos (solo servidor). */
import { crearClienteServidor } from "./supabase/server";
import { soloPropios } from "./permisos";
import type { UsuarioActual } from "./usuario-actual";
import type { OpcionesVehiculo, Opcion, Vehiculo } from "./vehiculos";

export async function cargarOpcionesVehiculo(usuario: UsuarioActual): Promise<OpcionesVehiculo> {
  const supabase = await crearClienteServidor();

  let sucursales = supabase.from("sucursales").select("id, nombre").order("nombre");
  if (usuario.sucursalesPermitidas.length) sucursales = sucursales.in("id", usuario.sucursalesPermitidas);

  const [tipos, suc, choferes] = await Promise.all([
    supabase
      .from("catalogos")
      .select("id, nombre")
      .eq("tipo", "tipo_unidad")
      .eq("activo", true)
      .order("orden")
      .order("nombre"),
    sucursales,
    // Algunos roles (p. ej. taller) no ven choferes: la RLS devuelve lista vacía.
    supabase.from("choferes").select("id, nombre").eq("activo", true).order("nombre"),
  ]);

  return {
    tipos: (tipos.data ?? []) as Opcion[],
    sucursales: (suc.data ?? []) as Opcion[],
    choferes: (choferes.data ?? []) as Opcion[],
  };
}

/**
 * Para roles "solo lo propio" (chofer): ids de sus registros de chofer.
 * Devuelve null si el rol ve todo.
 */
export async function choferesDelUsuario(usuario: UsuarioActual): Promise<string[] | null> {
  if (!soloPropios(usuario.rol, "vehiculos")) return null;
  const supabase = await crearClienteServidor();
  const { data } = await supabase.from("choferes").select("id").eq("usuario_id", usuario.id);
  return (data ?? []).map((c) => c.id as string);
}

/**
 * ¿El usuario puede ver esta unidad según su sucursal y, si es chofer, su asignación?
 * La base ya lo hace cumplir (migración 20261207000300_alcance_vehiculos); esto es
 * un respaldo para que la interfaz no muestre nada fuera de alcance.
 */
export function vehiculoEnAlcance(
  vehiculo: Pick<Vehiculo, "sucursal_id" | "chofer_id">,
  usuario: UsuarioActual,
  choferesPropios: string[] | null,
): boolean {
  const permitidas = usuario.sucursalesPermitidas;
  if (permitidas.length && (!vehiculo.sucursal_id || !permitidas.includes(vehiculo.sucursal_id))) {
    return false;
  }
  if (choferesPropios && (!vehiculo.chofer_id || !choferesPropios.includes(vehiculo.chofer_id))) {
    return false;
  }
  return true;
}

const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Una unidad por id, solo si la RLS la deja ver y está en el alcance del usuario. */
export async function cargarVehiculo(id: string, usuario: UsuarioActual): Promise<Vehiculo | null> {
  if (!ES_UUID.test(id)) return null;
  const supabase = await crearClienteServidor();
  const [{ data }, choferesPropios] = await Promise.all([
    supabase
      .from("vehiculos")
      .select(
        "id, empresa_id, sucursal_id, nombre, tipo_id, marca, modelo, anio, placa, vin, color, " +
          "kilometraje_actual, tarifa_diaria, estado, chofer_id, notas, creado_en",
      )
      .eq("id", id)
      .maybeSingle(),
    choferesDelUsuario(usuario),
  ]);
  const vehiculo = data as unknown as Vehiculo | null;
  if (!vehiculo || !vehiculoEnAlcance(vehiculo, usuario, choferesPropios)) return null;
  return vehiculo;
}
