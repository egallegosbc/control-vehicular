"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  EXTENSION, TAMANO_MAXIMO, esTipoArchivo, type DatosSubida, type RespuestaSubida,
} from "@/lib/archivos";
import { COBERTURAS } from "@/lib/documentos";
import { esFecha } from "@/lib/fechas";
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
  "de", "vehiculo_id", "chofer_id", "tipo_id", "descripcion", "numero", "proveedor", "costo",
  "vigente_desde", "vence_el", "dias_aviso", "cobertura", "deducible", "telefono_siniestros", "notas", "renueva_a",
] as const;

type Datos = {
  vehiculo_id: string | null;
  chofer_id: string | null;
  tipo_id: string;
  descripcion: string | null;
  numero: string | null;
  proveedor: string | null;
  costo: number | null;
  vigente_desde: string | null;
  vence_el: string | null;
  dias_aviso: number;
  cobertura: string | null;
  deducible: string | null;
  telefono_siniestros: string | null;
  notas: string | null;
};

function texto(v: string, max: number): string | null {
  const t = v.trim();
  return t ? t.slice(0, max) : null;
}

function leerValores(formData: FormData): Record<string, string> {
  return Object.fromEntries(CAMPOS.map((c) => [c, String(formData.get(c) ?? "")]));
}

function validar(valores: Record<string, string>) {
  const campos: Record<string, string> = {};

  // Un documento es de una unidad O de un chofer.
  const de = valores.de === "chofer" ? "chofer" : "vehiculo";
  const vehiculo = de === "vehiculo" ? valores.vehiculo_id.trim() : "";
  const chofer = de === "chofer" ? valores.chofer_id.trim() : "";
  if (de === "vehiculo" && !UUID.test(vehiculo)) campos.vehiculo_id = "Elige la unidad.";
  if (de === "chofer" && !UUID.test(chofer)) campos.chofer_id = "Elige el chofer.";

  const tipo = valores.tipo_id.trim();
  if (!UUID.test(tipo)) campos.tipo_id = "Elige el tipo de documento.";

  const costoTexto = valores.costo.trim().replace(/,/g, "");
  const costo = costoTexto ? Number(costoTexto) : null;
  if (costo !== null && (!Number.isFinite(costo) || costo < 0 || costo > 99_999_999)) campos.costo = "Monto inválido.";

  const desde = valores.vigente_desde.trim();
  const vence = valores.vence_el.trim();
  const fechaValida = (f: string) => esFecha(f) && f >= "1990-01-01" && f <= "2100-12-31";
  if (desde && !fechaValida(desde)) campos.vigente_desde = "Fecha no válida.";
  if (vence && !fechaValida(vence)) campos.vence_el = "Fecha no válida.";
  if (desde && vence && !campos.vigente_desde && !campos.vence_el && vence < desde) {
    campos.vence_el = "El vencimiento no puede ser antes del inicio de vigencia.";
  }

  const avisoTexto = valores.dias_aviso.trim();
  const aviso = avisoTexto ? Number(avisoTexto) : 30;
  if (!Number.isInteger(aviso) || aviso < 0 || aviso > 365) campos.dias_aviso = "Entre 0 y 365 días.";

  const cobertura = valores.cobertura.trim();
  if (cobertura && !COBERTURAS.some((c) => c.clave === cobertura)) campos.cobertura = "Elige una cobertura de la lista.";

  const datos: Datos = {
    vehiculo_id: vehiculo || null,
    chofer_id: chofer || null,
    tipo_id: tipo,
    descripcion: texto(valores.descripcion, 200),
    numero: texto(valores.numero, 60),
    proveedor: texto(valores.proveedor, 120),
    costo: costo !== null && Number.isFinite(costo) ? Math.round(costo * 100) / 100 : null,
    vigente_desde: desde || null,
    vence_el: vence || null,
    dias_aviso: Number.isInteger(aviso) ? aviso : 30,
    cobertura: cobertura || null,
    deducible: texto(valores.deducible, 200),
    telefono_siniestros: texto(valores.telefono_siniestros, 30),
    notas: texto(valores.notas, 2000),
  };
  return { campos, datos };
}

