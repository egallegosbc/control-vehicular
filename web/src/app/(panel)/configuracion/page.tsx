import type { Metadata } from "next";
import { EnConstruccion } from "@/components/EnConstruccion";
import { exigirModulo } from "@/lib/usuario-actual";

export const metadata: Metadata = { title: "Configuración" };

export default async function PaginaConfiguracion() {
  await exigirModulo("configuracion");
  return (
    <EnConstruccion
      titulo="Configuración"
      descripcion="Datos de la empresa"
      incluye={[
        "Datos de la empresa y sucursales",
        "Catálogos: tipos de unidad, formas de pago, talleres, destinos, conceptos de gasto, tipos de documento",
        "Módulos activos (por ejemplo, Rentas)",
      ]}
    />
  );
}
