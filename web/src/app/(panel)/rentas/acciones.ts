"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { esFecha, hoyMexico } from "@/lib/fechas";
import { puede } from "@/lib/permisos";
import { TASA_IVA, calcularImporte, diasDeRenta } from "@/lib/rentas";
import { crearClienteServidor } from "@/lib/supabase/server";
import { obtenerUsuarioActual, puedeVerModulo } from "@/lib/usuario-actual";

export type EstadoFormulario = {
  error: string | null;
  campos: Record<string, string>;
  /** Lo que el usuario escribió, para no perderlo si hay errores. */
  valores: Record<string, string>;
  /** Cambia en cada respuesta para que el formulario se vuelva a pintar con `valores`. */
  intento: number;
  /** Mensaje de éxito (formularios que no redirigen). */
  ok?: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_MONTO = 99_999_999;
const MAX_PAGOS = 10;

function texto(v: FormDataEntryValue | null, max: number): string {
  return String(v ?? "").trim().slice(0, max);
}

function numero(v: string): number | null | "invalido" {
  const t = v.trim().replace(/,/g, "");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : "invalido";
}

const redondear = (n: number, decimales = 2) => Math.round(n * 10 ** decimales) / 10 ** decimales;

/** Traduce los errores de la base a mensajes para el usuario. */
function mensajeError(error: { code?: string; message?: string } | null): string {
  if (!error) return "No se pudo guardar. Intenta de nuevo.";
  if (error.code === "23P01") return "La unidad ya está rentada o reservada en esas fechas. Elige otras fechas u otra unidad.";
  if (error.code === "42501") return "No tienes permiso para hacer este cambio.";
  // Mensajes propios de las reglas de la base (migración de rentas), ya en español.
  if (error.code === "P0001" && error.message) return error.message;
  return "No se pudo guardar. Intenta de nuevo.";
}

async function usuarioQuePuede(accion: "crear" | "editar" | "borrar") {
  const usuario = await obtenerUsuarioActual();
  return puedeVerModulo(usuario, "rentas") && puede(usuario.rol, "rentas", accion) ? usuario : null;
}

// -----------------------------------------------------------------------------
// Registrar
// -----------------------------------------------------------------------------

const CAMPOS_RENTA = [
  "vehiculo_id", "cliente_id", "cliente_modo", "cliente_nombre", "cliente_telefono", "cliente_identificacion",
  "destino_id", "fecha_inicio", "fecha_fin", "tarifa_diaria", "aplica_iva", "deposito", "km_salida", "notas",
] as const;

export async function registrarRenta(previo: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const valores: Record<string, string> = Object.fromEntries(
    CAMPOS_RENTA.map((c) => [c, texto(formData.get(c), c === "notas" ? 2000 : 120)]),
  );
  // La casilla sin marcar no se envía; se guarda "no" para respetarla si el formulario vuelve con errores.
  valores.aplica_iva = valores.aplica_iva === "si" ? "si" : "no";
  const formas = formData.getAll("pago_forma").map((v) => texto(v, 40));
  const montos = formData.getAll("pago_monto").map((v) => texto(v, 20));
  const referencias = formData.getAll("pago_referencia").map((v) => texto(v, 60));
  valores.pagos = JSON.stringify(formas.map((f, i) => ({ forma: f, monto: montos[i] ?? "", referencia: referencias[i] ?? "" })));

  const responder = (error: string | null, campos: Record<string, string> = {}): EstadoFormulario => ({
    error, campos, valores, intento: previo.intento + 1,
  });

  const usuario = await usuarioQuePuede("crear");
  if (!usuario) return responder("No tienes permiso para registrar rentas.");
  if (!usuario.empresa) return responder("Tu usuario no pertenece a una empresa; no puede registrar rentas.");

  const campos: Record<string, string> = {};
  const hoy = hoyMexico();

  if (!UUID.test(valores.vehiculo_id)) campos.vehiculo_id = "Elige la unidad.";

  // Cliente: uno existente o uno nuevo (alta rápida).
  const clienteNuevo = valores.cliente_modo === "nuevo";
  if (clienteNuevo) {
    if (!valores.cliente_nombre) campos.cliente_nombre = "Escribe el nombre del cliente.";
    else if (valores.cliente_nombre.length > 120) campos.cliente_nombre = "Máximo 120 caracteres.";
  } else if (!UUID.test(valores.cliente_id)) {
    campos.cliente_id = "Elige un cliente o da de alta uno nuevo.";
  }

  if (valores.destino_id && !UUID.test(valores.destino_id)) campos.destino_id = "Opción no válida.";

  const inicio = valores.fecha_inicio;
  const fin = valores.fecha_fin;
  if (!esFecha(inicio)) campos.fecha_inicio = "Fecha no válida.";
  if (!esFecha(fin)) campos.fecha_fin = "Fecha no válida.";
  else if (esFecha(inicio) && fin < inicio) campos.fecha_fin = "La fecha de regreso no puede ser antes de la salida.";
  if (esFecha(inicio) && inicio < hoy) campos.fecha_inicio = "La salida no puede ser en el pasado.";
  if (esFecha(inicio) && esFecha(fin) && diasDeRenta(inicio, fin) > 366) campos.fecha_fin = "Máximo un año por renta.";

  const tarifa = numero(valores.tarifa_diaria);
  if (tarifa === null || tarifa === "invalido" || tarifa < 0 || tarifa > MAX_MONTO) {
    campos.tarifa_diaria = "Escribe la tarifa por día.";
  }
  const deposito = numero(valores.deposito);
  if (deposito === "invalido" || (deposito !== null && (deposito < 0 || deposito > MAX_MONTO))) {
    campos.deposito = "Depósito inválido.";
  }
  const km = numero(valores.km_salida);
  if (km === "invalido" || (km !== null && (km < 0 || km > 9_999_999))) campos.km_salida = "Kilometraje inválido.";

  const aplicaIva = valores.aplica_iva === "si";

  // Pagos: se ignoran los renglones vacíos.
  const pagos: { forma_pago_id: string; monto: number; referencia: string }[] = [];
  formas.forEach((forma, i) => {
    const monto = numero(montos[i] ?? "");
    if (!forma && monto === null) return;
    if (!UUID.test(forma)) campos.pagos = "Elige la forma de cada pago.";
    else if (monto === null || monto === "invalido" || monto <= 0 || monto > MAX_MONTO) campos.pagos = "Cada pago debe tener un monto mayor a cero.";
    else pagos.push({ forma_pago_id: forma, monto: redondear(monto), referencia: referencias[i] ?? "" });
  });
  if (pagos.length > MAX_PAGOS) campos.pagos = `Máximo ${MAX_PAGOS} pagos al registrar.`;

  if (Object.keys(campos).length) return responder("Revisa los campos marcados.", campos);

  const t = tarifa as number;
  const { total } = calcularImporte({ dias: diasDeRenta(inicio, fin), tarifa: t, aplicaIva, tasaIva: TASA_IVA });
  const pagado = redondear(pagos.reduce((s, p) => s + p.monto, 0));
  if (pagado > total) return responder("Los pagos suman más que el total de la renta.", { pagos: "Revisa los montos." });

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("registrar_renta", {
    p_renta: {
      empresa_id: usuario.empresa.id,
      vehiculo_id: valores.vehiculo_id,
      cliente_id: clienteNuevo ? null : valores.cliente_id,
      destino_id: valores.destino_id || null,
      // Si sale hoy, la unidad sale de inmediato; si es después, queda reservada.
      estado: inicio === hoy ? "en_renta" : "reservada",
      fecha_inicio: inicio,
      fecha_fin: fin,
      tarifa_diaria: redondear(t),
      aplica_iva: aplicaIva,
      deposito: typeof deposito === "number" ? redondear(deposito) : 0,
      km_salida: typeof km === "number" ? redondear(km, 1) : null,
      notas: valores.notas || null,
    },
    p_cliente: clienteNuevo
      ? { nombre: valores.cliente_nombre, telefono: valores.cliente_telefono, identificacion: valores.cliente_identificacion }
      : null,
    p_pagos: pagos,
    p_fecha_pago: hoy,
  });

  if (error || !data) return responder(mensajeError(error));

  revalidatePath("/rentas");
  revalidatePath("/vehiculos");
  redirect(`/rentas/${data as string}?aviso=registrada`);
}

// -----------------------------------------------------------------------------
// Acciones sobre una renta existente
// -----------------------------------------------------------------------------

function vacio(previo: EstadoFormulario, valores: Record<string, string>) {
  return (error: string | null, campos: Record<string, string> = {}, ok?: string): EstadoFormulario => ({
    error, campos, valores, intento: previo.intento + 1, ok,
  });
}

/** Reservada → en renta: la unidad sale. */
export async function entregarRenta(id: string, previo: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const valores = { km_salida: texto(formData.get("km_salida"), 20) };
  const responder = vacio(previo, valores);

  const usuario = await usuarioQuePuede("editar");
  if (!usuario) return responder("No tienes permiso para entregar unidades.");
  if (!UUID.test(id)) return responder("Renta no encontrada.");

  const km = numero(valores.km_salida);
  if (km === "invalido" || (km !== null && (km < 0 || km > 9_999_999))) {
    return responder("Revisa los campos marcados.", { km_salida: "Kilometraje inválido." });
  }

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("rentas")
    .update({ estado: "en_renta", ...(typeof km === "number" ? { km_salida: redondear(km, 1) } : {}) })
    .eq("id", id)
    .eq("estado", "reservada")
    .select("id")
    .maybeSingle();
  if (error) return responder(mensajeError(error));
  if (!data) return responder("La renta ya no está reservada (o no tienes permiso). Recarga la página.");

  revalidatePath("/rentas");
  revalidatePath(`/rentas/${id}`);
  revalidatePath("/vehiculos");
  redirect(`/rentas/${id}?aviso=entregada`);
}

/** En renta → devuelta: km de regreso, fecha real y cargos extra. */
export async function devolverRenta(id: string, previo: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const valores = {
    km_regreso: texto(formData.get("km_regreso"), 20),
    fecha_regreso: texto(formData.get("fecha_regreso"), 10),
    cargos_extra: texto(formData.get("cargos_extra"), 20),
    notas: texto(formData.get("notas"), 2000),
  };
  const responder = vacio(previo, valores);

  const usuario = await usuarioQuePuede("editar");
  if (!usuario) return responder("No tienes permiso para registrar devoluciones.");
  if (!UUID.test(id)) return responder("Renta no encontrada.");

  const supabase = await crearClienteServidor();
  const { data: actual } = await supabase
    .from("rentas")
    .select("estado, fecha_inicio, km_salida, notas")
    .eq("id", id)
    .maybeSingle();
  if (!actual) return responder("Renta no encontrada.");
  if (actual.estado !== "en_renta") return responder("Solo se pueden devolver rentas en curso.");

  const campos: Record<string, string> = {};
  const km = numero(valores.km_regreso);
  if (km === null || km === "invalido" || km < 0 || km > 9_999_999) campos.km_regreso = "Captura el kilometraje de regreso.";
  else if (actual.km_salida !== null && km < Number(actual.km_salida)) {
    campos.km_regreso = `No puede ser menor que el de salida (${Number(actual.km_salida).toLocaleString("es-MX")} km).`;
  }

  const fecha = valores.fecha_regreso;
  if (!esFecha(fecha)) campos.fecha_regreso = "Fecha no válida.";
  else if (fecha < (actual.fecha_inicio as string)) campos.fecha_regreso = "No puede ser antes de la salida.";
  else if (fecha > hoyMexico()) campos.fecha_regreso = "No puede ser una fecha futura.";

  const cargos = numero(valores.cargos_extra);
  if (cargos === "invalido" || (cargos !== null && (cargos < 0 || cargos > MAX_MONTO))) campos.cargos_extra = "Monto inválido.";

  if (Object.keys(campos).length) return responder("Revisa los campos marcados.", campos);

  // Las notas de la devolución se agregan a las de la renta.
  const notas = valores.notas
    ? [actual.notas, `Devolución: ${valores.notas}`].filter(Boolean).join("\n")
    : actual.notas;

  const { data, error } = await supabase
    .from("rentas")
    .update({
      estado: "devuelta",
      km_regreso: redondear(km as number, 1),
      fecha_fin: fecha,
      cargos_extra: typeof cargos === "number" ? redondear(cargos) : 0,
      notas,
    })
    .eq("id", id)
    .eq("estado", "en_renta")
    .select("id")
    .maybeSingle();
  if (error) return responder(mensajeError(error));
  if (!data) return responder("La renta cambió mientras la editabas (o no tienes permiso). Recarga la página.");

  revalidatePath("/rentas");
  revalidatePath(`/rentas/${id}`);
  revalidatePath("/vehiculos");
  redirect(`/rentas/${id}?aviso=devuelta`);
}

/** Abono o pago adicional. */
export async function agregarPago(id: string, previo: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const valores = {
    forma_pago_id: texto(formData.get("forma_pago_id"), 40),
    monto: texto(formData.get("monto"), 20),
    referencia: texto(formData.get("referencia"), 60),
  };
  const responder = vacio(previo, valores);

  const usuario = await usuarioQuePuede("crear");
  if (!usuario) return responder("No tienes permiso para registrar pagos.");
  if (!UUID.test(id)) return responder("Renta no encontrada.");

  const supabase = await crearClienteServidor();
  const { data: renta } = await supabase
    .from("rentas_resumen")
    .select("empresa_id, estado, total, pagado")
    .eq("id", id)
    .maybeSingle();
  if (!renta) return responder("Renta no encontrada.");
  if (renta.estado === "cancelada") return responder("La renta está cancelada.");

  const campos: Record<string, string> = {};
  if (!UUID.test(valores.forma_pago_id)) campos.forma_pago_id = "Elige la forma de pago.";
  const monto = numero(valores.monto);
  const saldo = redondear(Number(renta.total) - Number(renta.pagado));
  if (monto === null || monto === "invalido" || monto <= 0) campos.monto = "Escribe un monto mayor a cero.";
  else if (redondear(monto) > saldo) campos.monto = `El saldo pendiente es de ${saldo.toLocaleString("es-MX", { style: "currency", currency: "MXN" })}.`;
  if (Object.keys(campos).length) return responder("Revisa los campos marcados.", campos);

  const { error } = await supabase.from("pagos_renta").insert({
    empresa_id: renta.empresa_id,
    renta_id: id,
    forma_pago_id: valores.forma_pago_id,
    monto: redondear(monto as number),
    fecha: hoyMexico(),
    referencia: valores.referencia || null,
  });
  if (error) return responder(mensajeError(error));

  revalidatePath("/rentas");
  revalidatePath(`/rentas/${id}`);
  return { error: null, campos: {}, valores: {}, intento: previo.intento + 1, ok: "Pago registrado." };
}

/** Cancelar una renta reservada o en curso (solo gerente o administrador). */
export async function cancelarRenta(id: string): Promise<void> {
  const usuario = await usuarioQuePuede("borrar");
  if (!UUID.test(id)) redirect("/rentas");
  if (!usuario) redirect(`/rentas/${id}?aviso=sin-permiso`);

  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("rentas")
    .update({ estado: "cancelada" })
    .eq("id", id)
    .in("estado", ["reservada", "en_renta"])
    .select("id")
    .maybeSingle();

  revalidatePath("/rentas");
  revalidatePath(`/rentas/${id}`);
  revalidatePath("/vehiculos");
  redirect(`/rentas/${id}?aviso=${data ? "cancelada" : "no-guardado"}`);
}
