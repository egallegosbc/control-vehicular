"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Paperclip } from "lucide-react";
import { TAMANO_MAXIMO, esTipoArchivo, type DatosSubida, type RespuestaSubida } from "@/lib/archivos";
import { crearClienteNavegador } from "@/lib/supabase/client";
import { CamaraWeb } from "./CamaraWeb";

/** Lado mayor de una foto al reducirla (suficiente para leer una póliza o un ticket). */
const LADO_MAXIMO = 2000;

/**
 * Reduce una foto a JPEG de máximo 2000 px para ahorrar datos y espacio.
 * Si el navegador no puede leerla (p. ej. HEIC en Chrome) o no conviene, se sube tal cual.
 */
async function reducirFoto(archivo: File): Promise<File> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(archivo.type) || archivo.size < 400 * 1024) return archivo;
  try {
    const imagen = await createImageBitmap(archivo);
    const escala = Math.min(1, LADO_MAXIMO / Math.max(imagen.width, imagen.height));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(imagen.width * escala);
    lienzo.height = Math.round(imagen.height * escala);
    const ctx = lienzo.getContext("2d");
    if (!ctx) return archivo;
    ctx.fillStyle = "#fff"; // los PNG transparentes quedan con fondo blanco
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    ctx.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    imagen.close();
    const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, "image/jpeg", 0.82));
    if (!blob || blob.size >= archivo.size) return archivo;
    const nombre = archivo.name.replace(/\.[^.]+$/, "") + ".jpg";
    return new File([blob], nombre, { type: "image/jpeg" });
  } catch {
    return archivo;
  }
}

/**
 * Botones "Tomar foto" y "Adjuntar archivo". Sube directo a Storage con la URL
 * firmada que da el servidor. Se reutiliza en cualquier módulo: solo cambian
 * las acciones de servidor que recibe.
 */
export function SubirArchivos({ prepararAction, cancelarAction, terminarAction, soloFotos, unaSola, compacto }: {
  prepararAction: (datos: DatosSubida) => Promise<RespuestaSubida>;
  cancelarAction: (archivoId: string) => Promise<void>;
  terminarAction: () => Promise<void>;
  /** Solo imágenes (sin PDF), p. ej. en inspecciones. */
  soloFotos?: boolean;
  /** Una sola foto por vez (p. ej. un ángulo de la inspección). */
  unaSola?: boolean;
  /** Botones chicos, sin texto de ayuda. */
  compacto?: boolean;
}) {
  const router = useRouter();
  const camara = useRef<HTMLInputElement>(null);
  const selector = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState<string | null>(null);
  const [errores, setErrores] = useState<string[]>([]);
  const [camaraWeb, setCamaraWeb] = useState(false);

  // En celulares y tablets el navegador abre la cámara del teléfono; en computadoras
  // se ignora esa instrucción, así que se abre la ventana con la cámara web.
  function tomarFoto() {
    if (window.matchMedia("(pointer: coarse)").matches) camara.current?.click();
    else setCamaraWeb(true);
  }

  async function subir(lista: FileList | File[] | null) {
    if (!lista?.length) return;
    const archivos = Array.from(lista);
    const fallas: string[] = [];
    const supabase = crearClienteNavegador();
    let subidos = 0;

    for (const [i, original] of archivos.entries()) {
      setSubiendo(archivos.length > 1 ? `Subiendo ${i + 1} de ${archivos.length}…` : "Subiendo…");
      if (!esTipoArchivo(original.type) || (soloFotos && original.type === "application/pdf")) {
        fallas.push(`"${original.name}": solo se aceptan fotos (JPG, PNG, WEBP, HEIC)${soloFotos ? "" : " o PDF"}.`);
        continue;
      }
      const archivo = await reducirFoto(original);
      if (archivo.size > TAMANO_MAXIMO) {
        fallas.push(`"${original.name}" pesa más de 10 MB.`);
        continue;
      }
      const respuesta = await prepararAction({ nombre: archivo.name, tipo: archivo.type, tamano: archivo.size });
      if (!respuesta.ok) {
        fallas.push(respuesta.error);
        continue;
      }
      const { error } = await supabase.storage
        .from("archivos")
        .uploadToSignedUrl(respuesta.ruta, respuesta.token, archivo, { contentType: archivo.type });
      if (error) {
        await cancelarAction(respuesta.archivoId);
        fallas.push(`"${original.name}" no se pudo subir. Revisa tu conexión e intenta de nuevo.`);
        continue;
      }
      subidos++;
    }

    setSubiendo(null);
    setErrores(fallas);
    if (camara.current) camara.current.value = "";
    if (selector.current) selector.current.value = "";
    if (subidos) {
      await terminarAction();
      router.refresh();
    }
  }

  const claseBoton = `inline-flex items-center gap-2 rounded-lg bg-white font-semibold text-slate-700 ring-1 ring-slate-300 transition hover:bg-slate-50 disabled:opacity-60 ${
    compacto ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm"}`;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {/* En el celular abre la cámara trasera; en la computadora abre el selector de archivos. */}
        <input ref={camara} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1}
          onChange={(e) => subir(e.target.files)} aria-label="Tomar foto" />
        <input ref={selector} type="file" accept={soloFotos ? "image/*" : "image/*,application/pdf"} multiple={!unaSola}
          className="sr-only" tabIndex={-1}
          onChange={(e) => subir(e.target.files)} aria-label="Adjuntar archivo" />
        <button type="button" className={claseBoton} disabled={!!subiendo} onClick={tomarFoto}>
          <Camera className="h-4 w-4" aria-hidden />
          Tomar foto
        </button>
        <button type="button" className={claseBoton} disabled={!!subiendo} onClick={() => selector.current?.click()}>
          <Paperclip className="h-4 w-4" aria-hidden />
          {soloFotos ? (compacto ? "Elegir" : "Elegir foto") : "Adjuntar foto o PDF"}
        </button>
        <span className="text-xs text-slate-500" role="status">
          {subiendo ?? (compacto ? "" : soloFotos ? "Fotos de hasta 10 MB" : "Fotos o PDF de hasta 10 MB")}
        </span>
      </div>
      {camaraWeb && (
        <CamaraWeb onCerrar={() => setCamaraWeb(false)}
          onFoto={(archivo) => { setCamaraWeb(false); subir([archivo]); }} />
      )}
      {errores.length > 0 && (
        <ul role="alert" className="space-y-1 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {errores.map((e, i) => <li key={i}>{e}</li>)}
        </ul>
      )}
    </div>
  );
}