function mensajeError(error: { code?: string; message?: string } | null): string {
  if (error?.code === "42501") return "No tienes permiso para hacer este cambio (o la unidad/chofer no es de tus sucursales).";
  if (error?.code === "23505") return "Ese documento ya se renovó; renueva el más reciente.";
  if (error?.code === "P0001" && error.message) return error.message;
  return "No se pudo guardar. Intenta de nuevo.";
}

async function usuarioQuePuede(accion: "crear" | "editar" | "borrar") {
  const usuario = await obtenerUsuarioActual();
  return puedeVerModulo(usuario, "documentos") && puede(usuario.rol, "documentos", accion) ? usuario : null;
}

export async function crearDocumento(previo: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const valores = leerValores(formData);
  const responder = (error: string | null, campos: Record<string, string> = {}): EstadoFormulario => ({
    error, campos, valores, intento: previo.intento + 1,
  });

  const usuario = await usuarioQuePuede("crear");
  if (!usuario) return responder("No tienes permiso para registrar documentos.");
  if (!usuario.empresa) return responder("Tu usuario no pertenece a una empresa; no puede registrar documentos.");

  const { campos, datos } = validar(valores);
  if (Object.keys(campos).length) return responder("Revisa los campos marcados.", campos);

  const renuevaA = valores.renueva_a.trim();
  if (renuevaA && !UUID.test(renuevaA)) return responder("El documento que se renueva no existe.");

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("documentos")
    .insert({ ...datos, empresa_id: usuario.empresa.id, renueva_a: renuevaA || null })
    .select("id")
    .single();
  if (error || !data) return responder(mensajeError(error));

  revalidatePath("/documentos");
  if (renuevaA) revalidatePath(`/documentos/${renuevaA}`);
  // Al terminar se abre el documento para adjuntar la foto o el PDF.
  redirect(`/documentos/${data.id}?aviso=${renuevaA ? "renovado" : "creado"}`);
}

export async function actualizarDocumento(id: string, previo: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const valores = leerValores(formData);
  const responder = (error: string | null, campos: Record<string, string> = {}): EstadoFormulario => ({
    error, campos, valores, intento: previo.intento + 1,
  });

  const usuario = await usuarioQuePuede("editar");
  if (!usuario) return responder("No tienes permiso para editar documentos.");
  if (!UUID.test(id)) return responder("Documento no encontrado.");

  const { campos, datos } = validar(valores);
  if (Object.keys(campos).length) return responder("Revisa los campos marcados.", campos);

  // La unidad o el chofer no cambian al editar (romperían el historial de renovaciones).
  const cambios: Partial<Datos> = { ...datos };
  delete cambios.vehiculo_id;
  delete cambios.chofer_id;

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.from("documentos").update(cambios).eq("id", id).select("id").maybeSingle();
  if (error) return responder(mensajeError(error));
  if (!data) return responder("Documento no encontrado (o no tienes permiso).");

  revalidatePath("/documentos");
  revalidatePath(`/documentos/${id}`);
  redirect(`/documentos/${id}?aviso=guardado`);
}

/** Borra el documento y sus archivos (solo gerente o administrador). */
export async function eliminarDocumento(id: string): Promise<void> {
  if (!UUID.test(id)) redirect("/documentos");
  const usuario = await usuarioQuePuede("borrar");
  if (!usuario) redirect(`/documentos/${id}?aviso=sin-permiso`);

  const supabase = await crearClienteServidor();
  const { data: doc } = await supabase.from("documentos").select("vehiculo_id, chofer_id").eq("id", id).maybeSingle();
  if (!doc) redirect(`/documentos/${id}?aviso=no-guardado`);

  // Primero se quitan los archivos de Storage: solo se pueden borrar mientras su registro existe.
  const { data: archivos } = await supabase.from("archivos").select("ruta").eq("documento_id", id);
  const rutas = (archivos ?? []).map((a) => a.ruta as string);
  if (rutas.length) await supabase.storage.from("archivos").remove(rutas);

  const { data, error } = await supabase.from("documentos").delete().eq("id", id).select("id").maybeSingle();
  if (error || !data) redirect(`/documentos/${id}?aviso=no-guardado`);

  revalidatePath("/documentos");
  if (doc?.vehiculo_id) redirect(`/vehiculos/${doc.vehiculo_id}?seccion=documentos&aviso=documento-eliminado`);
  if (doc?.chofer_id) redirect(`/choferes/${doc.chofer_id}?seccion=documentos&aviso=documento-eliminado`);
  redirect("/documentos?aviso=eliminado");
}

