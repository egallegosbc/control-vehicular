"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { puede } from "@/lib/permisos";
import { REGIMENES_FISCALES, limpiarRfc, validarRfc } from "@/lib/sat";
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
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CAMPOS = [
  "nombre", "telefono", "correo", "identificacion", "licencia",
  "rfc", "razon_social", "regimen_fiscal", "codigo_postal_fiscal", "limite_credito", "notas",
] as const;

type Datos = {
  nombre: string;
  telefono: string | null;
  correo: string | null;
  identificacion: string | null;
  licencia: string | null;
  rfc: string | null;
  razon_social: string | null;
  regimen_fiscal: string | null;
  codigo_postal_fiscal: string | null;
  limite_credito: number;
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

  const nombre = valores.nombre.trim();
  if (!nombre) campos.nombre = "Escribe el nombre del cliente.";
  else if (nombre.length > 120) campos.nombre = "Máximo 120 caracteres.";

  const correo = valores.correo.trim().toLowerCase();
  if (correo && (!CORREO.test(correo) || correo.length > 120)) campos.correo = "Correo no válido.";

  // Datos fiscales: si se captura alguno, se piden los cuatro (así sirven para facturar).
  const rfc = limpiarRfc(valores.rfc);
  const razon = valores.razon_social.trim().toUpperCase();
  const regimen = valores.regimen_fiscal.trim();
  const cp = valores.codigo_postal_fiscal.trim();
  const algunoFiscal = Boolean(rfc || razon || regimen || cp);
  if (algunoFiscal) {
    const r = validarRfc(rfc);
    if (!rfc) campos.rfc = "Escribe el RFC.";
    else if (!r.ok) campos.rfc = r.error;
    if (!razon) campos.razon_social = "Escribe la razón social tal como aparece en la constancia fiscal.";
    else if (razon.length > 250) campos.razon_social = "Máximo 250 caracteres.";
    const reg = REGIMENES_FISCALES.find((x) => x.clave === regimen);
    if (!reg) campos.regimen_fiscal = "Elige el régimen fiscal.";
    else if (r.ok && !reg.aplica.includes(r.tipo)) {
      campos.regimen_fiscal = r.tipo === "moral"
        ? "Ese régimen no aplica a personas morales (RFC de 12 caracteres)."
        : "Ese régimen no aplica a personas físicas (RFC de 13 caracteres).";
    }
    if (!/^\d{5}$/.test(cp)) campos.codigo_postal_fiscal = "El código postal tiene 5 dígitos.";
  }

  const limiteTexto = valores.limite_credito.trim().replace(/,/g, "");
  const limite = limiteTexto ? Number(limiteTexto) : 0;
  if (!Number.isFinite(limite) || limite < 0 || limite > 99_999_999) campos.limite_credito = "Monto inválido.";

  const datos: Datos = {
    nombre,
    telefono: texto(valores.telefono, 30),
    correo: correo || null,
    identificacion: texto(valores.identificacion, 40),
    licencia: texto(valores.licencia, 40),
    rfc: algunoFiscal ? rfc : null,
    razon_social: algunoFiscal ? razon : null,
    regimen_fiscal: algunoFiscal ? regimen : null,
    codigo_postal_fiscal: algunoFiscal ? cp : null,
    limite_credito: Number.isFinite(limite) ? Math.round(limite * 100) / 100 : 0,
    notas: texto(valores.notas, 2000),
  };
  return { campos, datos };
}

function mensajeError(error: { code?: string; message?: string } | null): { error: string; campos?: Record<string, string> } {
  if (error?.code === "23505") return { error: "Revisa los campos marcados.", campos: { rfc: "Ya hay otro cliente con este RFC en tu empresa." } };
  if (error?.code === "42501") return { error: "No tienes permiso para hacer este cambio." };
  if (error?.code === "P0001" && error.message) return { error: error.message };
  return { error: "No se pudo guardar. Intenta de nuevo." };
}

async function usuarioQuePuede(accion: "crear" | "editar" | "borrar") {
  const usuario = await obtenerUsuarioActual();
  return puedeVerModulo(usuario, "clientes") && puede(usuario.rol, "clientes", accion) ? usuario : null;
}

