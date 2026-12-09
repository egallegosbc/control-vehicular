"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { puede, soloPropios } from "@/lib/permisos";
import { crearClienteServidor } from "@/lib/supabase/server";
import { obtenerUsuarioActual, puedeVerModulo, type UsuarioActual } from "@/lib/usuario-actual";
import { ESTADOS_EDITABLES, type EstadoVehiculo } from "@/lib/vehiculos";

export type EstadoFormulario = {
  error: string | null;
  campos: Record<string, string>;
  /** Lo que el usuario escribió, para no perderlo si hay errores. */
  valores: Record<string, string>;
  /** Cambia en cada respuesta para que el formulario se vuelva a pintar con `valores`. */
  intento: number;
};

const CAMPOS = [
  "nombre", "tipo_id", "marca", "modelo", "anio", "placa", "vin", "color",
  "kilometraje_actual", "tarifa_diaria", "estado", "sucursal_id", "chofer_id", "notas",
] as const;

type Datos = {
  nombre: string;
  tipo_id: string | null;
  marca: string | null;
  modelo: string | null;
  anio: number | null;
  placa: string | null;
  vin: string | null;
  color: string | null;
  kilometraje_actual: number;
  tarifa_diaria: number | null;
  estado: EstadoVehiculo | null;
  sucursal_id: string | null;
  chofer_id: string | null;
  notas: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function texto(v: string, max: number): string | null {
  const t = v.trim();
  return t ? t.slice(0, max) : null;
}

function numero(v: string): number | null | "invalido" {
  const t = v.trim().replace(/,/g, "");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : "invalido";
}

/** Valida forma y rangos. Lo que depende de la base (catálogos de la empresa) se revisa aparte. */
function validar(valores: Record<string, string>) {
  const campos: Record<string, string> = {};

  const nombre = valores.nombre.trim();
  if (!nombre) campos.nombre = "Escribe un nombre o identificador para la unidad.";
  else if (nombre.length > 60) campos.nombre = "Máximo 60 caracteres.";

  const anio = numero(valores.anio);
  if (anio === "invalido" || (anio !== null && (!Number.isInteger(anio) || anio < 1950 || anio > 2100))) {
    campos.anio = "Año entre 1950 y 2100.";
  }

  const km = numero(valores.kilometraje_actual);
  if (km === "invalido" || (km !== null && (km < 0 || km > 9_999_999))) {
    campos.kilometraje_actual = "Kilometraje inválido.";
  }

  const tarifa = numero(valores.tarifa_diaria);
  if (tarifa === "invalido" || (tarifa !== null && (tarifa < 0 || tarifa > 9_999_999))) {
    campos.tarifa_diaria = "Tarifa inválida.";
  }

  const vin = valores.vin.trim().toUpperCase();
  if (vin && !/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) {
    campos.vin = "El VIN tiene 17 letras y números (sin I, O ni Q).";
  }

  const estado = valores.estado;
  if (estado && !(ESTADOS_EDITABLES as readonly string[]).includes(estado)) {
    campos.estado = "Estado no válido.";
  }

  for (const c of ["tipo_id", "sucursal_id", "chofer_id"] as const) {
    if (valores[c] && !UUID.test(valores[c])) campos[c] = "Opción no válida.";
  }

  const datos: Datos = {
    nombre,
    tipo_id: valores.tipo_id || null,
    marca: texto(valores.marca, 60),
    modelo: texto(valores.modelo, 60),
    anio: typeof anio === "number" ? anio : null,
    placa: texto(valores.placa.toUpperCase(), 15),
    vin: vin || null,
    color: texto(valores.color, 30),
    kilometraje_actual: typeof km === "number" ? Math.round(km * 10) / 10 : 0,
    tarifa_diaria: typeof tarifa === "number" ? Math.round(tarifa * 100) / 100 : null,
    estado: (estado || null) as EstadoVehiculo | null,
    sucursal_id: valores.sucursal_id || null,
    chofer_id: valores.chofer_id || null,
    notas: texto(valores.notas, 2000),
  };

  return { campos, datos };
}

/** Revisa que tipo, sucursal y chofer existan en la empresa y que la sucursal esté permitida. */
async function validarReferencias(datos: Datos, empresaId: string, usuario: UsuarioActual) {
  const supabase = await crearClienteServidor();
  const campos: Record<string, string> = {};

  const permitidas = usuario.sucursalesPermitidas;
  if (permitidas.length && (!datos.sucursal_id || !permitidas.includes(datos.sucursal_id))) {
    campos.sucursal_id = "Elige una de tus sucursales.";
  }

  const [tipo, sucursal, chofer] = await Promise.all([
    datos.tipo_id
      ? supabase.from("catalogos").select("id").eq("id", datos.tipo_id).eq("empresa_id", empresaId)
          .eq("tipo", "tipo_unidad").maybeSingle()
      : null,
    datos.sucursal_id
      ? supabase.from("sucursales").select("id").eq("id", datos.sucursal_id).eq("empresa_id", empresaId).maybeSingle()
      : null,
    datos.chofer_id
      ? supabase.from("choferes").select("id").eq("id", datos.chofer_id).eq("empresa_id", empresaId).eq("activo", true).maybeSingle()
      : null,
  ]);

  if (tipo && !tipo.data) campos.tipo_id = "Tipo no encontrado.";
  if (sucursal && !sucursal.data) campos.sucursal_id ??= "Sucursal no encontrada.";
  if (chofer && !chofer.data) campos.chofer_id = "Chofer no encontrado o dado de baja.";
  return campos;
}

function leerValores(formData: FormData): Record<string, string> {
  return Object.fromEntries(CAMPOS.map((c) => [c, String(formData.get(c) ?? "")]));
}

function mensajeError(codigo: string | undefined): string {
  if (codigo === "23505") return "Ya existe una unidad con ese nombre en tu empresa.";
  if (codigo === "42501") return "No tienes permiso para hacer este cambio.";
  return "No se pudo guardar. Intenta de nuevo.";
}

/** Usuario que puede capturar vehículos (los choferes solo consultan las suyas por ahora). */
async function usuarioQuePuede(accion: "crear" | "editar" | "borrar") {
  const usuario = await obtenerUsuarioActual();
  const ok =
    puedeVerModulo(usuario, "vehiculos") &&
    puede(usuario.rol, "vehiculos", accion) &&
    !soloPropios(usuario.rol, "vehiculos");
  return ok ? usuario : null;
}

export async function crearVehiculo(previo: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const valores = leerValores(formData);
  const responder = (error: string | null, campos: Record<string, string> = {}): EstadoFormulario => ({
    error, campos, valores, intento: previo.intento + 1,
  });

  const usuario = await usuarioQuePuede("crear");
  if (!usuario) return responder("No tienes permiso para dar de alta unidades.");
  if (!usuario.empresa) return responder("Tu usuario no pertenece a una empresa; no puede dar de alta unidades.");

  const { campos, datos } = validar(valores);
  if (Object.keys(campos).length) return responder("Revisa los campos marcados.", campos);

  const camposRef = await validarReferencias(datos, usuario.empresa.id, usuario);
  if (Object.keys(camposRef).length) return responder("Revisa los campos marcados.", camposRef);

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("vehiculos")
    .insert({ ...datos, estado: datos.estado ?? "activo", empresa_id: usuario.empresa.id })
    .select("id")
    .single();

  if (error || !data) return responder(mensajeError(error?.code));

  revalidatePath("/vehiculos");
  redirect(`/vehiculos/${data.id}`);
}

export async function actualizarVehiculo(
  id: string,
  previo: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const valores = leerValores(formData);
  const responder = (error: string | null, campos: Record<string, string> = {}): EstadoFormulario => ({
    error, campos, valores, intento: previo.intento + 1,
  });

  const usuario = await usuarioQuePuede("editar");
  if (!usuario) return responder("No tienes permiso para editar unidades.");
  if (!UUID.test(id)) return responder("Unidad no encontrada.");

  const supabase = await crearClienteServidor();
  const { data: actual } = await supabase
    .from("vehiculos")
    .select("id, empresa_id, estado, sucursal_id")
    .eq("id", id)
    .maybeSingle();
  if (!actual) return responder("Unidad no encontrada.");

  const permitidas = usuario.sucursalesPermitidas;
  if (permitidas.length && (!actual.sucursal_id || !permitidas.includes(actual.sucursal_id))) {
    return responder("Esta unidad no pertenece a tus sucursales.");
  }

  const { campos, datos } = validar(valores);
  if (Object.keys(campos).length) return responder("Revisa los campos marcados.", campos);

  const camposRef = await validarReferencias(datos, actual.empresa_id as string, usuario);
  if (Object.keys(camposRef).length) return responder("Revisa los campos marcados.", camposRef);

  // "En renta" y "Baja" no se cambian desde el formulario.
  const { estado, ...resto } = datos;
  const bloqueado = actual.estado === "en_renta" || actual.estado === "baja";
  const cambios = bloqueado || !estado ? resto : { ...resto, estado };

  const { data: guardado, error } = await supabase
    .from("vehiculos")
    .update(cambios)
    .eq("id", id)
    // Si el estado cambió mientras se editaba (p. ej. se rentó), no se pisa.
    .eq("estado", actual.estado)
    .select("id")
    .maybeSingle();
  if (error) return responder(mensajeError(error.code));
  if (!guardado) {
    return responder("La unidad cambió mientras la editabas (o no tienes permiso). Recarga la página e intenta de nuevo.");
  }

  revalidatePath("/vehiculos");
  revalidatePath(`/vehiculos/${id}`);
  redirect(`/vehiculos/${id}`);
}

/** Baja lógica: la unidad queda en estado "baja" y deja de aparecer en la lista. */
export async function darDeBaja(id: string): Promise<void> {
  await cambiarBaja(id, "baja");
}

export async function reactivar(id: string): Promise<void> {
  await cambiarBaja(id, "activo");
}

async function cambiarBaja(id: string, nuevo: "baja" | "activo") {
  const usuario = await usuarioQuePuede("borrar");
  if (!UUID.test(id)) redirect("/vehiculos");
  if (!usuario) redirect(`/vehiculos/${id}?aviso=sin-permiso`);

  const supabase = await crearClienteServidor();
  const { data: actual } = await supabase
    .from("vehiculos")
    .select("estado, sucursal_id")
    .eq("id", id)
    .maybeSingle();
  if (!actual) redirect("/vehiculos");

  const permitidas = usuario.sucursalesPermitidas;
  if (permitidas.length && (!actual.sucursal_id || !permitidas.includes(actual.sucursal_id))) {
    redirect(`/vehiculos/${id}?aviso=sin-permiso`);
  }
  if (nuevo === "baja" && actual.estado === "en_renta") redirect(`/vehiculos/${id}?aviso=en-renta`);
  if (nuevo === "activo" && actual.estado !== "baja") redirect(`/vehiculos/${id}`);

  const { data: guardado } = await supabase
    .from("vehiculos")
    .update({ estado: nuevo })
    .eq("id", id)
    // Evita una carrera: si alguien la puso en renta mientras tanto, no se toca.
    .eq("estado", actual.estado)
    .select("id")
    .maybeSingle();

  revalidatePath("/vehiculos");
  revalidatePath(`/vehiculos/${id}`);
  if (!guardado) redirect(`/vehiculos/${id}?aviso=no-guardado`);
  redirect(`/vehiculos/${id}?aviso=${nuevo === "baja" ? "dada-de-baja" : "reactivada"}`);
}
