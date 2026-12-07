"use client";

import { useActionState, useState } from "react";
import { ShieldBan } from "lucide-react";
import type { EstadoFormulario } from "../acciones";

type Accion = (previo: EstadoFormulario, formData: FormData) => Promise<EstadoFormulario>;

const inicial: EstadoFormulario = { error: null, campos: {}, valores: {}, intento: 0 };

/** Botón "Bloquear" que abre un pequeño formulario para escribir el motivo. */
export function FormularioBloqueo({ guardarAction }: { guardarAction: Accion }) {
  const [estado, enviar, enviando] = useActionState(guardarAction, inicial);
  const [abierto, setAbierto] = useState(false);

  if (!abierto && !estado.error) {
    return (
      <button type="button" onClick={() => setAbierto(true)}
        className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-red-600 ring-1 ring-red-200 transition hover:bg-red-50">
        <ShieldBan className="h-4 w-4" aria-hidden />
        Poner en lista negra
      </button>
    );
  }

  return (
    <form key={estado.intento} action={enviar} noValidate
      className="w-full max-w-md space-y-2 rounded-xl bg-white p-4 shadow-sm ring-1 ring-red-200">
      <label className="block">
        <span className="text-sm font-medium text-slate-700">Motivo del bloqueo *</span>
        <textarea name="motivo" rows={2} maxLength={500} defaultValue={estado.valores.motivo ?? ""} autoFocus
          placeholder="Ej. Dejó dos rentas sin pagar"
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100" />
        {(estado.campos.motivo || estado.error) && (
          <span className="mt-1 block text-xs text-red-600">{estado.campos.motivo ?? estado.error}</span>
        )}
      </label>
      <p className="text-xs text-slate-500">El cliente no podrá rentar mientras esté en la lista negra.</p>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setAbierto(false)}
          className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100">
          Cancelar
        </button>
        <button type="submit" disabled={enviando}
          className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60">
          {enviando ? "Guardando…" : "Bloquear"}
        </button>
      </div>
    </form>
  );
}
