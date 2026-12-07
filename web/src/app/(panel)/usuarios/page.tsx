import type { Metadata } from "next";
import { EnConstruccion } from "@/components/EnConstruccion";
import { exigirModulo } from "@/lib/usuario-actual";

export const metadata: Metadata = { title: "Usuarios y roles" };

export default async function PaginaUsuarios() {
  await exigirModulo("usuarios");
  return (
    <EnConstruccion
      titulo="Usuarios y roles"
      descripcion="Acceso al sistema"
      incluye={[
        "Invitar usuarios y asignar rol",
        "Limitar usuarios a sucursales",
        "Desactivar accesos",
      ]}
    />
  );
}
