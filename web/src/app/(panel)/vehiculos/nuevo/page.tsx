import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { puede, soloPropios } from "@/lib/permisos";
import { exigirModulo } from "@/lib/usuario-actual";
import { cargarOpcionesVehiculo } from "@/lib/vehiculos-servidor";
import { crearVehiculo } from "../acciones";
import { FormularioVehiculo } from "../FormularioVehiculo";

export const metadata: Metadata = { title: "Nueva unidad" };

export default async function PaginaNuevoVehiculo() {
  const usuario = await exigirModulo("vehiculos");
  if (!puede(usuario.rol, "vehiculos", "crear") || soloPropios(usuario.rol, "vehiculos")) {
    redirect("/vehiculos");
  }
  const opciones = await cargarOpcionesVehiculo(usuario);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <Link href="/vehiculos" className="text-sm text-slate-500 hover:text-slate-900">← Vehículos</Link>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Nueva unidad</h1>
        <p className="text-sm text-slate-500">Los campos con * son obligatorios.</p>
      </header>
      {usuario.empresa ? (
        <FormularioVehiculo guardarAction={crearVehiculo} opciones={opciones} cancelarHref="/vehiculos" />
      ) : (
        <p role="alert" className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Tu usuario no pertenece a una empresa. Entra con un usuario de la empresa para dar de alta unidades.
        </p>
      )}
    </div>
  );
}
