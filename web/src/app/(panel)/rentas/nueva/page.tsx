import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { hoyMexico } from "@/lib/fechas";
import { puede } from "@/lib/permisos";
import { cargarOpcionesRenta } from "@/lib/rentas-servidor";
import { exigirModulo } from "@/lib/usuario-actual";
import { FormularioRenta } from "../FormularioRenta";

export const metadata: Metadata = { title: "Nueva renta" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PaginaNuevaRenta({ searchParams }: PageProps<"/rentas/nueva">) {
  const usuario = await exigirModulo("rentas");
  if (!puede(usuario.rol, "rentas", "crear")) redirect("/rentas");

  const [opciones, sp] = await Promise.all([cargarOpcionesRenta(usuario), searchParams]);
  // Se puede llegar con la unidad ya elegida: /rentas/nueva?vehiculo=<id>
  const vehiculo = typeof sp.vehiculo === "string" && UUID.test(sp.vehiculo) ? sp.vehiculo : undefined;
  // …o con el cliente ya elegido: /rentas/nueva?cliente=<id>
  const cliente = typeof sp.cliente === "string" && UUID.test(sp.cliente) ? sp.cliente : undefined;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <Link href="/rentas" className="text-sm text-slate-500 hover:text-slate-900">← Rentas</Link>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Nueva renta</h1>
        <p className="text-sm text-slate-500">Los campos con * son obligatorios.</p>
      </header>
      {!usuario.empresa ? (
        <p role="alert" className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Tu usuario no pertenece a una empresa. Entra con un usuario de la empresa para registrar rentas.
        </p>
      ) : opciones.unidades.length === 0 ? (
        <p role="alert" className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          No hay unidades para rentar. Da de alta unidades en{" "}
          <Link href="/vehiculos" className="font-semibold underline">Vehículos</Link>.
        </p>
      ) : (
        <FormularioRenta opciones={opciones} hoy={hoyMexico()} vehiculoInicial={vehiculo} clienteInicial={cliente} />
      )}
    </div>
  );
}
