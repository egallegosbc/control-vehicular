import type { Metadata } from "next";
import { EnConstruccion } from "@/components/EnConstruccion";
import { exigirModulo } from "@/lib/usuario-actual";

export const metadata: Metadata = { title: "Clientes" };

export default async function PaginaClientes() {
  await exigirModulo("clientes");
  return (
    <EnConstruccion
      titulo="Clientes"
      descripcion="Expedientes y cobranza"
      incluye={[
        "Datos de contacto, identificación y licencia",
        "Datos fiscales (RFC, razón social, régimen, CP)",
        "Límite de crédito, saldo y lista negra",
      ]}
    />
  );
}
