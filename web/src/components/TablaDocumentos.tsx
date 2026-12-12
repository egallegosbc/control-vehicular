import Link from "next/link";
import { Paperclip } from "lucide-react";
import { EtiquetaVencimiento } from "@/components/EtiquetaVencimiento";
import { tituloDocumento, type DocumentoResumen } from "@/lib/documentos";
import { diasEntre, formatoFecha } from "@/lib/fechas";
import { textoDias } from "@/lib/vencimientos";
import { formatoPesos } from "@/lib/vehiculos";

/** Tabla de documentos. `mostrarDe` agrega la columna con la unidad o el chofer. */
export function TablaDocumentos({ documentos, hoy, mostrarDe }: {
  documentos: DocumentoResumen[];
  hoy: string;
  mostrarDe?: boolean;
}) {
  return (
    <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
      <table className="min-w-full text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
          <tr>
            <th className="px-4 py-3">Documento</th>
            {mostrarDe && <th className="px-4 py-3">De</th>}
            <th className="px-4 py-3">Proveedor</th>
            <th className="px-4 py-3">Vigencia</th>
            <th className="px-4 py-3 text-right">Costo</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {documentos.map((d) => (
            <tr key={d.id} className={`transition hover:bg-slate-50 ${d.reemplazado ? "text-slate-500" : ""}`}>
              <td className="px-4 py-3">
                <Link href={`/documentos/${d.id}`} className="font-medium text-slate-900 hover:text-red-600">
                  {tituloDocumento(d)}
                </Link>
                <p className="flex items-center gap-2 text-xs text-slate-500">
                  {d.numero && <span className="font-mono">{d.numero}</span>}
                  {d.archivos > 0 && (
                    <span className="inline-flex items-center gap-0.5" title="Archivos adjuntos">
                      <Paperclip className="h-3 w-3" aria-hidden />{d.archivos}
                    </span>
                  )}
                </p>
              </td>
              {mostrarDe && (
                <td className="px-4 py-3">
                  {d.vehiculo_id ? (
                    <Link href={`/vehiculos/${d.vehiculo_id}?seccion=documentos`} className="hover:text-red-600">
                      {d.vehiculo?.nombre ?? "Unidad"}
                    </Link>
                  ) : d.chofer_id ? (
                    <Link href={`/choferes/${d.chofer_id}?seccion=documentos`} className="hover:text-red-600">
                      {d.chofer?.nombre ?? "Chofer"}
                    </Link>
                  ) : "—"}
                  <p className="text-xs text-slate-500">{d.vehiculo_id ? "Unidad" : "Chofer"}</p>
                </td>
              )}
              <td className="px-4 py-3">{d.proveedor ?? "—"}</td>
              <td className="px-4 py-3 whitespace-nowrap">
                <EtiquetaVencimiento estado={d.estado_vencimiento} historico={d.reemplazado} />
                <p className="mt-0.5 text-xs text-slate-500">
                  {d.reemplazado
                    ? `Renovado · vigencia hasta ${formatoFecha(d.vence_el)}`
                    : d.vence_el ? `${textoDias(diasEntre(hoy, d.vence_el))} · ${formatoFecha(d.vence_el)}` : "Sin fecha"}
                </p>
              </td>
              <td className="px-4 py-3 text-right tabular-nums">{d.costo !== null ? formatoPesos.format(d.costo) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
