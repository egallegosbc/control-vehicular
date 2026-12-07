import type { ReactNode } from "react";

/** Encabezado de página de módulo + aviso mientras el módulo se construye. */
export function EnConstruccion({
  titulo,
  descripcion,
  incluye,
  acciones,
}: {
  titulo: string;
  descripcion: string;
  incluye: string[];
  acciones?: ReactNode;
}) {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{titulo}</h1>
          <p className="text-sm text-slate-500">{descripcion}</p>
        </div>
        {acciones}
      </header>
      <section className="rounded-xl border border-dashed border-slate-300 bg-white p-6">
        <p className="text-sm font-semibold text-slate-700">Módulo en construcción (Fase 1)</p>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-600">
          {incluye.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
