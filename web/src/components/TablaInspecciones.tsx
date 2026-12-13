import Link from "next/link";
import { Camera } from "lucide-react";
import { EtiquetaInspeccion } from "@/components/EtiquetaInspeccion";
import { NOMBRE_MOMENTO, fechaHora, nombreGasolina, type InspeccionResumen } from "@/lib/inspecciones";
import { formatoKm } from "@/lib/vehiculos";

/** Tabla de inspecciones. `mostrarUnidad` agrega la columna de la unidad. */
export function TablaInspecciones({ inspecciones, mostrarUnidad }: {
  inspecciones: InspeccionResumen[];
  mostrarUnidad?: boolean;
}) {
  return (
    <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
      <table className="min-w-full text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
          <tr>
            <th className="px-4 py-3">Fecha</th>
            {mostrarUnidad && <th className="px-4 py-3">Unidad</th>}
            <th className="px-4 py-3">Tipo</th>
            <th className="px-4 py-3 text-right">Kilometraje</th>
            <th className="px-4 py-3">Gasolina</th>
            <th className="px-4 py-3">Estado</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {inspecciones.map((i) => (
            <tr key={i.id} className="transition hover:bg-slate-50">
              <td className="px-4 py-3 whitespace-nowrap">
                <Link href={`/inspecciones/${i.id}`} className="font-medium text-slate-900 hover:text-red-600">
                  {fechaHora(i.fecha)}
                </Link>
                <span className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                  <Camera className="h-3 w-3" aria-hidden />
                  {i.fotos === 1 ? "1 foto" : `${i.fotos} fotos`}{i.autor ? ` · ${i.autor.nombre}` : ""}
                </span>
              </td>
              {mostrarUnidad && <td className="px-4 py-3">{i.vehiculo?.nombre ?? "—"}</td>}
              <td className="px-4 py-3 whitespace-nowrap">
                {NOMBRE_MOMENTO[i.momento]}{i.renta ? ` #${i.renta.folio}` : ""}
              </td>
              <td className="px-4 py-3 text-right tabular-nums">{formatoKm.format(i.kilometraje)} km</td>
              <td className="px-4 py-3">{nombreGasolina(i.gasolina) ?? "—"}</td>
              <td className="px-4 py-3"><EtiquetaInspeccion inspeccion={i} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
