import { FileText, ImageOff } from "lucide-react";
import { BotonConfirmar } from "@/components/BotonConfirmar";
import { esImagen, formatoTamano, type ArchivoVista } from "@/lib/archivos";

/** Miniaturas de fotos y enlaces a PDF. Se abren en otra pestaña con una URL temporal. */
export function ListaArchivos({ archivos, quitarAction }: {
  archivos: ArchivoVista[];
  /** Si viene, cada archivo muestra "Quitar". */
  quitarAction?: (archivoId: string) => Promise<void>;
}) {
  if (!archivos.length) {
    return <p className="text-sm text-slate-500">Aún no hay archivos. Toma una foto o adjunta el PDF.</p>;
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {archivos.map((a) => (
        <li key={a.id} className="overflow-hidden rounded-lg bg-white ring-1 ring-slate-200">
          {a.url ? (
            <a href={a.url} target="_blank" rel="noopener noreferrer" className="block bg-slate-100 transition hover:opacity-90">
              {esImagen(a.tipo_mime) && !a.tipo_mime.includes("hei") ? (
                // URL firmada temporal de Supabase: no pasa por el optimizador de imágenes de Next.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={a.url} alt={a.nombre} loading="lazy" className="h-36 w-full object-cover" />
              ) : (
                <span className="flex h-36 flex-col items-center justify-center gap-1 text-slate-500">
                  <FileText className="h-8 w-8" aria-hidden />
                  <span className="text-xs font-medium">{a.tipo_mime === "application/pdf" ? "PDF" : "Foto"} · abrir</span>
                </span>
              )}
            </a>
          ) : (
            <span className="flex h-36 flex-col items-center justify-center gap-1 bg-slate-50 text-slate-400">
              <ImageOff className="h-8 w-8" aria-hidden />
              <span className="text-xs">No se encontró el archivo</span>
            </span>
          )}
          <div className="flex items-start justify-between gap-2 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-700" title={a.nombre}>{a.nombre}</p>
              <p className="text-xs text-slate-500">{formatoTamano(a.tamano)}</p>
            </div>
            {quitarAction && (
              <form action={quitarAction.bind(null, a.id)}>
                <BotonConfirmar mensaje={`¿Quitar "${a.nombre}"? Se borra el archivo.`}
                  className="text-xs font-medium text-slate-500 hover:text-red-600">
                  Quitar
                </BotonConfirmar>
              </form>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
