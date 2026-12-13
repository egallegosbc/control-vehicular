import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { NOMBRE_MOMENTO, fechaHora } from "@/lib/inspecciones";
import { cargarInspeccion, kmMinimoRegreso } from "@/lib/inspecciones-servidor";
import { puede } from "@/lib/permisos";
import { exigirModulo } from "@/lib/usuario-actual";
import { actualizarInspeccion } from "../../acciones";
import { FormularioInspeccion } from "../../FormularioInspeccion";

export const metadata: Metadata = { title: "Editar inspección" };

export default async function PaginaEditarInspeccion({ params }: PageProps<"/inspecciones/[id]/editar">) {
  const usuario = await exigirModulo("inspecciones");
  const { id } = await params;
  if (!puede(usuario.rol, "inspecciones", "editar")) redirect(`/inspecciones/${id}`);

  const inspeccion = await cargarInspeccion(id);
  if (!inspeccion) notFound();
  const kmMinimo = inspeccion.momento === "regreso" && inspeccion.renta_id ? await kmMinimoRegreso(inspeccion.renta_id) : null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <Link href={`/inspecciones/${id}`} className="text-sm text-slate-500 hover:text-slate-900">← Inspección</Link>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Editar inspección</h1>
        <p className="text-sm text-slate-500">
          {NOMBRE_MOMENTO[inspeccion.momento]} · {fechaHora(inspeccion.fecha)}. La unidad y la fecha no cambian.
        </p>
      </header>
      <FormularioInspeccion guardarAction={actualizarInspeccion.bind(null, id)}
        unidadFija={{ id: inspeccion.vehiculo_id, nombre: inspeccion.vehiculo?.nombre ?? "—", kilometraje_actual: Number(inspeccion.vehiculo?.kilometraje_actual ?? inspeccion.kilometraje) }}
        momento={inspeccion.momento} rentaId={inspeccion.renta_id ?? undefined}
        inspeccion={inspeccion} kmMinimo={kmMinimo} textoGuardar="Guardar cambios" cancelarHref={`/inspecciones/${id}`} />
    </div>
  );
}
