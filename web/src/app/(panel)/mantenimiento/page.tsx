import type { Metadata } from "next";
import { EnConstruccion } from "@/components/EnConstruccion";
import { exigirModulo } from "@/lib/usuario-actual";

export const metadata: Metadata = { title: "Mantenimiento" };

export default async function PaginaMantenimiento() {
  await exigirModulo("mantenimiento");
  return (
    <EnConstruccion
      titulo="Mantenimiento"
      descripcion="Preventivo y correctivo"
      incluye={[
        "Planes preventivos por kilómetros o por días",
        "Órdenes de servicio con taller, costo y estado",
        "Historial por unidad",
      ]}
    />
  );
}