// -----------------------------------------------------------------------------
// Archivos: el navegador sube directo a Storage con una URL firmada que da el
// servidor (así no pasan los 10 MB por el servidor). Orden:
//   1. prepararSubida: valida, registra la fila en `archivos` y firma la ruta.
//   2. El navegador sube el archivo.
//   3. Si la subida falla, cancelarSubida borra la fila.
// -----------------------------------------------------------------------------

export async function prepararSubida(documentoId: string, datos: DatosSubida): Promise<RespuestaSubida> {
  const usuario = await usuarioQuePuede("editar");
  if (!usuario?.empresa) return { ok: false, error: "No tienes permiso para adjuntar archivos." };
  if (!UUID.test(documentoId)) return { ok: false, error: "Documento no encontrado." };
  if (!esTipoArchivo(datos.tipo)) return { ok: false, error: `"${datos.nombre}": solo se aceptan fotos (JPG, PNG, WEBP, HEIC) o PDF.` };
  if (!Number.isInteger(datos.tamano) || datos.tamano <= 0) return { ok: false, error: `"${datos.nombre}" está vacío.` };
  if (datos.tamano > TAMANO_MAXIMO) return { ok: false, error: `"${datos.nombre}" pesa más de 10 MB.` };

  const nombre = (datos.nombre || "archivo").replace(/[\\/\u0000-\u001f]/g, "").trim().slice(0, 150) || "archivo";
  const ruta = `${usuario.empresa.id}/documentos/${documentoId}/${randomUUID()}.${EXTENSION[datos.tipo]}`;

  const supabase = await crearClienteServidor();
  const { data: fila, error } = await supabase
    .from("archivos")
    .insert({ empresa_id: usuario.empresa.id, documento_id: documentoId, ruta, nombre, tipo_mime: datos.tipo, tamano: datos.tamano })
    .select("id")
    .single();
  if (error || !fila) {
    return { ok: false, error: error?.code === "42501" ? "No tienes permiso para adjuntar archivos a este documento." : "No se pudo preparar la subida." };
  }

  const { data: firma, error: errorFirma } = await supabase.storage.from("archivos").createSignedUploadUrl(ruta);
  if (errorFirma || !firma) {
    await supabase.from("archivos").delete().eq("id", fila.id);
    return { ok: false, error: "No se pudo preparar la subida. Intenta de nuevo." };
  }
  return { ok: true, archivoId: fila.id as string, ruta, token: firma.token };
}

/** Borra la fila si la subida al almacenamiento falló. */
export async function cancelarSubida(archivoId: string): Promise<void> {
  if (!UUID.test(archivoId)) return;
  const supabase = await crearClienteServidor();
  await supabase.from("archivos").delete().eq("id", archivoId);
}

export async function terminarSubida(documentoId: string): Promise<void> {
  revalidatePath("/documentos");
  if (UUID.test(documentoId)) revalidatePath(`/documentos/${documentoId}`);
}

export async function quitarArchivo(documentoId: string, archivoId: string): Promise<void> {
  const volver = `/documentos/${documentoId}?aviso=`;
  if (!UUID.test(documentoId) || !UUID.test(archivoId)) redirect("/documentos");
  if (!(await usuarioQuePuede("editar"))) redirect(`${volver}sin-permiso`);

  const supabase = await crearClienteServidor();
  const { data: archivo } = await supabase
    .from("archivos").select("ruta").eq("id", archivoId).eq("documento_id", documentoId).maybeSingle();
  // Primero Storage (solo se puede borrar mientras el registro existe), luego el registro.
  if (archivo?.ruta) await supabase.storage.from("archivos").remove([archivo.ruta as string]);
  const { data } = archivo
    ? await supabase.from("archivos").delete().eq("id", archivoId).select("id").maybeSingle()
    : { data: null };

  revalidatePath("/documentos");
  revalidatePath(`/documentos/${documentoId}`);
  redirect(`${volver}${data ? "archivo-quitado" : "no-guardado"}`);
}
