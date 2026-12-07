/** Consultas de clientes (solo servidor). */
import { crearClienteServidor } from "./supabase/server";
import { COLUMNAS_CLIENTE, type ClienteResumen } from "./clientes";

const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Un cliente con su resumen (la RLS decide si se puede ver). */
export async function cargarCliente(id: string): Promise<ClienteResumen | null> {
  if (!ES_UUID.test(id)) return null;
  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("clientes_resumen")
    .select(`${COLUMNAS_CLIENTE}, rentas, por_cobrar, ultima_renta`)
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const fila = data as unknown as ClienteResumen;
  return {
    ...fila,
    limite_credito: Number(fila.limite_credito),
    rentas: Number(fila.rentas),
    por_cobrar: Number(fila.por_cobrar),
  };
}
