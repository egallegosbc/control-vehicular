import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { sucursalesDelUsuario } from "@/lib/choferes-servidor";
import { puede } from "@/lib/permisos";
import { exigirModulo } from "@/lib/usuario-actual";
import { crearChofer } from "../acciones";
import { FormularioChofer } from "../FormularioChofer";

export const metadata: Metadata = { title: "Nuevo chofer" };

export default async function PaginaNuevoChofer() {
  const usuario = await exigirModulo("choferes");
  if (!puede(usuario.rol, "choferes", "crear")) redirect("/choferes");
  const sucursales = await sucursalesDelUsuario(usuario);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <Link href="/choferes" className="text-sm text-slate-500 hover:text-slate-900">← Choferes</Link>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Nuevo chofer</h1>
        <p className="text-sm text-slate-500">Los campos con * son obligatorios.</p>
      </header>
      {usuario.empresa ? (
        <FormularioChofer guardarAction={crearChofer} sucursales={sucursales}
          sucursalObligatoria={usuario.sucursalesPermitidas.length > 0} cancelarHref="/choferes" />
      ) : (
        <p role="alert" className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Tu usuario no pertenece a una empresa. Entra con un usuario de la empresa para dar de alta choferes.
        </p>
      )}
    </div>
  );
}
