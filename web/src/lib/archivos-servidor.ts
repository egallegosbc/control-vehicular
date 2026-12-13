/**
 * Subida y borrado de archivos (solo servidor). Lo usan Documentos e Inspecciones.
 * El navegador sube directo a Storage con una URL firmada (así no pasan los 10 MB
 * por el servidor). Orden:
 *   1. prepararSubidaArchivo: valida, registra la fila en `archivos` y firma la ruta.
 *   2. El navegador sube el archivo.
 *   3. Si la subida falla, cancelarSubidaArchivo borra la fila.
 * Los permisos los decide la base (RLS de `archivos` y de Storage).
 */
import { randomUUID } from "node:crypto";
import {
  EXTENSION, TAMANO_MAXIMO, esTipoArchivo, type ArchivoVista, type DatosSubida, type RespuestaSubida,
} from "./archivos";
import { crearClienteServidor } from "./supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** De qué registro es el archivo. */
export type DuenoArchivo =
  | { carpeta: "documentos"; id: string }
  | { carpeta: "inspecciones"; id: string; angulo: string };

const COLUMNA = { documentos: "documento_id", inspecciones: "inspeccion_id" } as const;

export async function prepararSubidaArchivo(
  empresaId: string, dueno: DuenoArchivo, datos: DatosSubida,
): Promise<RespuestaSubida> {
  if (!UUID.test(dueno.id)) return { ok: false, error: "Registro no encontrado." };
  if (!esTipoArchivo(datos.tipo)) return { ok: false, error: `"${datos.nombre}": solo se aceptan fotos (JPG, PNG, WEBP, HEIC) o PDF.` };
  if (dueno.carpeta === "inspecciones" && datos.tipo === "application/pdf") {
    return { ok: false, error: "En una inspección solo se aceptan fotos." };
  }
  if (!Number.isInteger(datos.tamano) || datos.tamano <= 0) return { ok: false, error: `"${datos.nombre}" está vacío.` };
  if (datos.tamano > TAMANO_MAXIMO) return { ok: false, error: `"${datos.nombre}" pesa más de 10 MB.` };

  const nombre = (datos.nombre || "archivo").replace(/[\\/\u0000-\u001f]/g, "").trim().slice(0, 150) || "archivo";
  const ruta = `${empresaId}/${dueno.carpeta}/${dueno.id}/${randomUUID()}.${EXTENSION[datos.tipo]}`;

  const supabase = await crearClienteServidor();
  const { data: fila, error } = await supabase
    .from("archivos")
    .insert({
      empresa_id: empresaId, [COLUMNA[dueno.carpeta]]: dueno.id, ruta, nombre, tipo_mime: datos.tipo, tamano: datos.tamano,
      ...(dueno.carpeta === "inspecciones" ? { angulo: dueno.angulo } : {}),
    })
    .select("id")
    .single();
  if (error || !fila) {
    if (error?.code === "23505") return { ok: false, error: "Ya hay una foto de ese ángulo. Quítala para tomar otra." };
    if (error?.code === "42501") return { ok: false, error: "No tienes permiso para adjuntar archivos aquí." };
    return { ok: false, error: "No se pudo preparar la subida." };
  }

  const { data: firma, error: errorFirma } = await supabase.storage.from("archivos").createSignedUploadUrl(ruta);
  if (errorFirma || !firma) {
    await supabase.from("archivos").delete().eq("id", fila.id);
    return { ok: false, error: "No se pudo preparar la subida. Intenta de nuevo." };
  }
  return { ok: true, archivoId: fila.id as string, ruta, token: firma.token };
}

/** Borra la fila si la subida al almacenamiento falló. */
export async function cancelarSubidaArchivo(archivoId: string): Promise<void> {
  if (!UUID.test(archivoId)) return;
  const supabase = await crearClienteServidor();
  await supabase.from("archivos").delete().eq("id", archivoId);
}

/** Quita un archivo de su registro. Devuelve false si no se encontró o no hubo permiso. */
export async function quitarArchivoDe(dueno: { carpeta: DuenoArchivo["carpeta"]; id: string }, archivoId: string): Promise<boolean> {
  if (!UUID.test(dueno.id) || !UUID.test(archivoId)) return false;
  const supabase = await crearClienteServidor();
  const { data: archivo } = await supabase
    .from("archivos").select("ruta").eq("id", archivoId).eq(COLUMNA[dueno.carpeta], dueno.id).maybeSingle();
  if (!archivo) return false;
  // Primero Storage (solo se puede borrar mientras el registro existe), luego el registro.
  await supabase.storage.from("archivos").remove([archivo.ruta as string]);
  const { data } = await supabase.from("archivos").delete().eq("id", archivoId).select("id").maybeSingle();
  return !!data;
}

/** Quita de Storage todos los archivos de un registro (antes de borrarlo). */
export async function quitarArchivosDe(dueno: { carpeta: DuenoArchivo["carpeta"]; id: string }): Promise<void> {
  const supabase = await crearClienteServidor();
  const { data } = await supabase.from("archivos").select("ruta").eq(COLUMNA[dueno.carpeta], dueno.id);
  const rutas = (data ?? []).map((a) => a.ruta as string);
  if (rutas.length) await supabase.storage.from("archivos").remove(rutas);
}

/** Archivos de un registro con una URL temporal (1 hora) para verlos. */
export async function archivosDe(
  dueno: { carpeta: DuenoArchivo["carpeta"]; id: string },
): Promise<(ArchivoVista & { angulo: string | null })[]> {
  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("archivos")
    .select("id, ruta, nombre, tipo_mime, tamano, creado_en, angulo")
    .eq(COLUMNA[dueno.carpeta], dueno.id)
    .order("creado_en");
  const filas = (data ?? []) as {
    id: string; ruta: string; nombre: string; tipo_mime: string; tamano: number; creado_en: string; angulo: string | null;
  }[];
  if (!filas.length) return [];
  const { data: firmadas } = await supabase.storage.from("archivos").createSignedUrls(filas.map((f) => f.ruta), 3600);
  const urls = new Map((firmadas ?? []).map((f) => [f.path, f.error ? null : f.signedUrl]));
  return filas.map(({ ruta, ...f }) => ({ ...f, url: urls.get(ruta) ?? null }));
}
