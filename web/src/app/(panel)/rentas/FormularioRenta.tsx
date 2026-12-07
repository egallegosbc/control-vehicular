"use client";

import Link from "next/link";
import { useActionState, useMemo, useState, type ReactNode } from "react";
import { Plus, Search, Trash2, UserPlus, X } from "lucide-react";
import { formatoFecha, sumarDias } from "@/lib/fechas";
import { TASA_IVA, calcularImporte, diasDeRenta, type OpcionesRenta } from "@/lib/rentas";
import { rebasaLimite } from "@/lib/clientes";
import { formatoKm, formatoPesos } from "@/lib/vehiculos";
import { registrarRenta, type EstadoFormulario } from "./acciones";

const inicial: EstadoFormulario = { error: null, campos: {}, valores: {}, intento: 0 };

const claseCampo =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 aria-invalid:border-red-500";

const NOMBRE_ESTADO_UNIDAD: Record<string, string> = {
  activo: "Disponible",
  en_renta: "En renta",
  en_taller: "En taller",
  fuera_servicio: "Fuera de servicio",
};

type Pago = { forma: string; monto: string; referencia: string };

export function FormularioRenta({ opciones, hoy, vehiculoInicial, clienteInicial }: {
  opciones: OpcionesRenta;
  /** Hoy en México (AAAA-MM-DD), calculado en el servidor. */
  hoy: string;
  vehiculoInicial?: string;
  clienteInicial?: string;
}) {
  const [estado, enviar, enviando] = useActionState(registrarRenta, inicial);
  return (
    <Contenido key={estado.intento} estado={estado} enviar={enviar} enviando={enviando}
      opciones={opciones} hoy={hoy} vehiculoInicial={vehiculoInicial} clienteInicial={clienteInicial} />
  );
}

