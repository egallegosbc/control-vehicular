"use client";

import Link from "next/link";
import { useActionState, type ReactNode } from "react";
import {
  ESTADOS_EDITABLES,
  NOMBRE_ESTADO,
  type OpcionesVehiculo,
  type Vehiculo,
} from "@/lib/vehiculos";
import type { EstadoFormulario } from "./acciones";

type Accion = (previo: EstadoFormulario, formData: FormData) => Promise<EstadoFormulario>;

const inicial: EstadoFormulario = { error: null, campos: {}, valores: {}, intento: 0 };

const claseCampo =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 aria-invalid:border-red-500";

export function FormularioVehiculo({
  guardarAction,
  opciones,
  vehiculo,
  cancelarHref,
}: {
  guardarAction: Accion;
  opciones: OpcionesVehiculo;
  vehiculo?: Vehiculo;
  cancelarHref: string;
}) {
  const [estado, enviar, enviando] = useActionState(guardarAction, inicial);

  // Valor a mostrar: lo último que escribió el usuario, si no, lo guardado.
  const v = (campo: keyof Vehiculo): string => {
    if (campo in estado.valores) return estado.valores[campo];
    const guardado = vehiculo?.[campo];
    return guardado === null || guardado === undefined ? "" : String(guardado);
  };

  const estadoFijo = vehiculo && (vehiculo.estado === "en_renta" || vehiculo.estado === "baja");

  return (
    <form key={estado.intento} action={enviar} className="space-y-6" noValidate>
      {estado.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {estado.error}
        </p>
      )}

      <Seccion titulo="Identificación">
        <Campo etiqueta="Nombre interno *" error={estado.campos.nombre} ayuda="Ej. Camioneta-01">
          <input name="nombre" defaultValue={v("nombre")} required maxLength={60} className={claseCampo}
            aria-invalid={!!estado.campos.nombre} />
        </Campo>
        <Campo etiqueta="Tipo de unidad" error={estado.campos.tipo_id}>
          <select name="tipo_id" defaultValue={v("tipo_id")} className={claseCampo}>
            <option value="">Sin tipo</option>
            {opciones.tipos.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Placa" error={estado.campos.placa}>
          <input name="placa" defaultValue={v("placa")} maxLength={15} className={`${claseCampo} uppercase`} />
        </Campo>
        <Campo etiqueta="VIN (número de serie)" error={estado.campos.vin}>
          <input name="vin" defaultValue={v("vin")} maxLength={17} className={`${claseCampo} uppercase`}
            aria-invalid={!!estado.campos.vin} />
        </Campo>
      </Seccion>

      <Seccion titulo="Características">
        <Campo etiqueta="Marca">
          <input name="marca" defaultValue={v("marca")} maxLength={60} className={claseCampo} />
        </Campo>
        <Campo etiqueta="Modelo">
          <input name="modelo" defaultValue={v("modelo")} maxLength={60} className={claseCampo} />
        </Campo>
        <Campo etiqueta="Año" error={estado.campos.anio}>
          <input name="anio" type="number" inputMode="numeric" min={1950} max={2100} defaultValue={v("anio")}
            className={claseCampo} aria-invalid={!!estado.campos.anio} />
        </Campo>
        <Campo etiqueta="Color">
          <input name="color" defaultValue={v("color")} maxLength={30} className={claseCampo} />
        </Campo>
      </Seccion>

      <Seccion titulo="Operación">
        <Campo etiqueta="Kilometraje actual" error={estado.campos.kilometraje_actual}>
          <input name="kilometraje_actual" type="number" inputMode="decimal" min={0} step="0.1"
            defaultValue={v("kilometraje_actual") || "0"} className={claseCampo}
            aria-invalid={!!estado.campos.kilometraje_actual} />
        </Campo>
        <Campo etiqueta="Tarifa diaria (MXN, sin IVA)" error={estado.campos.tarifa_diaria} ayuda="Para el módulo de rentas">
          <input name="tarifa_diaria" type="number" inputMode="decimal" min={0} step="0.01"
            defaultValue={v("tarifa_diaria")} className={claseCampo}
            aria-invalid={!!estado.campos.tarifa_diaria} />
        </Campo>
        <Campo etiqueta="Estado" error={estado.campos.estado}
          ayuda={estadoFijo ? "Se cambia desde Rentas o con el botón de baja/reactivar" : undefined}>
          {estadoFijo ? (
            <input value={NOMBRE_ESTADO[vehiculo.estado]} disabled className={`${claseCampo} bg-slate-50`} />
          ) : (
            <select name="estado" defaultValue={v("estado") || "activo"} className={claseCampo}>
              {ESTADOS_EDITABLES.map((e) => <option key={e} value={e}>{NOMBRE_ESTADO[e]}</option>)}
            </select>
          )}
        </Campo>
        <Campo etiqueta="Sucursal" error={estado.campos.sucursal_id}>
          <select name="sucursal_id" defaultValue={v("sucursal_id")} className={claseCampo}
            aria-invalid={!!estado.campos.sucursal_id}>
            <option value="">Sin sucursal</option>
            {opciones.sucursales.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Chofer asignado" error={estado.campos.chofer_id}>
          <select name="chofer_id" defaultValue={v("chofer_id")} className={claseCampo}>
            <option value="">Sin chofer</option>
            {opciones.choferes.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
          </select>
        </Campo>
      </Seccion>

      <Seccion titulo="Notas" columnas={1}>
        <Campo etiqueta="Notas">
          <textarea name="notas" defaultValue={v("notas")} rows={3} maxLength={2000} className={claseCampo} />
        </Campo>
      </Seccion>

      <div className="flex justify-end gap-3">
        <Link href={cancelarHref}
          className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100">
          Cancelar
        </Link>
        <button type="submit" disabled={enviando}
          className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60">
          {enviando ? "Guardando…" : "Guardar"}
        </button>
      </div>
    </form>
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

function Campo({ etiqueta, error, ayuda, children }: {
  etiqueta: string; error?: string; ayuda?: string; children: ReactNode;
}) {
  return (
    <label className="block">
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
