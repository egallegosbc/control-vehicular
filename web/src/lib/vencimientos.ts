/** Semáforo de vencimiento para documentos (y lo que venga: verificaciones, planes…). */

export type EstadoVencimiento = "vigente" | "por_vencer" | "vencido" | "sin_fecha";

export const NOMBRE_VENCIMIENTO: Record<EstadoVencimiento, string> = {
  vigente: "Vigente",
  por_vencer: "Por vencer",
  vencido: "Vencido",
  sin_fecha: "Sin fecha",
};

export const COLOR_VENCIMIENTO: Record<EstadoVencimiento, string> = {
  vigente: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  por_vencer: "bg-amber-50 text-amber-800 ring-amber-200",
  vencido: "bg-red-50 text-red-700 ring-red-200",
  sin_fecha: "bg-slate-100 text-slate-600 ring-slate-200",
};

/** "Vence en 12 días", "Venció hace 3 días", "Vence hoy". */
export function textoDias(dias: number | null): string {
  if (dias === null) return "Sin fecha de vencimiento";
  if (dias === 0) return "Vence hoy";
  if (dias === 1) return "Vence mañana";
  if (dias > 0) return `Vence en ${dias.toLocaleString("es-MX")} días`;
  return dias === -1 ? "Venció ayer" : `Venció hace ${(-dias).toLocaleString("es-MX")} días`;
}
