import { COLOR_ESTADO_LICENCIA, NOMBRE_ESTADO_LICENCIA, type EstadoLicencia } from "@/lib/choferes";

/** Semáforo de la licencia: verde vigente, ámbar por vencer, rojo vencida. */
export function EtiquetaLicencia({ estado }: { estado: EstadoLicencia }) {
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${COLOR_ESTADO_LICENCIA[estado]}`}>
      {NOMBRE_ESTADO_LICENCIA[estado]}
    </span>
  );
}
