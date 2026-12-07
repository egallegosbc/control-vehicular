/**
 * Esqueleto que se muestra en el área de contenido mientras carga cualquier
 * módulo del panel. El menú lateral queda visible, así que cambiar de módulo
 * se siente inmediato. Debe ser fijo: sin hora, sin datos y sin aleatorios.
 */
export default function CargandoModulo() {
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">Cargando…</span>
      <div className="space-y-2">
        <div className="h-7 w-48 rounded-md bg-slate-200" />
        <div className="h-4 w-72 rounded-md bg-slate-100" />
      </div>
      <div className="h-20 rounded-xl bg-white shadow-sm ring-1 ring-slate-200" />
      <div className="space-y-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-5 rounded bg-slate-100" />
        ))}
      </div>
    </div>
  );
}
