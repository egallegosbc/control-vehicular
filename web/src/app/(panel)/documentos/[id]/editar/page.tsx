import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { tituloDocumento } from "@/lib/documentos";
import { cargarDocumento, cargarOpcionesDocumento } from "@/lib/documentos-servidor";
import { puede } from "@/lib/permisos";
import { exigirModulo } from "@/lib/usuario-actual";
import { actualizarDocumento } from "../../acciones";
import { FormularioDocumento } from "../../FormularioDocumento";

export const metadata: Metadata = { title: "Editar documento" };

export default async function PaginaEditarDocumento({ params }: PageProps<"/documentos/[id]/editar">) {
  const usuario = await exigirModulo("documentos");
  const { id } = await params;
  if (!puede(usuario.rol, "documentos", "editar")) redirect(`/documentos/${id}`);

  const [documento, opciones] = await Promise.all([cargarDocumento(id), cargarOpcionesDocumento()]);
  if (!documento) notFound();
  const nombreDe = documento.vehiculo?.nombre ?? documento.chofer?.nombre ?? "—";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <Link href={`/documentos/${id}`} className="text-sm text-slate-500 hover:text-slate-900">← {tituloDocumento(documento)}</Link>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Editar documento</h1>
        <p className="text-sm text-slate-500">Los campos con * son obligatorios.</p>
      </header>
      <FormularioDocumento guardarAction={actualizarDocumento.bind(null, id)} opciones={opciones} documento={documento}
        deFijo={`${documento.vehiculo_id ? "Unidad" : "Chofer"}: ${nombreDe}`} cancelarHref={`/documentos/${id}`} />
    </div>
  );
}