function Contenido({ estado, enviar, enviando, opciones, hoy, vehiculoInicial, clienteInicial }: {
  estado: EstadoFormulario;
  enviar: (formData: FormData) => void;
  enviando: boolean;
  opciones: OpcionesRenta;
  hoy: string;
  vehiculoInicial?: string;
  clienteInicial?: string;
}) {
  const v = estado.valores;
  const unidadDe = (id: string) => opciones.unidades.find((u) => u.id === id);

  const [vehiculoId, setVehiculoId] = useState(v.vehiculo_id ?? vehiculoInicial ?? "");
  const [inicio, setInicio] = useState(v.fecha_inicio ?? hoy);
  const [fin, setFin] = useState(v.fecha_fin ?? sumarDias(hoy, 1));
  const [tarifa, setTarifa] = useState(
    v.tarifa_diaria ?? (unidadDe(vehiculoInicial ?? "")?.tarifa_diaria?.toString() ?? ""),
  );
  const [aplicaIva, setAplicaIva] = useState(v.aplica_iva ? v.aplica_iva === "si" : true);
  const [pagos, setPagos] = useState<Pago[]>(() => {
    try {
      const guardados = JSON.parse(v.pagos ?? "[]") as Pago[];
      return guardados.length ? guardados : [{ forma: "", monto: "", referencia: "" }];
    } catch {
      return [{ forma: "", monto: "", referencia: "" }];
    }
  });

  // Cliente elegido (se levanta aquí para el aviso de crédito del resumen).
  const inicialCliente = opciones.clientes.find((c) => c.id === clienteInicial && !c.bloqueado)?.id ?? "";
  const [clienteId, setClienteId] = useState(v.cliente_id ?? inicialCliente);
  const [modoCliente, setModoCliente] = useState<"existente" | "nuevo">(
    v.cliente_modo === "nuevo" || opciones.clientes.length === 0 ? "nuevo" : "existente",
  );
  const cliente = modoCliente === "existente" ? opciones.clientes.find((c) => c.id === clienteId) : undefined;

  const unidad = unidadDe(vehiculoId);
  const fechasOk = Boolean(inicio && fin && fin >= inicio);
  const dias = fechasOk ? diasDeRenta(inicio, fin) : 0;
  const t = Number(tarifa.replace(/,/g, "")) || 0;
  const { subtotal, iva, total } = calcularImporte({ dias, tarifa: t, aplicaIva, tasaIva: TASA_IVA });
  const pagado = pagos.reduce((s, p) => s + (Number(p.monto.replace(/,/g, "")) || 0), 0);
  const saldo = Math.round((total - pagado) * 100) / 100;
  const saleHoy = inicio === hoy;
  const avisoCredito = cliente && rebasaLimite(cliente.limite_credito, cliente.por_cobrar, Math.max(saldo, 0));

  const elegirUnidad = (id: string) => {
    setVehiculoId(id);
    const tarifaUnidad = unidadDe(id)?.tarifa_diaria;
    if (tarifaUnidad !== null && tarifaUnidad !== undefined) setTarifa(String(tarifaUnidad));
  };

  const cambiarPago = (i: number, campo: keyof Pago, valor: string) =>
    setPagos((lista) => lista.map((p, j) => (j === i ? { ...p, [campo]: valor } : p)));

  return (
    <form action={enviar} className="grid gap-6 lg:grid-cols-[1fr_20rem]" noValidate>
      <div className="space-y-6">
        {estado.error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{estado.error}</p>
        )}

        <Seccion titulo="Unidad y fechas">
          <Campo etiqueta="Unidad *" error={estado.campos.vehiculo_id} ancho>
            <select name="vehiculo_id" value={vehiculoId} onChange={(e) => elegirUnidad(e.target.value)}
              className={claseCampo} aria-invalid={!!estado.campos.vehiculo_id}>
              <option value="">Elige una unidad…</option>
              {opciones.unidades.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nombre}{u.sucursal ? ` · ${u.sucursal}` : ""}{u.estado !== "activo" ? ` (${NOMBRE_ESTADO_UNIDAD[u.estado] ?? u.estado})` : ""}
                </option>
              ))}
            </select>
          </Campo>
          {unidad && unidad.estado !== "activo" && (
            <p className="text-xs text-amber-700 sm:col-span-2">
              Esta unidad está {NOMBRE_ESTADO_UNIDAD[unidad.estado]?.toLowerCase() ?? unidad.estado}: solo se puede
              reservar para fechas futuras en las que esté libre.
            </p>
          )}
          <Campo etiqueta="Salida *" error={estado.campos.fecha_inicio}>
            <input type="date" name="fecha_inicio" value={inicio} min={hoy}
              onChange={(e) => {
                setInicio(e.target.value);
                if (fin < e.target.value) setFin(sumarDias(e.target.value, 1));
              }}
              className={claseCampo} aria-invalid={!!estado.campos.fecha_inicio} />
          </Campo>
          <Campo etiqueta="Regreso *" error={estado.campos.fecha_fin}>
            <input type="date" name="fecha_fin" value={fin} min={inicio || hoy}
              onChange={(e) => setFin(e.target.value)}
              className={claseCampo} aria-invalid={!!estado.campos.fecha_fin} />
          </Campo>
          <Campo etiqueta="Destino" error={estado.campos.destino_id}>
            <select name="destino_id" defaultValue={v.destino_id ?? ""} className={claseCampo}>
              <option value="">Sin destino</option>
              {opciones.destinos.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
            </select>
          </Campo>
          <Campo etiqueta="Km de salida" error={estado.campos.km_salida}
            ayuda={unidad ? `Actual de la unidad: ${formatoKm.format(unidad.kilometraje_actual)} km` : undefined}>
            <input type="number" name="km_salida" inputMode="decimal" min={0} step="0.1"
              defaultValue={v.km_salida ?? ""} placeholder={unidad ? String(unidad.kilometraje_actual) : ""}
              className={claseCampo} aria-invalid={!!estado.campos.km_salida} />
          </Campo>
        </Seccion>

        <SeccionCliente opciones={opciones} estado={estado} modo={modoCliente} setModo={setModoCliente}
          clienteId={clienteId} setClienteId={setClienteId} />

        <Seccion titulo="Tarifa">
          <Campo etiqueta="Tarifa por día (MXN, sin IVA) *" error={estado.campos.tarifa_diaria}
            ayuda={unidad?.tarifa_diaria ? `Tarifa de la unidad: ${formatoPesos.format(unidad.tarifa_diaria)}` : undefined}>
            <input type="number" name="tarifa_diaria" inputMode="decimal" min={0} step="0.01" value={tarifa}
              onChange={(e) => setTarifa(e.target.value)}
              className={claseCampo} aria-invalid={!!estado.campos.tarifa_diaria} />
          </Campo>
          <Campo etiqueta="Depósito en garantía" error={estado.campos.deposito} ayuda="Se devuelve; no suma al total">
            <input type="number" name="deposito" inputMode="decimal" min={0} step="0.01"
              defaultValue={v.deposito ?? ""} className={claseCampo} aria-invalid={!!estado.campos.deposito} />
          </Campo>
          <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
            <input type="checkbox" name="aplica_iva" value="si" checked={aplicaIva}
              onChange={(e) => setAplicaIva(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-red-600" />
            Cobrar IVA ({TASA_IVA} %)
          </label>
        </Seccion>

        <fieldset className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <legend className="sr-only">Pagos</legend>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Pagos</p>
            <span className="text-xs text-slate-500">Puedes dividirlo en varias formas o dejar saldo pendiente</span>
          </div>
          <div className="space-y-2">
            {pagos.map((p, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-[1fr_9rem_1fr_auto]">
                <select name="pago_forma" value={p.forma} onChange={(e) => cambiarPago(i, "forma", e.target.value)}
                  aria-label={`Forma del pago ${i + 1}`} className={claseCampo.replace("mt-1 ", "")}>
                  <option value="">Forma de pago…</option>
                  {opciones.formasPago.map((f) => <option key={f.id} value={f.id}>{f.nombre}</option>)}
                </select>
                <input name="pago_monto" type="number" inputMode="decimal" min={0} step="0.01" placeholder="Monto"
                  value={p.monto} onChange={(e) => cambiarPago(i, "monto", e.target.value)}
                  aria-label={`Monto del pago ${i + 1}`} className={claseCampo.replace("mt-1 ", "")} />
                <input name="pago_referencia" placeholder="Referencia (opcional)" maxLength={60}
                  value={p.referencia} onChange={(e) => cambiarPago(i, "referencia", e.target.value)}
                  aria-label={`Referencia del pago ${i + 1}`} className={claseCampo.replace("mt-1 ", "")} />
                <button type="button" title="Quitar pago"
                  onClick={() => setPagos((l) => (l.length > 1 ? l.filter((_, j) => j !== i) : [{ forma: "", monto: "", referencia: "" }]))}
                  className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-red-600">
                  <Trash2 className="h-4 w-4" aria-hidden />
                  <span className="sr-only">Quitar pago</span>
                </button>
              </div>
            ))}
          </div>
          {estado.campos.pagos && <p className="mt-2 text-xs text-red-600">{estado.campos.pagos}</p>}
          {pagos.length < 10 && (
            <button type="button" onClick={() => setPagos((l) => [...l, { forma: "", monto: "", referencia: "" }])}
              className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-red-600 hover:text-red-700">
              <Plus className="h-4 w-4" aria-hidden /> Agregar otra forma de pago
            </button>
          )}
        </fieldset>

        <Seccion titulo="Notas" columnas={1}>
          <Campo etiqueta="Notas">
            <textarea name="notas" defaultValue={v.notas ?? ""} rows={3} maxLength={2000} className={claseCampo} />
          </Campo>
        </Seccion>
      </div>

      <aside className="lg:sticky lg:top-0 lg:self-start">
        <div className="space-y-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Resumen</p>
          <dl className="space-y-2 text-sm">
            <Linea etiqueta="Unidad" valor={unidad?.nombre ?? "—"} />
            <Linea etiqueta="Fechas" valor={fechasOk ? `${formatoFecha(inicio)} → ${formatoFecha(fin)}` : "—"} />
            <Linea etiqueta="Días" valor={dias ? String(dias) : "—"} />
            <Linea etiqueta="Subtotal" valor={formatoPesos.format(subtotal)} />
            <Linea etiqueta={aplicaIva ? `IVA ${TASA_IVA} %` : "IVA"} valor={formatoPesos.format(iva)} />
            <div className="border-t border-slate-200 pt-2">
              <Linea etiqueta="Total" valor={formatoPesos.format(total)} fuerte />
            </div>
            <Linea etiqueta="Pagado" valor={formatoPesos.format(pagado)} />
            <Linea etiqueta={saldo < 0 ? "Excedente" : "Saldo"} valor={formatoPesos.format(Math.abs(saldo))}
              color={saldo < 0 ? "text-red-600" : saldo > 0 ? "text-amber-700" : "text-emerald-700"} fuerte />
          </dl>
          {saldo < 0 && <p className="text-xs text-red-600">Los pagos superan el total.</p>}
          {avisoCredito && cliente && (
            <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Con esta renta, {cliente.nombre} deberá {formatoPesos.format(cliente.por_cobrar + Math.max(saldo, 0))} y
              rebasa su límite de crédito de {formatoPesos.format(cliente.limite_credito)}. Puedes guardar de todos modos.
            </p>
          )}
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            {saleHoy
              ? "Sale hoy: la unidad quedará “En renta” al guardar."
              : "Sale en una fecha futura: quedará como reservada hasta que se entregue."}
          </p>
          <div className="flex flex-col gap-2">
            <button type="submit" disabled={enviando}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60">
              {enviando ? "Guardando…" : saleHoy ? "Registrar y entregar" : "Registrar reservación"}
            </button>
            <Link href="/rentas" className="rounded-lg px-4 py-2 text-center text-sm font-medium text-slate-600 transition hover:bg-slate-100">
              Cancelar
            </Link>
          </div>
        </div>
      </aside>
    </form>
  );
}

/** Buscar cliente existente o darlo de alta ahí mismo. */
function SeccionCliente({ opciones, estado, modo, setModo, clienteId, setClienteId }: {
  opciones: OpcionesRenta;
  estado: EstadoFormulario;
  modo: "existente" | "nuevo";
  setModo: (m: "existente" | "nuevo") => void;
  clienteId: string;
  setClienteId: (id: string) => void;
}) {
  const v = estado.valores;
  const [busqueda, setBusqueda] = useState("");

  const elegido = opciones.clientes.find((c) => c.id === clienteId);
  const coincidencias = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return [];
    return opciones.clientes
      .filter((c) => c.nombre.toLowerCase().includes(q) || (c.telefono ?? "").includes(q))
      .slice(0, 8);
  }, [busqueda, opciones.clientes]);

  return (
    <fieldset className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <legend className="sr-only">Cliente</legend>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Cliente</p>
        {opciones.clientes.length > 0 && (
          <button type="button" onClick={() => setModo(modo === "nuevo" ? "existente" : "nuevo")}
            className="inline-flex items-center gap-1 text-sm font-semibold text-red-600 hover:text-red-700">
            {modo === "nuevo" ? <><Search className="h-4 w-4" aria-hidden /> Buscar existente</>
              : <><UserPlus className="h-4 w-4" aria-hidden /> Cliente nuevo</>}
          </button>
        )}
      </div>
      <input type="hidden" name="cliente_modo" value={modo} />

      {modo === "nuevo" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Nombre completo *" error={estado.campos.cliente_nombre} ancho>
            <input name="cliente_nombre" defaultValue={v.cliente_nombre ?? ""} maxLength={120}
              className={claseCampo} aria-invalid={!!estado.campos.cliente_nombre} />
          </Campo>
          <Campo etiqueta="Teléfono">
            <input name="cliente_telefono" type="tel" defaultValue={v.cliente_telefono ?? ""} maxLength={30} className={claseCampo} />
          </Campo>
          <Campo etiqueta="Identificación (INE / pasaporte)">
            <input name="cliente_identificacion" defaultValue={v.cliente_identificacion ?? ""} maxLength={40} className={claseCampo} />
          </Campo>
          <p className="text-xs text-slate-500 sm:col-span-2">
            Los datos fiscales y demás detalles se completan después en el módulo de Clientes.
          </p>
        </div>
      ) : (
        <div>
          <input type="hidden" name="cliente_id" value={clienteId} />
          {elegido ? (
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
              <div>
                <p className="text-sm font-medium text-slate-900">{elegido.nombre}</p>
                {elegido.telefono && <p className="text-xs text-slate-500">{elegido.telefono}</p>}
                {elegido.por_cobrar > 0 && (
                  <p className="text-xs text-amber-700">Saldo pendiente: {formatoPesos.format(elegido.por_cobrar)}</p>
                )}
              </div>
              <button type="button" onClick={() => setClienteId("")} title="Cambiar cliente"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700">
                <X className="h-4 w-4" aria-hidden />
                <span className="sr-only">Cambiar cliente</span>
              </button>
            </div>
          ) : (
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
              <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar por nombre o teléfono"
                aria-label="Buscar cliente" aria-invalid={!!estado.campos.cliente_id}
                className={`${claseCampo.replace("mt-1 ", "")} pl-9`} />
              {coincidencias.length > 0 && (
                <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg bg-white shadow-lg ring-1 ring-slate-200">
                  {coincidencias.map((c) => (
                    <li key={c.id}>
                      <button type="button" disabled={c.bloqueado}
                        onClick={() => { setClienteId(c.id); setBusqueda(""); }}
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60">
                        <span>{c.nombre}{c.telefono ? <span className="text-slate-500"> · {c.telefono}</span> : null}</span>
                        {c.bloqueado && <span className="text-xs font-medium text-red-600">Lista negra</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {busqueda.trim() && coincidencias.length === 0 && (
                <p className="mt-2 text-xs text-slate-500">
                  Sin coincidencias.{" "}
                  <button type="button" onClick={() => setModo("nuevo")} className="font-semibold text-red-600 hover:text-red-700">
                    Darlo de alta
                  </button>
                </p>
              )}
            </div>
          )}
          {estado.campos.cliente_id && <p className="mt-1 text-xs text-red-600">{estado.campos.cliente_id}</p>}
        </div>
      )}
    </fieldset>
  );
}

function Seccion({ titulo, columnas = 2, children }: { titulo: string; columnas?: 1 | 2; children: ReactNode }) {
  return (
    <fieldset className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <legend className="sr-only">{titulo}</legend>
      <p className="mb-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">{titulo}</p>
      <div className={columnas === 2 ? "grid gap-4 sm:grid-cols-2" : "grid gap-4"}>{children}</div>
    </fieldset>
  );
}

function Campo({ etiqueta, error, ayuda, ancho, children }: {
  etiqueta: string; error?: string; ayuda?: string; ancho?: boolean; children: ReactNode;
}) {
  return (
    <label className={`block ${ancho ? "sm:col-span-2" : ""}`}>
      <span className="text-sm font-medium text-slate-700">{etiqueta}</span>
      {children}
      {error ? (
        <span className="mt-1 block text-xs text-red-600">{error}</span>
      ) : ayuda ? (
        <span className="mt-1 block text-xs text-slate-500">{ayuda}</span>
      ) : null}
    </label>
  );
}

function Linea({ etiqueta, valor, fuerte, color }: { etiqueta: string; valor: string; fuerte?: boolean; color?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-slate-500">{etiqueta}</dt>
      <dd className={`text-right tabular-nums ${fuerte ? "font-semibold" : ""} ${color ?? "text-slate-900"}`}>{valor}</dd>
    </div>
  );
}
