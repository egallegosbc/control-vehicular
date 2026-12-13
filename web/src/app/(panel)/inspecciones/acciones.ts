"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { DatosSubida, RespuestaSubida } from "@/lib/archivos";
import {
  cancelarSubidaArchivo, prepararSubidaArchivo, quitarArchivoDe, quitarArchivosDe,
} from "@/lib/archivos-servidor";
import { NIVELES_GASOLINA, PUNTOS_REVISION, esAngulo, type Revision } from "@/lib/inspecciones";
import { puede } from "@/lib/permisos";
import { crearClienteServidor } from "@/lib/supabase/server";
import { obtenerUsuarioActual, puedeVerModulo } from "@/lib/usuario-actual";

export type EstadoFormulario = {
  error: string | null;
  campos: Record<string, string>;
  /** Lo que el usuario escribió, para no perderlo si hay errores. */
  valores: Record<string, string>;
  /** Cambia en cada respuesta para que el formulario se vuelva a pintar con `valores`. */
  intento: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CAMPOS = [
  "vehiculo_id", "renta_id", "momento", "kilometraje", "gasolina", "danos",
  ...PUNTOS_REVISION.map((p) => `rev_${p.clave}`),
];

function leerValores(formData: FormData): Record<string, string> {
  return Object.fromEntries(CAMPOS.map((c) => [c, String(formData.get(c) ?? "")]));
}

/** Kilometraje, gasolina, lista Bien/Mal y daños (lo que se puede editar después). */
function validarRevision(valores: Record<string, string>) {
  const campos: Record<string, string> = {};

  const kmTexto = valores.kilometraje.trim().replace(/,/g, "");
  const km = kmTexto ? Number(kmTexto) : Number.NaN;
  if (!kmTexto) campos.kilometraje = "Escribe el kilometraje del tablero.";
  else if (!Number.isFinite(km) || km < 0 || km >= 10_000_000) campos.kilometraje = "Kilometraje no válido.";

  const gasolina = valores.gasolina.trim();
  if (gasolina && !NIVELES_GASOLINA.some((n) => n.clave === gasolina)) campos.gasolina = "Elige un nivel de la lista.";

  const revision: Revision = {};
  for (const p of PUNTOS_REVISION) {
    const v = valores[`rev_${p.clave}`];
    if (v === "bien" || v === "mal") revision[p.clave] = v;
  }
  const hayMal = Object.values(revision).includes("mal");
  const danos = valores.danos.trim().slice(0, 2000);
  if (hayMal && !danos) campos.danos = "Describe qué está mal (lo marcaste en la revisión).";

  return {
    campos,
    datos: {
      kilometraje: Number.isFinite(km) ? Math.round(km * 10) / 10 : 0,
      gasolina: gasolina || null,
      revision,
      danos: danos || null,
    },
  };
}

/** Errores de km de la base (regreso menor que salida) se muestran en el campo. */
function camposDeError(error: { code?: string; message?: string } | null): Record<string, string> {
  return error?.code === "P0001" && error.message?.startsWith("El km de") ? { kilometraje: error.message } : {};
}

function mensajeError(error: { code?: string; message?: string } | null): string {
  if (error?.code === "42501") return "No tienes permiso para inspeccionar esta unidad.";
  if (error?.code === "23505") return "Esa renta ya tiene su inspección de este momento. Ábrela desde la renta.";
  if (error?.code === "P0001" && error.message) return error.message;
  return "No se pudo guardar. Intenta de nuevo.";
}

async function usuarioQuePuede(accion: "crear" | "editar" | "borrar") {
  const usuario = await obtenerUsuarioActual();
  return puedeVerModulo(usuario, "inspecciones") && puede(usuario.rol, "inspecciones", accion) ? usuario : null;
}

export async function crearInspeccion(previo: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const valores = leerValores(formData);
  const responder = (error: string | null, campos: Record<string, string> = {}): EstadoFormulario => ({
    error, campos, valores, intento: previo.intento + 1,
  });

  const usuario = await usuarioQuePuede("crear");
  if (!usuario) return responder("No tienes permiso para registrar inspecciones.");
  if (!usuario.empresa) return responder("Tu usuario no pertenece a una empresa; no puede registrar inspecciones.");

  const { campos, datos } = validarRevision(valores);
  const vehiculo = valores.vehiculo_id.trim();
  if (!UUID.test(vehiculo)) campos.vehiculo_id = "Elige la unidad.";
  const momento = ["salida", "regreso"].includes(valores.momento) ? valores.momento : "general";
  const renta = valores.renta_id.trim();
  if (momento !== "general" && !UUID.test(renta)) return responder("La renta no existe.");
  if (Object.keys(campos).length) return responder("Revisa los campos marcados.", campos);

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("inspecciones")
    .insert({
      ...datos, empresa_id: usuario.empresa.id, vehiculo_id: vehiculo, momento,
      renta_id: momento === "general" ? null : renta,
    })
    .select("id")
    .single();
  if (error || !data) {
    const campos = camposDeError(error);
    return Object.keys(campos).length ? responder("Revisa los campos marcados.", campos) : responder(mensajeError(error));
  }

  revalidatePath("/inspecciones");
  revalidatePath(`/vehiculos/${vehiculo}`);
  if (momento !== "general") revalidatePath(`/rentas/${renta}`);
  // Sigue el paso de las fotos.
  redirect(`/inspecciones/${data.id}?aviso=creada`);
}

export async function actualizarInspeccion(id: string, previo: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const valores = leerValores(formData);
  const responder = (error: string | null, campos: Record<string, string> = {}): EstadoFormulario => ({
    error, campos, valores, intento: previo.intento + 1,
  });

  const usuario = await usuarioQuePuede("editar");
  if (!usuario) return responder("No tienes permiso para editar inspecciones.");
  if (!UUID.test(id)) return responder("Inspección no encontrada.");

  const { campos, datos } = validarRevision(valores);
  if (Object.keys(campos).length) return responder("Revisa los campos marcados.", campos);

  // La unidad, la renta y el momento no cambian (lo protege también la base).
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.from("inspecciones").update(datos).eq("id", id).select("id").maybeSingle();
  if (error) {
    const campos = camposDeError(error);
    return Object.keys(campos).length ? responder("Revisa los campos marcados.", campos) : responder(mensajeError(error));
  }
  if (!data) return responder("Inspección no encontrada (o no tienes permiso).");

  revalidatePath("/inspecciones");
  revalidatePath(`/inspecciones/${id}`);
  redirect(`/inspecciones/${id}?aviso=guardada`);
}

/** Borra la inspección y sus fotos (solo gerente o administrador). */
export async function eliminarInspeccion(id: string): Promise<void> {
  if (!UUID.test(id)) redirect("/inspecciones");
  if (!(await usuarioQuePuede("borrar"))) redirect(`/inspecciones/${id}?aviso=sin-permiso`);

  const supabase = await crearClienteServidor();
  const { data: insp } = await supabase.from("inspecciones").select("vehiculo_id, renta_id").eq("id", id).maybeSingle();
  if (!insp) redirect(`/inspecciones/${id}?aviso=no-guardado`);

  await quitarArchivosDe({ carpeta: "inspecciones", id });
  const { data } = await supabase.from("inspecciones").delete().eq("id", id).select("id").maybeSingle();
  if (!data) redirect(`/inspecciones/${id}?aviso=no-guardado`);

  revalidatePath("/inspecciones");
  if (insp.renta_id) redirect(`/rentas/${insp.renta_id}?aviso=inspeccion-eliminada`);
  redirect(`/vehiculos/${insp.vehiculo_id}?seccion=inspecciones&aviso=inspeccion-eliminada`);
}

// -----------------------------------------------------------------------------
// Fotos (la lógica común vive en lib/archivos-servidor.ts)
// -----------------------------------------------------------------------------

export async function prepararFoto(inspeccionId: string, angulo: string, datos: DatosSubida): Promise<RespuestaSubida> {
  const usuario = await usuarioQuePuede("editar");
  if (!usuario?.empresa) return { ok: false, error: "No tienes permiso para agregar fotos." };
  if (!esAngulo(angulo)) return { ok: false, error: "Ángulo de foto no válido." };
  return prepararSubidaArchivo(usuario.empresa.id, { carpeta: "inspecciones", id: inspeccionId, angulo }, datos);
}

export async function cancelarFoto(archivoId: string): Promise<void> {
  await cancelarSubidaArchivo(archivoId);
}

export async function terminarFoto(inspeccionId: string): Promise<void> {
  revalidatePath("/inspecciones");
  if (UUID.test(inspeccionId)) revalidatePath(`/inspecciones/${inspeccionId}`);
}

export async function quitarFoto(inspeccionId: string, archivoId: string): Promise<void> {
  const volver = `/inspecciones/${inspeccionId}?aviso=`;
  if (!UUID.test(inspeccionId) || !UUID.test(archivoId)) redirect("/inspecciones");
  if (!(await usuarioQuePuede("editar"))) redirect(`${volver}sin-permiso`);

  const quitada = await quitarArchivoDe({ carpeta: "inspecciones", id: inspeccionId }, archivoId);

  revalidatePath("/inspecciones");
  revalidatePath(`/inspecciones/${inspeccionId}`);
  redirect(`${volver}${quitada ? "foto-quitada" : "no-guardado"}`);
}
