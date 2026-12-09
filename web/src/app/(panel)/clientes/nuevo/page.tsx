import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { puede } from "@/lib/permisos";
import { exigirModulo } from "@/lib/usuario-actual";
import { crearCliente } from "../acciones";
import { FormularioCliente } from "../FormularioCliente";

export const metadata: Metadata = { title: "Nuevo cliente" };

export default async function PaginaNuevoCliente() {
  const usuario = await exigirModulo("clientes");
  if (!puede(usuario.rol, "clientes", "crear")) redirect("/clientes");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <Link href="/clientes" className="text-sm text-slate-500 hover:text-slate-900">← Clientes</Link>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Nuevo cliente</h1>
        <p className="text-sm text-slate-500">Los campos con * son obligatorios.</p>
      </header>
      {usuario.empresa ? (
        <FormularioCliente guardarAction={crearCliente} cancelarHref="/clientes" />
      ) : (
        <p role="alert" className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Tu usuario no pertenece a una empresa. Entra con un usuario de la empresa para dar de alta clientes.
        </p>
      )}
    </div>
  );
}
