/**
 * Crédito fijo en la esquina inferior izquierda de todas las pantallas.
 * Requisito del producto: no se puede ocultar desde la configuración de la empresa.
 */
export function CreditoEESolutions() {
  return (
    <div
      className="pointer-events-none fixed bottom-3 left-3 z-50 select-none rounded-md bg-white/85 px-2.5 py-1 text-xs font-medium text-slate-600 shadow-sm ring-1 ring-slate-200 backdrop-blur dark:bg-slate-900/85 dark:text-slate-300 dark:ring-slate-700"
      aria-label="Creado por EE Solutions"
    >
      Creado por <span className="font-semibold text-slate-900 dark:text-white">EE Solutions</span>
    </div>
  );
}
