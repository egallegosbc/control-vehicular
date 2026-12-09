import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { cargarChofer, sucursalesDelUsuario } from "@/lib/choferes-servidor";
import { puede, soloPropios } from "@/lib/permisos";
import { exigirModulo } from "@/lib/usuario-actual";
import { actualizarChofer } from "../../acciones";
import { FormularioChofer } from "../../FormularioChofer";

export const metadata: Metadata = { title: "Editar chofer" };

export default async function PaginaEditarChofer({ params }: PageProps<"/choferes/[id]/editar">) {
  const usuario = await exigirModulo("choferes");
  const { id } = await params;
  if (!puede(usuario.rol, "choferes", "editar")) redirect(`/choferes/${id}`);

  const [chofer, sucursales] = await Promise.all([cargarChofer(id), sucursalesDelUsuario(usuario)]);
  if (!chofer) notFound();
  const propio = soloPropios(usuario.rol, "choferes");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <Link href={`/choferes/${id}`} className="text-sm text-slate-500 hover:text-slate-900">← {chofer.nombre}</Link>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">{propio ? "Editar mis datos" : "Editar chofer"}</h1>
        {!propio && <p className="text-sm text-slate-500">Los campos con * son obligatorios.</p>}
      </header>
      <FormularioChofer guardarAction={actualizarChofer.bind(null, id)} chofer={chofer} sucursales={sucursales}
        soloContacto={propio} sucursalObligatoria={usuario.sucursalesPermitidas.length > 0}
        cancelarHref={`/choferes/${id}`} />
    </div>
  );
}
