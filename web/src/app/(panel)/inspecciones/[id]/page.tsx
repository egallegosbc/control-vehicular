import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { BotonConfirmar } from "@/components/BotonConfirmar";
import { EtiquetaInspeccion } from "@/components/EtiquetaInspeccion";
import { FotosInspeccion } from "@/components/FotosInspeccion";
import {
  NOMBRE_MOMENTO, OBLIGATORIAS, PUNTOS_REVISION, fechaHora, nombreGasolina,
} from "@/lib/inspecciones";
import { cargarInspeccion, fotosDeInspeccion } from "@/lib/inspecciones-servidor";
import { puede } from "@/lib/permisos";
import { exigirModulo, puedeVerModulo } from "@/lib/usuario-actual";
import { formatoKm } from "@/lib/vehiculos";
import { cancelarFoto, eliminarInspeccion, prepararFoto, quitarFoto, terminarFoto } from "../acciones";

export const metadata: Metadata = { title: "Inspección" };

const AVISOS: Record<string, { texto: string; tipo: "ok" | "error" }> = {
  creada: { texto: "Inspección guardada. Ahora toma las fotos: frente, atrás, ambos lados y el tablero.", tipo: "ok" },
  guardada: { texto: "Cambios guardados.", tipo: "ok" },
  "foto-quitada": { texto: "Foto quitada.", tipo: "ok" },
  "sin-permiso": { texto: "No tienes permiso para hacer este cambio.", tipo: "error" },
  "no-guardado": { texto: "No se pudo guardar el cambio; recarga la página e intenta de nuevo.", tipo: "error" },
};

function param(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor) ?? "";
}

export default async function PaginaInspeccion({ params, searchParams }: PageProps<"/inspecciones/[id]">) {
  const usuario = await exigirModulo("inspecciones");
  const [{ id }, sp] = await Promise.all([params, searchParams]);

  const inspeccion = await cargarInspeccion(id);
  if (!inspeccion) notFound();
  const fotos = await fotosDeInspeccion(id);

  const aviso = AVISOS[param(sp.aviso)];
  const puedeEditar = puede(usuario.rol, "inspecciones", "editar");
  const puedeBorrar = puede(usuario.rol, "inspecciones", "borrar");
  const verRenta = inspeccion.renta_id && puedeVerModulo(usuario, "rentas");
  const faltan = OBLIGATORIAS - inspeccion.obligatorias;

  const volverHref = verRenta ? `/rentas/${inspeccion.renta_id}` : `/vehiculos/${inspeccion.vehiculo_id}?seccion=inspecciones`;
  const volverTexto = verRenta ? `Renta #${inspeccion.renta?.folio ?? ""}` : inspeccion.vehiculo?.nombre ?? "Inspecciones";
  const malos = PUNTOS_REVISION.filter((p) => inspeccion.revision[p.clave] === "mal");
  const revisados = PUNTOS_REVISION.filter((p) => inspeccion.revision[p.clave]);

  const datos: [string, string][] = [
    ["Unidad", inspeccion.vehiculo?.nombre ?? "—"],
    ["Tipo", `${NOMBRE_MOMENTO[inspeccion.momento]}${inspeccion.renta ? ` #${inspeccion.renta.folio}` : ""}`],
    ["Kilometraje", `${formatoKm.format(inspeccion.kilometraje)} km`],
    ["Gasolina", nombreGasolina(inspeccion.gasolina) ?? "—"],
    ["Hecha por", inspeccion.autor?.nombre ?? "—"],
    ["Fecha", fechaHora(inspeccion.fecha)],
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href={volverHref} className="text-sm text-slate-500 hover:text-slate-900">← {volverTexto}</Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900">Inspección de {inspeccion.vehiculo?.nombre ?? "la unidad"}</h1>
            <EtiquetaInspeccion inspeccion={inspeccion} />
          </div>
          <p className="text-sm text-slate-500">{NOMBRE_MOMENTO[inspeccion.momento]} · {fechaHora(inspeccion.fecha)}</p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {puedeEditar && (
            <Link href={`/inspecciones/${id}/editar`}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-300 transition hover:bg-slate-50">
              <Pencil className="h-4 w-4" aria-hidden />
              Editar
            </Link>
          )}
          {puedeBorrar && (
            <form action={eliminarInspeccion.bind(null, id)}>
              <BotonConfirmar mensaje="¿Eliminar esta inspección y todas sus fotos? No se puede deshacer."
                className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-red-600 ring-1 ring-red-200 transition hover:bg-red-50">
                <Trash2 className="h-4 w-4" aria-hidden />
                Eliminar
              </BotonConfirmar>
            </form>
          )}
        </div>
      </header>

      {aviso && (
        <p role="status"
          className={`rounded-lg px-4 py-3 text-sm ${aviso.tipo === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>
          {aviso.texto}
        </p>
      )}

      <dl className="grid gap-x-6 gap-y-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:grid-cols-2 lg:grid-cols-3">
        {datos.map(([etiqueta, valor]) => (
          <div key={etiqueta}>
            <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{etiqueta}</dt>
            <dd className="mt-1 text-sm break-words text-slate-900">{valor}</dd>
          </div>
        ))}
      </dl>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Revisión</p>
          {revisados.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">Sin revisión registrada.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-sm">
              {revisados.map((p) => (
                <li key={p.clave} className="flex justify-between gap-3">
                  <span className="text-slate-700">{p.nombre}</span>
                  {inspeccion.revision[p.clave] === "mal"
                    ? <span className="font-semibold text-red-600">Mal</span>
                    : <span className="text-emerald-700">Bien</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={`rounded-xl p-5 shadow-sm ring-1 ${inspeccion.con_pendientes ? "bg-amber-50 ring-amber-200" : "bg-white ring-slate-200"}`}>
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Daños o pendientes</p>
          {malos.length > 0 && (
            <p className="mt-2 text-sm font-medium text-amber-900">Mal: {malos.map((p) => p.nombre.toLowerCase()).join(", ")}</p>
          )}
          <p className="mt-2 text-sm whitespace-pre-line text-slate-900">
            {inspeccion.danos ?? (malos.length ? "" : "Sin daños anotados.")}
          </p>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-900">Fotos</h2>
          <p className={`text-sm ${faltan > 0 ? "font-medium text-amber-700" : "text-slate-500"}`}>
            {faltan > 0
              ? `Faltan ${faltan} de ${OBLIGATORIAS} fotos obligatorias`
              : `Las ${OBLIGATORIAS} fotos obligatorias están completas`}
          </p>
        </div>
        <FotosInspeccion fotos={fotos} acciones={puedeEditar ? {
          prepararAction: prepararFoto.bind(null, id),
          cancelarAction: cancelarFoto,
          terminarAction: terminarFoto.bind(null, id),
          quitarAction: quitarFoto.bind(null, id),
        } : undefined} />
      </section>
    </div>
  );
}
