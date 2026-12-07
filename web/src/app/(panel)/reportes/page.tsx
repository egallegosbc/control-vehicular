import type { Metadata } from "next";
import { EnConstruccion } from "@/components/EnConstruccion";
import { exigirModulo } from "@/lib/usuario-actual";

export const metadata: Metadata = { title: "Reportes y KPIs" };

export default async function PaginaReportes() {
  await exigirModulo("reportes");
  return (
    <EnConstruccion
      titulo="Reportes y KPIs"
      descripcion="Indicadores y análisis"
      incluye={[
        "Ingresos, costos y utilidad por periodo, con margen",
        "Utilización y ocupación de la flota por tipo y por unidad",
        "Costo por km, rendimiento de combustible y rentabilidad por unidad",
        "Top clientes y unidades, ingresos y costos por método de pago",
        "Exportar a Excel y PDF",
      ]}
    />
  );
}
