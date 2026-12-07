import type { Metadata } from "next";
import { EnConstruccion } from "@/components/EnConstruccion";
import { exigirModulo } from "@/lib/usuario-actual";

export const metadata: Metadata = { title: "Combustible" };

export default async function PaginaCombustible() {
  await exigirModulo("combustible");
  return (
    <EnConstruccion
      titulo="Combustible"
      descripcion="Cargas y rendimiento"
      incluye={[
        "Registro de cargas: litros, monto, kilometraje, estación y ticket",
        "Rendimiento km/l por unidad",
        "Detección de cargas fuera de lo normal",
      ]}
    />
  );
}
