import { CheckCircle2, ImageOff } from "lucide-react";
import { BotonConfirmar } from "@/components/BotonConfirmar";
import { SubirArchivos } from "@/components/SubirArchivos";
import type { DatosSubida, RespuestaSubida } from "@/lib/archivos";
import { ANGULOS } from "@/lib/inspecciones";
import type { FotoInspeccion } from "@/lib/inspecciones-servidor";

type Acciones = {
  prepararAction: (angulo: string, datos: DatosSubida) => Promise<RespuestaSubida>;
  cancelarAction: (archivoId: string) => Promise<void>;
  terminarAction: () => Promise<void>;
  quitarAction: (archivoId: string) => Promise<void>;
};

/**
 * Fotos guiadas por ángulo. Con `acciones` se pueden tomar y quitar; sin ellas solo se ven.
 * Los ángulos obligatorios aceptan una foto; llantas y "otra foto" aceptan varias.
 */
export function FotosInspeccion({ fotos, acciones }: { fotos: FotoInspeccion[]; acciones?: Acciones }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {ANGULOS.map((a) => {
        const deAngulo = fotos.filter((f) => (f.angulo ?? "otro") === a.clave);
        const lleno = a.obligatoria && deAngulo.length > 0;
        if (!acciones && !a.obligatoria && deAngulo.length === 0) return null;
        return (
          <li key={a.clave} className="flex flex-col overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
            <div className="flex items-start justify-between gap-2 px-4 pt-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {a.nombre}
                  {a.obligatoria && !lleno && <span className="ml-1 text-red-600" title="Obligatoria">*</span>}
                </p>
                {acciones && !lleno && <p className="text-xs text-slate-500">{a.guia}</p>}
              </div>
              {lleno && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-label="Lista" />}
            </div>

            {deAngulo.length > 0 ? (
              <div className={`mt-2 grid gap-1 ${deAngulo.length > 1 ? "grid-cols-2" : ""}`}>
                {deAngulo.map((f) => (
                  <div key={f.id} className="relative">
                    {f.url && !f.tipo_mime.includes("hei") ? (
                      <a href={f.url} target="_blank" rel="noopener noreferrer" className="block bg-slate-100 hover:opacity-90">
                        {/* URL firmada temporal: no pasa por el optimizador de Next. */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={f.url} alt={`${a.nombre}: ${f.nombre}`} loading="lazy"
                          className={`w-full object-cover ${deAngulo.length > 1 ? "h-28" : "h-44"}`} />
                      </a>
                    ) : f.url ? (
                      <a href={f.url} target="_blank" rel="noopener noreferrer"
                        className="flex h-28 items-center justify-center bg-slate-100 text-xs font-medium text-slate-600">
                        Foto (HEIC) · abrir
                      </a>
                    ) : (
                      <span className="flex h-28 flex-col items-center justify-center gap-1 bg-slate-50 text-xs text-slate-400">
                        <ImageOff className="h-6 w-6" aria-hidden />
                        No se encontró
                      </span>
                    )}
                    {acciones && (
                      <form action={acciones.quitarAction.bind(null, f.id)} className="absolute top-1 right-1">
                        <BotonConfirmar mensaje={`¿Quitar la foto de ${a.nombre.toLowerCase()}?`}
                          className="rounded-md bg-white/90 px-2 py-0.5 text-xs font-medium text-slate-700 shadow hover:text-red-600">
                          Quitar
                        </BotonConfirmar>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="mx-4 mt-2 rounded-lg border border-dashed border-slate-300 py-6 text-center text-xs text-slate-400">
                Sin foto
              </p>
            )}

            {acciones && !lleno && (
              <div className="mt-auto px-4 py-3">
                <SubirArchivos soloFotos compacto unaSola={a.obligatoria}
                  prepararAction={acciones.prepararAction.bind(null, a.clave)}
                  cancelarAction={acciones.cancelarAction} terminarAction={acciones.terminarAction} />
              </div>
            )}
            {(!acciones || lleno) && <div className="pb-3" />}
          </li>
        );
      })}
    </ul>
  );
}
