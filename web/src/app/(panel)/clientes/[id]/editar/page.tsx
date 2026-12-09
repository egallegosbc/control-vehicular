import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { cargarCliente } from "@/lib/clientes-servidor";
import { puede } from "@/lib/permisos";
import { exigirModulo } from "@/lib/usuario-actual";
import { actualizarCliente } from "../../acciones";
import { FormularioCliente } from "../../FormularioCliente";

export const metadata: Metadata = { title: "Editar cliente" };

export default async function PaginaEditarCliente({ params }: PageProps<"/clientes/[id]/editar">) {
  const usuario = await exigirModulo("clientes");
  const { id } = await params;
  if (!puede(usuario.rol, "clientes", "editar")) redirect(`/clientes/${id}`);

  const cliente = await cargarCliente(id);
  if (!cliente) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <Link href={`/clientes/${id}`} className="text-sm text-slate-500 hover:text-slate-900">← {cliente.nombre}</Link>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Editar cliente</h1>
        <p className="text-sm text-slate-500">Los campos con * son obligatorios.</p>
      </header>
      <FormularioCliente guardarAction={actualizarCliente.bind(null, id)} cliente={cliente} cancelarHref={`/clientes/${id}`} />
    </div>
  );
}
