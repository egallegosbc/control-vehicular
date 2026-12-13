import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { cargarDocumento, cargarOpcionesDocumento } from "@/lib/documentos-servidor";
import { tituloDocumento } from "@/lib/documentos";
import { diasEntre, hoyMexico, sumarDias } from "@/lib/fechas";
import { puede } from "@/lib/permisos";
import { exigirModulo } from "@/lib/usuario-actual";
import { crearDocumento } from "../acciones";
import { FormularioDocumento, type ValoresDocumento } from "../FormularioDocumento";

export const metadata: Metadata = { title: "Nuevo documento" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function param(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor)?.trim() ?? "";
}

export default async function PaginaNuevoDocumento({ searchParams }: PageProps<"/documentos/nuevo">) {
  const usuario = await exigirModulo("documentos");
  if (!puede(usuario.rol, "documentos", "crear")) redirect("/documentos");
  const sp = await searchParams;
  const opciones = await cargarOpcionesDocumento();

  // Renovar: el documento nuevo nace con los datos del anterior y la vigencia siguiente.
  const renueva = param(sp.renueva);
  if (renueva) {
    const anterior = await cargarDocumento(renueva);
    if (!anterior) redirect("/documentos");
    if (anterior.reemplazado) redirect(`/documentos/${renueva}?aviso=ya-renovado`);
    const hoy = hoyMexico();
    const inicio = anterior.vence_el ?? hoy;
    const duracion = anterior.vence_el && anterior.vigente_desde ? diasEntre(anterior.vigente_desde, anterior.vence_el) : 365;
    const valores: ValoresDocumento = {
      ...anterior,
      vigente_desde: inicio,
      vence_el: sumarDias(inicio, Math.max(1, duracion)),
      notas: null,
    };
    const nombreDe = anterior.vehiculo?.nombre ?? anterior.chofer?.nombre ?? "—";
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <header>
          <Link href={`/documentos/${renueva}`} className="text-sm text-slate-500 hover:text-slate-900">← {tituloDocumento(anterior)}</Link>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Renovar documento</h1>
          <p className="text-sm text-slate-500">
            Ya vienen los datos del anterior: revisa fechas, número y costo. El anterior quedará como histórico.
          </p>
        </header>
        <FormularioDocumento guardarAction={crearDocumento} opciones={opciones} documento={valores}
          deFijo={`${anterior.vehiculo_id ? "Unidad" : "Chofer"}: ${nombreDe}`} renuevaA={renueva}
          cancelarHref={`/documentos/${renueva}`} />
      </div>
    );
  }

  // Desde la ficha de una unidad o de un chofer, ya viene elegido.
  const vehiculo = param(sp.vehiculo);
  const chofer = param(sp.chofer);
  const valores: ValoresDocumento = UUID.test(chofer) ? { chofer_id: chofer } : UUID.test(vehiculo) ? { vehiculo_id: vehiculo } : {};
  const volver = UUID.test(chofer)
    ? `/choferes/${chofer}?seccion=documentos`
    : UUID.test(vehiculo) ? `/vehiculos/${vehiculo}?seccion=documentos` : "/documentos";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <Link href={volver} className="text-sm text-slate-500 hover:text-slate-900">← Volver</Link>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Nuevo documento</h1>
        <p className="text-sm text-slate-500">Los campos con * son obligatorios. Al guardar podrás adjuntar la foto o el PDF.</p>
      </header>
      {usuario.empresa ? (
        <FormularioDocumento guardarAction={crearDocumento} opciones={opciones} documento={valores} cancelarHref={volver} />
      ) : (
        <p role="alert" className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Tu usuario no pertenece a una empresa. Entra con un usuario de la empresa para registrar documentos.
        </p>
      )}
    </div>
  );
}
