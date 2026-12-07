import type { Metadata } from "next";
import { EnConstruccion } from "@/components/EnConstruccion";
import { exigirModulo } from "@/lib/usuario-actual";

export const metadata: Metadata = { title: "Choferes" };

export default async function PaginaChoferes() {
  await exigirModulo("choferes");
  return (
    <EnConstruccion
      titulo="Choferes"
      descripcion="Expediente de operadores"
      incluye={[
        "Datos personales, contacto de emergencia y sucursal",
        "Licencia: número, tipo y vencimiento con alerta",
        "Unidades asignadas e historial",
      ]}
    />
  );
}
