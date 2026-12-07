import { COLOR_ESTADO_RENTA, NOMBRE_ESTADO_RENTA, type EstadoRenta } from "@/lib/rentas";

/** Píldora de color con el estado de una renta. */
export function EtiquetaRenta({ estado }: { estado: EstadoRenta }) {
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${COLOR_ESTADO_RENTA[estado]}`}>
      {NOMBRE_ESTADO_RENTA[estado]}
    </span>
  );
}
