import { COLOR_ESTADO, NOMBRE_ESTADO, type EstadoVehiculo } from "@/lib/vehiculos";

/** Píldora de color con el estado de una unidad. */
export function EtiquetaEstado({ estado }: { estado: EstadoVehiculo }) {
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${COLOR_ESTADO[estado]}`}>
      {NOMBRE_ESTADO[estado]}
    </span>
  );
}
