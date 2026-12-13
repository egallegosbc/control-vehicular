import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { NOMBRE_MOMENTO } from "@/lib/inspecciones";
import { kmMinimoRegreso } from "@/lib/inspecciones-servidor";
import { puede } from "@/lib/permisos";
import { crearClienteServidor } from "@/lib/supabase/server";
import { exigirModulo, puedeVerModulo } from "@/lib/usuario-actual";
import { crearInspeccion } from "../acciones";
import { FormularioInspeccion, type UnidadOpcion } from "../FormularioInspeccion";

export const metadata: Metadata = { title: "Nueva inspección" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function param(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor)?.trim() ?? "";
}

export default async function PaginaNuevaInspeccion({ searchParams }: PageProps<"/inspecciones/nuevo">) {
  const usuario = await exigirModulo("inspecciones");
  if (!puede(usuario.rol, "inspecciones", "crear")) redirect("/inspecciones");
  const sp = await searchParams;
  const supabase = await crearClienteServidor();

  // Desde una renta: salida o regreso, de la unidad de esa renta.
  const rentaId = param(sp.renta);
  const momento = param(sp.momento) === "regreso" ? "regreso" : param(sp.momento) === "salida" ? "salida" : null;
  if (rentaId && momento) {
    if (!UUID.test(rentaId) || !puedeVerModulo(usuario, "rentas")) redirect("/inspecciones");
    const [{ data: renta }, { data: previa }] = await Promise.all([
      supabase.from("rentas").select("id, folio, estado, vehiculo:vehiculos(id, nombre, kilometraje_actual)").eq("id", rentaId).maybeSingle(),
      supabase.from("inspecciones").select("id").eq("renta_id", rentaId).eq("momento", momento).maybeSingle(),
    ]);
    if (previa) redirect(`/inspecciones/${previa.id}`);
    const r = renta as unknown as { id: string; folio: number; estado: string; vehiculo: UnidadOpcion | null } | null;
    if (!r?.vehiculo) redirect("/rentas");
    const unidad = { ...r.vehiculo, kilometraje_actual: Number(r.vehiculo.kilometraje_actual) };
    const kmMinimo = momento === "regreso" ? await kmMinimoRegreso(rentaId) : null;
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <header>
          <Link href={`/rentas/${rentaId}`} className="text-sm text-slate-500 hover:text-slate-900">← Renta #{r.folio}</Link>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Inspección: {NOMBRE_MOMENTO[momento].toLowerCase()} #{r.folio}</h1>
          <p className="text-sm text-slate-500">
            {momento === "salida"
              ? "Registra cómo se entrega la unidad. Al guardar siguen las fotos."
              : "Registra cómo regresa la unidad; después podrás compararla con la salida."}
          </p>
        </header>
        <FormularioInspeccion guardarAction={crearInspeccion} unidadFija={unidad} momento={momento} rentaId={rentaId}
          inspeccion={{ kilometraje: unidad.kilometraje_actual }} kmMinimo={kmMinimo} textoGuardar="Guardar y tomar fotos"
          cancelarHref={`/rentas/${rentaId}`} />
      </div>
    );
  }

  // General: la unidad puede venir elegida desde su ficha. El chofer solo ve sus unidades (RLS).
  const { data } = await supabase
    .from("vehiculos").select("id, nombre, kilometraje_actual").neq("estado", "baja").order("nombre");
  const unidades = ((data ?? []) as UnidadOpcion[]).map((u) => ({ ...u, kilometraje_actual: Number(u.kilometraje_actual) }));
  const elegida = unidades.find((u) => u.id === param(sp.vehiculo));

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <Link href={elegida ? `/vehiculos/${elegida.id}?seccion=inspecciones` : "/inspecciones"}
          className="text-sm text-slate-500 hover:text-slate-900">
          ← {elegida?.nombre ?? "Inspecciones"}
        </Link>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Nueva inspección</h1>
        <p className="text-sm text-slate-500">Primero el tablero y la revisión; al guardar siguen las fotos guiadas.</p>
      </header>
      {unidades.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
          No tienes unidades para inspeccionar.
        </p>
      ) : (
        <FormularioInspeccion guardarAction={crearInspeccion} unidades={unidades} unidadFija={elegida}
          inspeccion={elegida ? { kilometraje: elegida.kilometraje_actual } : undefined}
          textoGuardar="Guardar y tomar fotos" cancelarHref={elegida ? `/vehiculos/${elegida.id}?seccion=inspecciones` : "/inspecciones"} />
      )}
    </div>
  );
}
