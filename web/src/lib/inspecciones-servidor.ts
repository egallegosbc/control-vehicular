/** Consultas de inspecciones (solo servidor). */
import { archivosDe } from "./archivos-servidor";
import type { ArchivoVista } from "./archivos";
import { COLUMNAS_INSPECCION, type InspeccionResumen } from "./inspecciones";
import { crearClienteServidor } from "./supabase/server";

const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function normalizarInspeccion(fila: InspeccionResumen): InspeccionResumen {
  return {
    ...fila,
    kilometraje: Number(fila.kilometraje),
    fotos: Number(fila.fotos),
    obligatorias: Number(fila.obligatorias),
    revision: fila.revision ?? {},
  };
}

export async function cargarInspeccion(id: string): Promise<InspeccionResumen | null> {
  if (!ES_UUID.test(id)) return null;
  const supabase = await crearClienteServidor();
  const { data } = await supabase.from("inspecciones_resumen").select(COLUMNAS_INSPECCION).eq("id", id).maybeSingle();
  return data ? normalizarInspeccion(data as unknown as InspeccionResumen) : null;
}

/** Inspecciones de una unidad o de una renta, de la más reciente a la más vieja. */
export async function inspeccionesDe(campo: "vehiculo_id" | "renta_id", id: string, limite = 50): Promise<InspeccionResumen[]> {
  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("inspecciones_resumen")
    .select(COLUMNAS_INSPECCION)
    .eq(campo, id)
    .order("fecha", { ascending: false })
    .limit(limite);
  return ((data ?? []) as unknown as InspeccionResumen[]).map(normalizarInspeccion);
}

export type FotoInspeccion = ArchivoVista & { angulo: string | null };

export async function fotosDeInspeccion(id: string): Promise<FotoInspeccion[]> {
  return archivosDe({ carpeta: "inspecciones", id });
}
