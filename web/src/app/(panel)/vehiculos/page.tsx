import type { Metadata } from "next";
import { EnConstruccion } from "@/components/EnConstruccion";
import { exigirModulo } from "@/lib/usuario-actual";

export const metadata: Metadata = { title: "Vehículos" };

export default async function PaginaVehiculos() {
  await exigirModulo("vehiculos");
  return (
    <EnConstruccion
      titulo="Vehículos"
      descripcion="Expediente de cada unidad"
      incluye={[
        "Alta de unidad: nombre interno, tipo, marca, modelo, año, placa, VIN, color y fotos",
        "Kilometraje, estado (activo, en renta, en taller, fuera de servicio, baja) y sucursal",
        "Asignación a chofer y tarifa diaria para rentas",
        "Historial de combustible, mantenimiento, gastos y rentas por unidad",
      ]}
    />
  );
}
