import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { puede, soloPropios } from "@/lib/permisos";
import { exigirModulo } from "@/lib/usuario-actual";
import { cargarOpcionesVehiculo, cargarVehiculo } from "@/lib/vehiculos-servidor";
import { actualizarVehiculo } from "../../acciones";
import { FormularioVehiculo } from "../../FormularioVehiculo";

export const metadata: Metadata = { title: "Editar unidad" };

export default async function PaginaEditarVehiculo({ params }: PageProps<"/vehiculos/[id]/editar">) {
  const usuario = await exigirModulo("vehiculos");
  const { id } = await params;
  if (!puede(usuario.rol, "vehiculos", "editar") || soloPropios(usuario.rol, "vehiculos")) {
    redirect(`/vehiculos/${id}`);
  }

  const [vehiculo, opciones] = await Promise.all([
    cargarVehiculo(id, usuario),
    cargarOpcionesVehiculo(usuario),
  ]);
  if (!vehiculo) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <Link href={`/vehiculos/${id}`} className="text-sm text-slate-500 hover:text-slate-900">
          ← {vehiculo.nombre}
        </Link>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Editar unidad</h1>
      </header>
      <FormularioVehiculo
        guardarAction={actualizarVehiculo.bind(null, id)}
        opciones={opciones}
        vehiculo={vehiculo}
        cancelarHref={`/vehiculos/${id}`}
      />
    </div>
  );
}
