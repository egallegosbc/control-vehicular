"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { TIPOS_LICENCIA } from "@/lib/choferes";
import { esFecha } from "@/lib/fechas";
import { puede, soloPropios } from "@/lib/permisos";
import { crearClienteServidor } from "@/lib/supabase/server";
import { obtenerUsuarioActual, puedeVerModulo, type UsuarioActual } from "@/lib/usuario-actual";

export type EstadoFormulario = {
  error: string | null;
  campos: Record<string, string>;
  /** Lo que el usuario escribió, para no perderlo si hay errores. */
  valores: Record<string, string>;
  /** Cambia en cada respuesta para que el formulario se vuelva a pintar con `valores`. */
  intento: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CAMPOS = [
  "nombre", "telefono", "correo", "sucursal_id", "licencia_numero", "licencia_tipo", "licencia_vence",
  "contacto_emergencia", "notas",
] as const;

type Datos = {
  nombre: string;
  telefono: string | null;
  correo: string | null;
  sucursal_id: string | null;
  licencia_numero: string | null;
  licencia_tipo: string | null;
  licencia_vence: string | null;
  contacto_emergencia: string | null;
  notas: string | null;
};

function texto(v: string, max: number): string | null {
  const t = v.trim();
  return t ? t.slice(0, max) : null;
}

function leerValores(formData: FormData): Record<string, string> {
  return Object.fromEntries(CAMPOS.map((c) => [c, String(formData.get(c) ?? "")]));
}

/** Teléfono, correo y contacto de emergencia (lo que también puede cambiar el propio chofer). */
function validarContacto(valores: Record<string, string>) {
  const campos: Record<string, string> = {};
  const correo = valores.correo.trim().toLowerCase();
  if (correo && (!CORREO.test(correo) || correo.length > 120)) campos.correo = "Correo no válido.";
  const datos = {
    telefono: texto(valores.telefono, 30),
    correo: correo || null,
    contacto_emergencia: texto(valores.contacto_emergencia, 200),
  };
  return { campos, datos };
}

function validar(valores: Record<string, string>, usuario: UsuarioActual) {
  const contacto = validarContacto(valores);
  const campos: Record<string, string> = { ...contacto.campos };

  const nombre = valores.nombre.trim();
  if (!nombre) campos.nombre = "Escribe el nombre del chofer.";
  else if (nombre.length > 120) campos.nombre = "Máximo 120 caracteres.";

  const sucursal = valores.sucursal_id.trim();
  const permitidas = usuario.sucursalesPermitidas;
  if (sucursal && !UUID.test(sucursal)) campos.sucursal_id = "Sucursal no encontrada.";
  else if (permitidas.length && (!sucursal || !permitidas.includes(sucursal))) campos.sucursal_id = "Elige una de tus sucursales.";

  const numero = valores.licencia_numero.trim().toUpperCase();
  if (numero.length > 30) campos.licencia_numero = "Máximo 30 caracteres.";

  const tipo = valores.licencia_tipo.trim();
  if (tipo && !TIPOS_LICENCIA.some((t) => t.clave === tipo)) campos.licencia_tipo = "Elige un tipo de la lista.";

  const vence = valores.licencia_vence.trim();
  if (vence && (!esFecha(vence) || vence < "1990-01-01" || vence > "2100-12-31")) campos.licencia_vence = "Fecha no válida.";

  const datos: Datos = {
    ...contacto.datos,
    nombre,
    sucursal_id: sucursal || null,
    licencia_numero: numero || null,
    licencia_tipo: tipo || null,
    licencia_vence: vence || null,
    notas: texto(valores.notas, 2000),
  };
  return { campos, datos };
}

/** La sucursal elegida debe ser de la empresa (la RLS de sucursales ya filtra por empresa). */
async function revisarSucursal(sucursalId: string | null): Promise<string | null> {
  if (!sucursalId) return null;
  const supabase = await crearClienteServidor();
  const { data } = await supabase.from("sucursales").select("id").eq("id", sucursalId).maybeSingle();
  return data ? null : "Sucursal no encontrada.";
}

function mensajeError(error: { code?: string; message?: string } | null): { error: string; campos?: Record<string, string> } {
  if (error?.code === "23505") {
    return { error: "Revisa los campos marcados.", campos: { licencia_numero: "Ya hay otro chofer con este número de licencia." } };
  }
  if (error?.code === "42501") return { error: error.message?.startsWith("Solo") ? error.message : "No tienes permiso para hacer este cambio." };
  if (error?.code === "P0001" && error.message) return { error: error.message };
  return { error: "No se pudo guardar. Intenta de nuevo." };
}

async function usuarioQuePuede(accion: "crear" | "editar" | "borrar") {
  const usuario = await obtenerUsuarioActual();
  return puedeVerModulo(usuario, "choferes") && puede(usuario.rol, "choferes", accion) ? usuario : null;
}

export async function crearChofer(previo: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const valores = leerValores(formData);
  const responder = (error: string | null, campos: Record<string, string> = {}): EstadoFormulario => ({
    error, campos, valores, intento: previo.intento + 1,
  });

  const usuario = await usuarioQuePuede("crear");
  if (!usuario) return responder("No tienes permiso para dar de alta choferes.");
  if (!usuario.empresa) return responder("Tu usuario no pertenece a una empresa; no puede dar de alta choferes.");

  const { campos, datos } = validar(valores, usuario);
  if (!campos.sucursal_id) {
    const errorSucursal = await revisarSucursal(datos.sucursal_id);
    if (errorSucursal) campos.sucursal_id = errorSucursal;
  }
  if (Object.keys(campos).length) return responder("Revisa los campos marcados.", campos);

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("choferes")
    .insert({ ...datos, empresa_id: usuario.empresa.id })
    .select("id")
    .single();
  if (error || !data) {
    const m = mensajeError(error);
    return responder(m.error, m.campos);
  }

  revalidatePath("/choferes");
  redirect(`/choferes/${data.id}`);
}

export async function actualizarChofer(id: string, previo: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const valores = leerValores(formData);
  const responder = (error: string | null, campos: Record<string, string> = {}): EstadoFormulario => ({
    error, campos, valores, intento: previo.intento + 1,
  });

  const usuario = await usuarioQuePuede("editar");
  if (!usuario) return responder("No tienes permiso para editar choferes.");
  if (!UUID.test(id)) return responder("Chofer no encontrado.");

  // El chofer (solo lo propio) únicamente cambia sus datos de contacto.
  let cambios: Partial<Datos>;
  if (soloPropios(usuario.rol, "choferes")) {
    const { campos, datos } = validarContacto(valores);
    if (Object.keys(campos).length) return responder("Revisa los campos marcados.", campos);
    cambios = datos;
  } else {
    const { campos, datos } = validar(valores, usuario);
    if (!campos.sucursal_id) {
      const errorSucursal = await revisarSucursal(datos.sucursal_id);
      if (errorSucursal) campos.sucursal_id = errorSucursal;
    }
    if (Object.keys(campos).length) return responder("Revisa los campos marcados.", campos);
    cambios = datos;
  }

  const supabase = await crearClienteServidor();
  // La baja no se cambia aquí (tiene su propio botón y la protege la base).
  const { data, error } = await supabase.from("choferes").update(cambios).eq("id", id).select("id").maybeSingle();
  if (error) {
    const m = mensajeError(error);
    return responder(m.error, m.campos);
  }
  if (!data) return responder("Chofer no encontrado (o no tienes permiso).");

  revalidatePath("/choferes");
  revalidatePath(`/choferes/${id}`);
  redirect(`/choferes/${id}?aviso=guardado`);
}

/** Baja lógica: solo gerente o administrador (permiso "borrar"). Sus unidades quedan sin chofer. */
export async function darDeBajaChofer(id: string): Promise<void> {
  await cambiarActivo(id, false);
}

export async function reactivarChofer(id: string): Promise<void> {
  await cambiarActivo(id, true);
}

async function cambiarActivo(id: string, activo: boolean): Promise<void> {
  if (!UUID.test(id)) redirect("/choferes");
  const usuario = await usuarioQuePuede("borrar");
  if (!usuario) redirect(`/choferes/${id}?aviso=sin-permiso`);

  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("choferes")
    .update({ activo })
    .eq("id", id)
    .eq("activo", !activo)
    .select("id")
    .maybeSingle();

  revalidatePath("/choferes");
  revalidatePath(`/choferes/${id}`);
  revalidatePath("/vehiculos");
  redirect(`/choferes/${id}?aviso=${data ? (activo ? "reactivado" : "baja") : "no-guardado"}`);
}

export type EstadoAsignar = { error: string | null; intento: number };

/** Quien puede asignar unidades: el que puede editar vehículos (la RLS revisa además su sucursal). */
async function usuarioQueAsigna() {
  const usuario = await obtenerUsuarioActual();
  return puedeVerModulo(usuario, "choferes") && puedeVerModulo(usuario, "vehiculos")
    && puede(usuario.rol, "vehiculos", "editar") && !soloPropios(usuario.rol, "vehiculos")
    ? usuario : null;
}

/** Asigna una unidad a este chofer desde su ficha (si tenía otro chofer, se cambia). */
export async function asignarUnidad(choferId: string, previo: EstadoAsignar, formData: FormData): Promise<EstadoAsignar> {
  const responder = (error: string): EstadoAsignar => ({ error, intento: previo.intento + 1 });
  const vehiculoId = String(formData.get("vehiculo_id") ?? "");

  if (!(await usuarioQueAsigna())) return responder("No tienes permiso para asignar unidades.");
  if (!UUID.test(choferId)) return responder("Chofer no encontrado.");
  if (!UUID.test(vehiculoId)) return responder("Elige una unidad.");

  const supabase = await crearClienteServidor();
  const [{ data: chofer }, { data: unidad }] = await Promise.all([
    supabase.from("choferes").select("activo").eq("id", choferId).maybeSingle(),
    supabase.from("vehiculos").select("estado").eq("id", vehiculoId).maybeSingle(),
  ]);
  if (!chofer) return responder("Chofer no encontrado.");
  if (!chofer.activo) return responder("El chofer está dado de baja; reactívalo antes de asignarle unidades.");
  if (!unidad) return responder("Unidad no encontrada (o no pertenece a tus sucursales).");
  if (unidad.estado === "baja") return responder("Esa unidad está dada de baja.");

  const { data, error } = await supabase
    .from("vehiculos").update({ chofer_id: choferId }).eq("id", vehiculoId).select("id").maybeSingle();
  if (error) return responder(mensajeError(error).error);
  if (!data) return responder("No se pudo asignar (o no tienes permiso sobre esa unidad).");

  revalidatePath("/choferes");
  revalidatePath(`/choferes/${choferId}`);
  revalidatePath("/vehiculos");
  revalidatePath(`/vehiculos/${vehiculoId}`);
  redirect(`/choferes/${choferId}?seccion=unidades&aviso=asignada`);
}

/** Deja la unidad sin chofer (solo si sigue asignada a este chofer). */
export async function quitarUnidad(choferId: string, vehiculoId: string): Promise<void> {
  if (!UUID.test(choferId)) redirect("/choferes");
  const volver = `/choferes/${choferId}?seccion=unidades&aviso=`;
  if (!UUID.test(vehiculoId) || !(await usuarioQueAsigna())) redirect(`${volver}sin-permiso-unidad`);

  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("vehiculos").update({ chofer_id: null })
    .eq("id", vehiculoId).eq("chofer_id", choferId)
    .select("id").maybeSingle();

  revalidatePath("/choferes");
  revalidatePath(`/choferes/${choferId}`);
  revalidatePath("/vehiculos");
  revalidatePath(`/vehiculos/${vehiculoId}`);
  redirect(`${volver}${data ? "quitada" : "no-guardado"}`);
}
