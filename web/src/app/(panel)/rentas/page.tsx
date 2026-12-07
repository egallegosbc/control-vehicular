import type { Metadata } from "next";
import { EnConstruccion } from "@/components/EnConstruccion";
import { exigirModulo } from "@/lib/usuario-actual";

export const metadata: Metadata = { title: "Rentas" };

export default async function PaginaRentas() {
  await exigirModulo("rentas");
  return (
    <EnConstruccion
      titulo="Rentas"
      descripcion="Contratos, entregas y cobros"
      incluye={[
        "Registro de renta: unidad, cliente, destino, fechas, tarifa e IVA",
        "Bloqueo de doble renta de la misma unidad en fechas cruzadas",
        "Pago dividido entre varios métodos y abonos",
        "Kilometraje de salida y regreso, depósito y cargos extra",
        "Tabla con filtros, calendario de disponibilidad, importar y exportar Excel",
      ]}
    />
  );
}
