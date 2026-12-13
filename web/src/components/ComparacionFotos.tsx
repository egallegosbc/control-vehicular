import { ANGULOS } from "@/lib/inspecciones";
import type { FotoInspeccion } from "@/lib/inspecciones-servidor";

/** Fotos de salida y regreso de una renta, lado a lado por ángulo, para comparar daños. */
export function ComparacionFotos({ salida, regreso }: { salida: FotoInspeccion[]; regreso: FotoInspeccion[] }) {
  const filas = ANGULOS.filter((a) => a.obligatoria
    || salida.some((f) => f.angulo === a.clave) || regreso.some((f) => f.angulo === a.clave));
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">
        <span>Salida</span>
        <span>Regreso</span>
      </div>
      {filas.map((a) => (
        <div key={a.clave}>
          <p className="mb-1 text-sm font-medium text-slate-700">{a.nombre}</p>
          <div className="grid grid-cols-2 gap-3">
            <Columna fotos={salida.filter((f) => f.angulo === a.clave)} nombre={a.nombre} />
            <Columna fotos={regreso.filter((f) => f.angulo === a.clave)} nombre={a.nombre} />
          </div>
        </div>
      ))}
    </div>
  );
}

function Columna({ fotos, nombre }: { fotos: FotoInspeccion[]; nombre: string }) {
  if (!fotos.length) {
    return <p className="flex h-32 items-center justify-center rounded-lg border border-dashed border-slate-300 text-xs text-slate-400">Sin foto</p>;
  }
  return (
    <div className={`grid gap-1 ${fotos.length > 1 ? "grid-cols-2" : ""}`}>
      {fotos.map((f) => f.url && !f.tipo_mime.includes("hei") ? (
        <a key={f.id} href={f.url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg bg-slate-100 hover:opacity-90">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={f.url} alt={nombre} loading="lazy" className={`w-full object-cover ${fotos.length > 1 ? "h-24" : "h-32 sm:h-44"}`} />
        </a>
      ) : (
        <a key={f.id} href={f.url ?? "#"} target="_blank" rel="noopener noreferrer"
          className="flex h-32 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-600">
          Abrir foto
        </a>
      ))}
    </div>
  );
}
