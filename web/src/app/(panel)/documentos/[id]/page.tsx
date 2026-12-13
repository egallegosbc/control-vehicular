import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Phone, RefreshCw, Trash2 } from "lucide-react";
import { BotonConfirmar } from "@/components/BotonConfirmar";
import { EtiquetaVencimiento } from "@/components/EtiquetaVencimiento";
import { ListaArchivos } from "@/components/ListaArchivos";
import { SubirArchivos } from "@/components/SubirArchivos";
import { COLUMNAS_RESUMEN, esSeguro, nombreCobertura, tituloDocumento, type DocumentoResumen } from "@/lib/documentos";
import { archivosDeDocumento, cargarDocumento, normalizarDocumento } from "@/lib/documentos-servidor";
import { diasEntre, formatoFecha, hoyMexico } from "@/lib/fechas";
import { puede } from "@/lib/permisos";
import { crearClienteServidor } from "@/lib/supabase/server";
import { exigirModulo } from "@/lib/usuario-actual";
import { textoDias } from "@/lib/vencimientos";
import { formatoPesos } from "@/lib/vehiculos";
import {
  cancelarSubida, eliminarDocumento, prepararSubida, quitarArchivo, terminarSubida,
} from "../acciones";

export const metadata: Metadata = { title: "Documento" };

const AVISOS: Record<string, { texto: string; tipo: "ok" | "error" }> = {
  creado: { texto: "Documento guardado. Ahora adjunta la foto o el PDF.", tipo: "ok" },
  renovado: { texto: "Renovación guardada; el documento anterior quedó como histórico. Adjunta la foto o el PDF nuevo.", tipo: "ok" },
  guardado: { texto: "Cambios guardados.", tipo: "ok" },
  "archivo-quitado": { texto: "Archivo quitado.", tipo: "ok" },
  "ya-renovado": { texto: "Este documento ya se renovó. Para renovar otra vez, abre el más reciente.", tipo: "error" },
  "sin-permiso": { texto: "No tienes permiso para hacer este cambio.", tipo: "error" },
  "no-guardado": { texto: "No se pudo guardar el cambio; recarga la página e intenta de nuevo.", tipo: "error" },
};

function param(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor) ?? "";
}

/** Todos los documentos de la misma cadena de renovaciones, del más nuevo al más viejo. */
async function historial(doc: DocumentoResumen): Promise<DocumentoResumen[]> {
  const supabase = await crearClienteServidor();
  const campo = doc.vehiculo_id ? "vehiculo_id" : "chofer_id";
  const { data } = await supabase
    .from("documentos_resumen")
    .select(COLUMNAS_RESUMEN)
    .eq(campo, (doc.vehiculo_id ?? doc.chofer_id) as string)
    .limit(300);
  const todos = ((data ?? []) as unknown as DocumentoResumen[]).map(normalizarDocumento);
  const porId = new Map(todos.map((d) => [d.id, d]));
  const siguiente = new Map(todos.filter((d) => d.renueva_a).map((d) => [d.renueva_a as string, d]));

  // Hacia atrás (los que este renueva) y hacia adelante (los que lo renuevan).
  const cadena: DocumentoResumen[] = [];
  for (let d = porId.get(doc.id); d; d = d.renueva_a ? porId.get(d.renueva_a) : undefined) {
    if (cadena.includes(d)) break;
    cadena.push(d);
  }
  for (let d = siguiente.get(doc.id); d; d = siguiente.get(d.id)) {
    if (cadena.includes(d)) break;
    cadena.unshift(d);
  }
  return cadena;
}

