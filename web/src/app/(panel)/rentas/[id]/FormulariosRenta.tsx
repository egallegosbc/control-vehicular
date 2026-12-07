"use client";

import { useActionState, type ReactNode } from "react";
import type { Opcion } from "@/lib/vehiculos";
import { formatoPesos } from "@/lib/vehiculos";
import type { EstadoFormulario } from "../acciones";

type Accion = (previo: EstadoFormulario, formData: FormData) => Promise<EstadoFormulario>;

const inicial: EstadoFormulario = { error: null, campos: {}, valores: {}, intento: 0 };

const claseCampo =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 aria-invalid:border-red-500";
const claseBoton =
  "rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60";

/** Reservada → en renta. */
export function FormularioEntrega({ guardarAction, kmActual }: { guardarAction: Accion; kmActual: number }) {
  const [estado, enviar, enviando] = useActionState(guardarAction, inicial);
  return (
    <form key={estado.intento} action={enviar} className="space-y-3" noValidate>
      <Mensajes estado={estado} />
      <Campo etiqueta="Km de salida" error={estado.campos.km_salida} ayuda="Si lo dejas vacío se usa el de la unidad">
        <input type="number" name="km_salida" inputMode="decimal" min={0} step="0.1"
          defaultValue={estado.valores.km_salida ?? ""} placeholder={String(kmActual)}
          className={claseCampo} aria-invalid={!!estado.campos.km_salida} />
      </Campo>
      <button type="submit" disabled={enviando} className={claseBoton}>
        {enviando ? "Guardando…" : "Entregar unidad"}
      </button>
    </form>
  );
}

/** En renta → devuelta. */
export function FormularioDevolucion({ guardarAction, hoy, kmSalida, fechaInicio }: {
  guardarAction: Accion;
  hoy: string;
  kmSalida: number | null;
  fechaInicio: string;
}) {
  const [estado, enviar, enviando] = useActionState(guardarAction, inicial);
  const v = estado.valores;
  return (
    <form key={estado.intento} action={enviar} className="space-y-3" noValidate>
      <Mensajes estado={estado} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Km de regreso *" error={estado.campos.km_regreso}
          ayuda={kmSalida !== null ? `Salió con ${kmSalida.toLocaleString("es-MX")} km` : undefined}>
          <input type="number" name="km_regreso" inputMode="decimal" min={kmSalida ?? 0} step="0.1"
            defaultValue={v.km_regreso ?? ""} required className={claseCampo} aria-invalid={!!estado.campos.km_regreso} />
        </Campo>
        <Campo etiqueta="Fecha de regreso real *" error={estado.campos.fecha_regreso}
          ayuda="Si cambia, se recalculan los días y el total">
          <input type="date" name="fecha_regreso" min={fechaInicio} max={hoy} defaultValue={v.fecha_regreso ?? hoy}
            className={claseCampo} aria-invalid={!!estado.campos.fecha_regreso} />
        </Campo>
        <Campo etiqueta="Cargos extra (MXN, sin IVA)" error={estado.campos.cargos_extra}
          ayuda="Combustible faltante, limpieza, daños…">
          <input type="number" name="cargos_extra" inputMode="decimal" min={0} step="0.01"
            defaultValue={v.cargos_extra ?? ""} className={claseCampo} aria-invalid={!!estado.campos.cargos_extra} />
        </Campo>
        <Campo etiqueta="Notas de la devolución">
          <input name="notas" defaultValue={v.notas ?? ""} maxLength={2000} className={claseCampo} />
        </Campo>
      </div>
      <button type="submit" disabled={enviando} className={claseBoton}>
        {enviando ? "Guardando…" : "Registrar devolución"}
      </button>
    </form>
  );
}

/** Abono o pago adicional. */
export function FormularioPago({ guardarAction, formasPago, saldo }: { guardarAction: Accion; formasPago: Opcion[]; saldo: number }) {
  const [estado, enviar, enviando] = useActionState(guardarAction, inicial);
  const v = estado.valores;
  return (
    <form key={estado.intento} action={enviar} className="space-y-3" noValidate>
      <Mensajes estado={estado} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Campo etiqueta="Forma de pago *" error={estado.campos.forma_pago_id}>
          <select name="forma_pago_id" defaultValue={v.forma_pago_id ?? ""} className={claseCampo}
            aria-invalid={!!estado.campos.forma_pago_id}>
            <option value="">Elige…</option>
            {formasPago.map((f) => <option key={f.id} value={f.id}>{f.nombre}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Monto *" error={estado.campos.monto} ayuda={`Saldo: ${formatoPesos.format(saldo)}`}>
          <input type="number" name="monto" inputMode="decimal" min={0} max={saldo} step="0.01"
            defaultValue={v.monto ?? ""} className={claseCampo} aria-invalid={!!estado.campos.monto} />
        </Campo>
        <Campo etiqueta="Referencia">
          <input name="referencia" defaultValue={v.referencia ?? ""} maxLength={60} className={claseCampo} />
        </Campo>
      </div>
      <button type="submit" disabled={enviando} className={claseBoton}>
        {enviando ? "Guardando…" : "Registrar pago"}
      </button>
    </form>
  );
}

function Mensajes({ estado }: { estado: EstadoFormulario }) {
  if (estado.error) return <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{estado.error}</p>;
  if (estado.ok) return <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{estado.ok}</p>;
  return null;
}

function Campo({ etiqueta, error, ayuda, children }: { etiqueta: string; error?: string; ayuda?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-700">{etiqueta}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-red-600">{error}</span>
        : ayuda ? <span className="mt-1 block text-xs text-slate-500">{ayuda}</span> : null}
    </label>
  );
}
