import type { Metadata } from "next";
import { EnConstruccion } from "@/components/EnConstruccion";
import { exigirModulo } from "@/lib/usuario-actual";

export const metadata: Metadata = { title: "Bitácora" };

export default async function PaginaBitacora() {
  await exigirModulo("bitacora");
  return (
    <EnConstruccion
      titulo="Bitácora"
      descripcion="Quién cambió qué"
      incluye={[
        "Registro automático de altas, cambios y bajas con usuario, fecha y valores anteriores",
        "Filtros por módulo, usuario y fecha",
      ]}
    />
  );
}