export async function crearCliente(previo: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const valores = leerValores(formData);
  const responder = (error: string | null, campos: Record<string, string> = {}): EstadoFormulario => ({
    error, campos, valores, intento: previo.intento + 1,
  });

  const usuario = await usuarioQuePuede("crear");
  if (!usuario) return responder("No tienes permiso para dar de alta clientes.");
  if (!usuario.empresa) return responder("Tu usuario no pertenece a una empresa; no puede dar de alta clientes.");

  const { campos, datos } = validar(valores);
  if (Object.keys(campos).length) return responder("Revisa los campos marcados.", campos);

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("clientes")
    .insert({ ...datos, empresa_id: usuario.empresa.id })
    .select("id")
    .single();
  if (error || !data) {
    const m = mensajeError(error);
    return responder(m.error, m.campos);
  }

  revalidatePath("/clientes");
  redirect(`/clientes/${data.id}`);
}

export async function actualizarCliente(id: string, previo: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const valores = leerValores(formData);
  const responder = (error: string | null, campos: Record<string, string> = {}): EstadoFormulario => ({
    error, campos, valores, intento: previo.intento + 1,
  });

  const usuario = await usuarioQuePuede("editar");
  if (!usuario) return responder("No tienes permiso para editar clientes.");
  if (!UUID.test(id)) return responder("Cliente no encontrado.");

  const { campos, datos } = validar(valores);
  if (Object.keys(campos).length) return responder("Revisa los campos marcados.", campos);

  const supabase = await crearClienteServidor();
  // La lista negra no se cambia aquí (tiene su propio botón y lo protege la base).
  const { data, error } = await supabase.from("clientes").update(datos).eq("id", id).select("id").maybeSingle();
  if (error) {
    const m = mensajeError(error);
    return responder(m.error, m.campos);
  }
  if (!data) return responder("Cliente no encontrado (o no tienes permiso).");

  revalidatePath("/clientes");
  revalidatePath(`/clientes/${id}`);
  redirect(`/clientes/${id}`);
}

/** Lista negra: solo gerente o administrador (permiso "borrar"), con motivo. */
export async function bloquearCliente(id: string, previo: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const motivo = String(formData.get("motivo") ?? "").trim();
  const responder = (error: string | null, campos: Record<string, string> = {}): EstadoFormulario => ({
    error, campos, valores: { motivo }, intento: previo.intento + 1,
  });

  const usuario = await usuarioQuePuede("borrar");
  if (!usuario) return responder("Solo gerente o administrador pueden bloquear clientes.");
  if (!UUID.test(id)) return responder("Cliente no encontrado.");
  if (!motivo) return responder("Revisa los campos marcados.", { motivo: "Escribe el motivo del bloqueo." });
  if (motivo.length > 500) return responder("Revisa los campos marcados.", { motivo: "Máximo 500 caracteres." });

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("clientes")
    .update({ bloqueado: true, motivo_bloqueo: motivo })
    .eq("id", id)
    .eq("bloqueado", false)
    .select("id")
    .maybeSingle();
  if (error) return responder(mensajeError(error).error);
  if (!data) return responder("El cliente ya estaba bloqueado (o no tienes permiso). Recarga la página.");

  revalidatePath("/clientes");
  revalidatePath(`/clientes/${id}`);
  redirect(`/clientes/${id}?aviso=bloqueado`);
}

export async function desbloquearCliente(id: string): Promise<void> {
  const usuario = await usuarioQuePuede("borrar");
  if (!UUID.test(id)) redirect("/clientes");
  if (!usuario) redirect(`/clientes/${id}?aviso=sin-permiso`);

  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("clientes")
    .update({ bloqueado: false })
    .eq("id", id)
    .eq("bloqueado", true)
    .select("id")
    .maybeSingle();

  revalidatePath("/clientes");
  revalidatePath(`/clientes/${id}`);
  redirect(`/clientes/${id}?aviso=${data ? "desbloqueado" : "no-guardado"}`);
}
