import { estadoInspeccion, type InspeccionResumen } from "@/lib/inspecciones";

/** Faltan fotos · Con pendientes · Sin novedad. */
export function EtiquetaInspeccion({ inspeccion }: { inspeccion: Pick<InspeccionResumen, "obligatorias" | "con_pendientes"> }) {
  const { texto, color } = estadoInspeccion(inspeccion);
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ${color}`}>
      {texto}
    </span>
  );
}
