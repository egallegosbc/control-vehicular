import type { Metadata } from "next";
import { EnConstruccion } from "@/components/EnConstruccion";
import { exigirModulo } from "@/lib/usuario-actual";

export const metadata: Metadata = { title: "Gastos y costos" };

export default async function PaginaGastos() {
  await exigirModulo("gastos");
  return (
    <EnConstruccion
      titulo="Gastos y costos"
      descripcion="Costos fijos y variables"
      incluye={[
        "Costos fijos y variables con periodicidad (única, mensual, anual)",
        "Conceptos, formas de pago y talleres configurables",
        "Comprobantes adjuntos y aprobación de gastos",
        "Importar y exportar Excel; totales del periodo",
      ]}
    />
  );
}
