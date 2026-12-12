/** Consultas de documentos y sus archivos (solo servidor). */
import type { ArchivoVista } from "./archivos";
import { COLUMNAS_RESUMEN, type DocumentoResumen } from "./documentos";
import { crearClienteServidor } from "./supabase/server";
import type { Opcion } from "./vehiculos";

const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function normalizarDocumento(fila: DocumentoResumen): DocumentoResumen {
  return {
    ...fila,
    costo: fila.costo === null ? null : Number(fila.costo),
    archivos: Number(fila.archivos),
  };
}

/** Un documento con su estado y nombres (la RLS decide si se puede ver). */
export async function cargarDocumento(id: string): Promise<DocumentoResumen | null> {
  if (!ES_UUID.test(id)) return null;
  const supabase = await crearClienteServidor();
  const { data } = await supabase.from("documentos_resumen").select(COLUMNAS_RESUMEN).eq("id", id).maybeSingle();
  return data ? normalizarDocumento(data as unknown as DocumentoResumen) : null;
}

/** Documentos de un vehículo o chofer (los vigentes primero, luego el historial). */
export async function documentosDe(campo: "vehiculo_id" | "chofer_id", id: string): Promise<DocumentoResumen[]> {
  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("documentos_resumen")
    .select(COLUMNAS_RESUMEN)
    .eq(campo, id)
    .order("reemplazado")
    .order("vence_el", { ascending: true, nullsFirst: false })
    .limit(200);
  return ((data ?? []) as unknown as DocumentoResumen[]).map(normalizarDocumento);
}

/** Archivos de un documento con una URL temporal (1 hora) para verlos. */
export async function archivosDeDocumento(documentoId: string): Promise<ArchivoVista[]> {
  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("archivos")
    .select("id, ruta, nombre, tipo_mime, tamano, creado_en")
    .eq("documento_id", documentoId)
    .order("creado_en");
  const filas = (data ?? []) as { id: string; ruta: string; nombre: string; tipo_mime: string; tamano: number; creado_en: string }[];
  if (!filas.length) return [];
  const { data: firmadas } = await supabase.storage.from("archivos").createSignedUrls(filas.map((f) => f.ruta), 3600);
  const urls = new Map((firmadas ?? []).map((f) => [f.path, f.error ? null : f.signedUrl]));
  return filas.map(({ ruta, ...f }) => ({ ...f, url: urls.get(ruta) ?? null }));
}

export type OpcionesDocumento = { tipos: Opcion[]; vehiculos: Opcion[]; choferes: Opcion[] };

/** Tipos (catálogo de la empresa), unidades y choferes que el usuario puede elegir. */
export async function cargarOpcionesDocumento(): Promise<OpcionesDocumento> {
  const supabase = await crearClienteServidor();
  const [tipos, vehiculos, choferes] = await Promise.all([
    supabase.from("catalogos").select("id, nombre").eq("tipo", "tipo_documento").eq("activo", true).order("orden").order("nombre"),
    supabase.from("vehiculos").select("id, nombre").neq("estado", "baja").order("nombre"),
    supabase.from("choferes").select("id, nombre").eq("activo", true).order("nombre"),
  ]);
  return {
    tipos: (tipos.data ?? []) as Opcion[],
    vehiculos: (vehiculos.data ?? []) as Opcion[],
    choferes: (choferes.data ?? []) as Opcion[],
  };
}
