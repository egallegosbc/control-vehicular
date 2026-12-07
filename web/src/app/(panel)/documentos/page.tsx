import type { Metadata } from "next";
import { EnConstruccion } from "@/components/EnConstruccion";
import { exigirModulo } from "@/lib/usuario-actual";

export const metadata: Metadata = { title: "Documentos y seguros" };

export default async function PaginaDocumentos() {
  await exigirModulo("documentos");
  return (
    <EnConstruccion
      titulo="Documentos y seguros"
      descripcion="Pólizas, permisos y vencimientos"
      incluye={[
        "Pólizas de seguro, tarjeta de circulación, tenencia, verificación y permisos",
        "Archivos adjuntos por unidad o chofer",
        "Alertas antes del vencimiento (por defecto 30 días)",
      ]}
    />
  );
}
