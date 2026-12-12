import { COLOR_VENCIMIENTO, NOMBRE_VENCIMIENTO, type EstadoVencimiento } from "@/lib/vencimientos";

/** Semáforo: verde vigente, ámbar por vencer, rojo vencido. "Histórico" si ya se renovó. */
export function EtiquetaVencimiento({ estado, historico }: { estado: EstadoVencimiento; historico?: boolean }) {
  if (historico) {
    return (
      <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200 ring-inset">
        Histórico
      </span>
    );
  }
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${COLOR_VENCIMIENTO[estado]}`}>
      {NOMBRE_VENCIMIENTO[estado]}
    </span>
  );
}
