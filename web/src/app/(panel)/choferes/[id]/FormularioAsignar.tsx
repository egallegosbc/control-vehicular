"use client";

import { useActionState } from "react";
import type { EstadoAsignar } from "../acciones";

export type UnidadDisponible = { id: string; nombre: string; placa: string | null; choferActual: string | null };

const inicial: EstadoAsignar = { error: null, intento: 0 };

/** Selector "Asignar unidad" en la ficha del chofer. Avisa si la unidad ya tiene otro chofer. */
export function FormularioAsignar({ guardarAction, unidades, chofer }: {
  guardarAction: (previo: EstadoAsignar, formData: FormData) => Promise<EstadoAsignar>;
  unidades: UnidadDisponible[];
  chofer: string;
}) {
  const [estado, enviar, enviando] = useActionState(guardarAction, inicial);
  return (
    <form action={enviar} className="flex flex-wrap items-end gap-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <label className="min-w-64 flex-1">
        <span className="text-xs font-medium text-slate-600">Asignar unidad</span>
        <select name="vehiculo_id" defaultValue="" required
          className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100">
          <option value="" disabled>Elige una unidad…</option>
          {unidades.map((u) => (
            <option key={u.id} value={u.id}>
              {u.nombre}{u.placa ? ` · ${u.placa}` : ""}{u.choferActual ? ` (ahora: ${u.choferActual})` : " (sin chofer)"}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" disabled={enviando}
        onClick={(e) => {
          const select = e.currentTarget.form?.elements.namedItem("vehiculo_id") as HTMLSelectElement | null;
          const unidad = unidades.find((u) => u.id === select?.value);
          if (unidad?.choferActual
            && !window.confirm(`"${unidad.nombre}" ahora la maneja ${unidad.choferActual}. ¿Cambiarla a ${chofer}?`)) {
            e.preventDefault();
          }
        }}
        className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60">
        {enviando ? "Asignando…" : "Asignar"}
      </button>
      {estado.error && <p role="alert" className="w-full text-sm text-red-600">{estado.error}</p>}
    </form>
  );
}