export default async function PaginaDocumento({ params, searchParams }: PageProps<"/documentos/[id]">) {
  const usuario = await exigirModulo("documentos");
  const [{ id }, sp] = await Promise.all([params, searchParams]);

  const documento = await cargarDocumento(id);
  if (!documento) notFound();

  const [archivos, cadena] = await Promise.all([archivosDeDocumento(id), historial(documento)]);
  const hoy = hoyMexico();
  const aviso = AVISOS[param(sp.aviso)];
  const seguro = esSeguro(documento.tipo?.nombre);
  const dias = documento.vence_el ? diasEntre(hoy, documento.vence_el) : null;

  const puedeEditar = puede(usuario.rol, "documentos", "editar");
  const puedeRenovar = puede(usuario.rol, "documentos", "crear") && !documento.reemplazado;
  const puedeBorrar = puede(usuario.rol, "documentos", "borrar");
  const renovacion = cadena.find((d) => d.renueva_a === id);

  const deHref = documento.vehiculo_id
    ? `/vehiculos/${documento.vehiculo_id}?seccion=documentos`
    : `/choferes/${documento.chofer_id}?seccion=documentos`;

  const datos: [string, string][] = [
    [documento.vehiculo_id ? "Unidad" : "Chofer", documento.vehiculo?.nombre ?? documento.chofer?.nombre ?? "—"],
    ["Tipo", documento.tipo?.nombre ?? "—"],
    [seguro ? "Número de póliza" : "Número o folio", documento.numero ?? "—"],
    [seguro ? "Aseguradora" : "Emitido por", documento.proveedor ?? "—"],
    ["Costo", documento.costo !== null ? formatoPesos.format(documento.costo) : "—"],
    ["Vigente desde", formatoFecha(documento.vigente_desde)],
    ["Vence el", formatoFecha(documento.vence_el)],
    ["Aviso", `${documento.dias_aviso} días antes`],
    ...(seguro ? [
      ["Cobertura", nombreCobertura(documento.cobertura) ?? "—"] as [string, string],
      ["Deducible", documento.deducible ?? "—"] as [string, string],
    ] : []),
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href={deHref} className="text-sm text-slate-500 hover:text-slate-900">
            ← {documento.vehiculo?.nombre ?? documento.chofer?.nombre ?? "Documentos"}
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900">{tituloDocumento(documento)}</h1>
            <EtiquetaVencimiento estado={documento.estado_vencimiento} historico={documento.reemplazado} />
          </div>
          <p className="text-sm text-slate-500">
            {documento.reemplazado ? "Renovado (histórico)" : textoDias(dias)}
            {documento.vence_el && ` · ${formatoFecha(documento.vence_el)}`}
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {puedeRenovar && (
            <Link href={`/documentos/nuevo?renueva=${id}`}
              className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700">
              <RefreshCw className="h-4 w-4" aria-hidden />
              Renovar
            </Link>
          )}
          {puedeEditar && (
            <Link href={`/documentos/${id}/editar`}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-300 transition hover:bg-slate-50">
              <Pencil className="h-4 w-4" aria-hidden />
              Editar
            </Link>
          )}
          {puedeBorrar && (
            <form action={eliminarDocumento.bind(null, id)}>
              <BotonConfirmar
                mensaje={`¿Eliminar "${tituloDocumento(documento)}"${archivos.length ? ` y sus ${archivos.length} archivo(s)` : ""}? No se puede deshacer.`}
                className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-red-700 ring-1 ring-red-200 transition hover:bg-red-50">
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

      {documento.reemplazado && renovacion && (
        <p className="rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-700">
          Este documento ya se renovó. Ver el vigente:{" "}
          <Link href={`/documentos/${renovacion.id}`} className="font-semibold text-red-600 hover:text-red-700">
            {tituloDocumento(renovacion)} (vence {formatoFecha(renovacion.vence_el)})
          </Link>
        </p>
      )}

      {seguro && documento.telefono_siniestros && !documento.reemplazado && (
        <a href={`tel:${documento.telefono_siniestros.replace(/[^\d+]/g, "")}`}
          className="flex items-center gap-3 rounded-xl bg-red-50 p-4 text-red-800 ring-1 ring-red-200 transition hover:bg-red-100">
          <Phone className="h-6 w-6" aria-hidden />
          <span>
            <span className="block text-xs font-semibold tracking-wide uppercase">Teléfono de siniestros</span>
            <span className="text-xl font-bold tabular-nums">{documento.telefono_siniestros}</span>
          </span>
        </a>
      )}

      <dl className="grid gap-x-6 gap-y-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:grid-cols-2 lg:grid-cols-3">
        {datos.map(([etiqueta, valor]) => (
          <div key={etiqueta}>
            <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{etiqueta}</dt>
            <dd className="mt-1 text-sm break-words text-slate-900">{valor}</dd>
          </div>
        ))}
      </dl>

      {documento.notas && (
        <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Notas</p>
          <p className="mt-1 text-sm whitespace-pre-line text-slate-900">{documento.notas}</p>
        </div>
      )}

      <section className="space-y-3 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Archivos ({archivos.length})</h2>
        {puedeEditar && (
          <SubirArchivos prepararAction={prepararSubida.bind(null, id)} cancelarAction={cancelarSubida}
            terminarAction={terminarSubida.bind(null, id)} />
        )}
        <ListaArchivos archivos={archivos} quitarAction={puedeEditar ? quitarArchivo.bind(null, id) : undefined} />
      </section>

      {cadena.length > 1 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Historial de renovaciones</h2>
          <ol className="divide-y divide-slate-100 rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
            {cadena.map((d) => (
              <li key={d.id} className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm ${d.id === id ? "bg-slate-50" : ""}`}>
                <span>
                  {d.id === id ? <span className="font-semibold text-slate-900">Este documento</span> : (
                    <Link href={`/documentos/${d.id}`} className="font-medium text-slate-900 hover:text-red-600">{d.numero ?? tituloDocumento(d)}</Link>
                  )}
                  <span className="block text-xs text-slate-500">{formatoFecha(d.vigente_desde)} → {formatoFecha(d.vence_el)}</span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="tabular-nums text-slate-700">{d.costo !== null ? formatoPesos.format(d.costo) : "—"}</span>
                  <EtiquetaVencimiento estado={d.estado_vencimiento} historico={d.reemplazado} />
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
