/** Consultas de choferes (solo servidor). */
import { COLUMNAS_CHOFER, type Chofer } from "./choferes";
import { crearClienteServidor } from "./supabase/server";
import type { UsuarioActual } from "./usuario-actual";
import type { Opcion } from "./vehiculos";

const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Un chofer con el nombre de su sucursal (la RLS decide si se puede ver). */
export async function cargarChofer(id: string): Promise<(Chofer & { sucursal: string | null }) | null> {
  if (!ES_UUID.test(id)) return null;
  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("choferes")
    .select(`${COLUMNAS_CHOFER}, sucursal:sucursales(nombre)`)
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const { sucursal, ...chofer } = data as unknown as Chofer & { sucursal: { nombre: string } | null };
  return { ...chofer, sucursal: sucursal?.nombre ?? null };
}

/** Sucursales que el usuario puede elegir. */
export async function sucursalesDelUsuario(usuario: UsuarioActual): Promise<Opcion[]> {
  const supabase = await crearClienteServidor();
  let consulta = supabase.from("sucursales").select("id, nombre").order("nombre");
  if (usuario.sucursalesPermitidas.length) consulta = consulta.in("id", usuario.sucursalesPermitidas);
  const { data } = await consulta;
  return (data ?? []) as Opcion[];
}
