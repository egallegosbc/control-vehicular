"use client";

import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";
import { NIVELES_GASOLINA, PUNTOS_REVISION, type Momento, type Revision } from "@/lib/inspecciones";
import { formatoKm } from "@/lib/vehiculos";
import type { EstadoFormulario } from "./acciones";

type Accion = (previo: EstadoFormulario, formData: FormData) => Promise<EstadoFormulario>;

const inicial: EstadoFormulario = { error: null, campos: {}, valores: {}, intento: 0 };

const claseCampo =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 aria-invalid:border-red-500";

export type UnidadOpcion = { id: string; nombre: string; kilometraje_actual: number };

export type ValoresInspeccion = {
  vehiculo_id?: string;
  kilometraje?: number | null;
  gasolina?: string | null;
  revision?: Revision;
  danos?: string | null;
};

type Props = {
  guardarAction: Accion;
  /** Unidades para elegir (alta general). Si viene `unidadFija`, no se elige. */
  unidades?: UnidadOpcion[];
  unidadFija?: UnidadOpcion;
  momento?: Momento;
  rentaId?: string;
  inspeccion?: ValoresInspeccion;
  /** Regreso de renta: el km no puede ser menor que el de salida. */
  kmMinimo?: number | null;
  textoGuardar: string;
  cancelarHref: string;
};

export function FormularioInspeccion(props: Props) {
  const [estado, enviar, enviando] = useActionState(props.guardarAction, inicial);
  return <Contenido key={estado.intento} {...props} estado={estado} enviar={enviar} enviando={enviando} />;
}

function Contenido({
  estado, enviar, enviando, unidades = [], unidadFija, momento = "general", rentaId, inspeccion, kmMinimo, textoGuardar, cancelarHref,
}: Props & { estado: EstadoFormulario; enviar: (formData: FormData) => void; enviando: boolean }) {
  // Lo último que escribió el usuario; si no, lo guardado.
  const v = (campo: string, guardado: unknown): string =>
    campo in estado.valores ? estado.valores[campo] : guardado === null || guardado === undefined ? "" : String(guardado);

  const [unidadId, setUnidadId] = useState(v("vehiculo_id", unidadFija?.id ?? inspeccion?.vehiculo_id));
  const unidad = unidadFija ?? unidades.find((u) => u.id === unidadId);
  const [revision, setRevision] = useState<Record<string, string>>(() =>
    Object.fromEntries(PUNTOS_REVISION.map((p) => [p.clave, v(`rev_${p.clave}`, inspeccion?.revision?.[p.clave] ?? "bien")])),
  );
  const hayMal = Object.values(revision).includes("mal");

  return (
    <form action={enviar} className="space-y-6" noValidate>
      {estado.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{estado.error}</p>}
      <input type="hidden" name="momento" value={momento} />
      <input type="hidden" name="renta_id" value={rentaId ?? ""} />

      <Seccion titulo="Unidad y tablero">
        {unidadFija ? (
          <div className="sm:col-span-2">
            <input type="hidden" name="vehiculo_id" value={unidadFija.id} />
            <p className="text-sm font-medium text-slate-700">Unidad</p>
            <p className="mt-1 text-sm text-slate-900">{unidadFija.nombre}</p>
          </div>
        ) : (
          <Campo etiqueta="Unidad *" error={estado.campos.vehiculo_id} ancho>
            <select name="vehiculo_id" value={unidadId} onChange={(e) => setUnidadId(e.target.value)}
              aria-invalid={!!estado.campos.vehiculo_id} className={claseCampo}>
              <option value="">Elige la unidad…</option>
              {unidades.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
            </select>
          </Campo>
        )}
        <Campo etiqueta="Kilometraje del tablero *" error={estado.campos.kilometraje}
          ayuda={kmMinimo != null
            ? `Debe ser al menos ${formatoKm.format(kmMinimo)} km (el de salida).`
            : unidad ? `Último registrado: ${formatoKm.format(unidad.kilometraje_actual)} km. Si es mayor, se actualiza en la unidad.` : undefined}>
          <input name="kilometraje" inputMode="decimal" defaultValue={v("kilometraje", inspeccion?.kilometraje)}
            aria-invalid={!!estado.campos.kilometraje} className={claseCampo} placeholder="Ej. 45200" />
        </Campo>
        <fieldset>
          <legend className="text-sm font-medium text-slate-700">Gasolina</legend>
          <div className="mt-1 flex flex-wrap gap-1">
            {NIVELES_GASOLINA.map((n) => (
              <label key={n.clave}
                className="cursor-pointer rounded-lg px-3 py-2 text-sm ring-1 ring-slate-300 has-checked:bg-slate-900 has-checked:text-white has-checked:ring-slate-900">
                <input type="radio" name="gasolina" value={n.clave} defaultChecked={v("gasolina", inspeccion?.gasolina) === n.clave}
                  className="sr-only" />
                {n.nombre}
              </label>
            ))}
          </div>
          {estado.campos.gasolina && <span className="mt-1 block text-xs text-red-600">{estado.campos.gasolina}</span>}
        </fieldset>
      </Seccion>

      <Seccion titulo="Revisión rápida" nota="Marca “Mal” lo que necesite atención; la inspección quedará con pendientes.">
        <div className="space-y-2 sm:col-span-2">
          {PUNTOS_REVISION.map((p) => (
            <div key={p.clave} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 last:border-0">
              <span className="text-sm text-slate-700">{p.nombre}</span>
              <div className="flex gap-1">
                {(["bien", "mal"] as const).map((valor) => (
                  <label key={valor}
                    className={`cursor-pointer rounded-lg px-4 py-1.5 text-sm font-medium ring-1 ring-slate-300 ${
                      valor === "bien" ? "has-checked:bg-emerald-600 has-checked:ring-emerald-600" : "has-checked:bg-red-600 has-checked:ring-red-600"
                    } has-checked:text-white`}>
                    <input type="radio" name={`rev_${p.clave}`} value={valor} className="sr-only"
                      checked={revision[p.clave] === valor}
                      onChange={() => setRevision((r) => ({ ...r, [p.clave]: valor }))} />
                    {valor === "bien" ? "Bien" : "Mal"}
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
        <Campo etiqueta={hayMal ? "Daños o pendientes *" : "Daños o pendientes"} error={estado.campos.danos} ancho
          ayuda="Golpes, rayones, piezas faltantes o lo que deba revisarse. Después podrás tomar la foto.">
          <textarea name="danos" rows={3} maxLength={2000} defaultValue={v("danos", inspeccion?.danos)}
            aria-invalid={!!estado.campos.danos} className={claseCampo} />
        </Campo>
      </Seccion>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={enviando}
          className="rounded-lg bg-red-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60">
          {enviando ? "Guardando…" : textoGuardar}
        </button>
        <Link href={cancelarHref} className="px-2 py-2 text-sm text-slate-500 hover:text-slate-900">Cancelar</Link>
      </div>
    </form>
  );
}

function Seccion({ titulo, nota, children }: { titulo: string; nota?: string; children: ReactNode }) {
  return (
    <fieldset className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <legend className="sr-only">{titulo}</legend>
      <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{titulo}</p>
      {nota && <p className="mt-1 text-xs text-slate-500">{nota}</p>}
      <div className="mt-3 grid gap-4 sm:grid-cols-2">{children}</div>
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
      {error ? <span className="mt-1 block text-xs text-red-600">{error}</span>
        : ayuda ? <span className="mt-1 block text-xs text-slate-500">{ayuda}</span> : null}
    </label>
  );
}
