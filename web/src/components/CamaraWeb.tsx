// Sin "use client": solo lo usa SubirArchivos (que ya es de navegador) y recibe funciones como props.
import { useEffect, useRef, useState } from "react";
import { Camera, RotateCcw, X } from "lucide-react";

type Estado =
  | { fase: "abriendo" }
  | { fase: "viendo" }
  | { fase: "capturada"; url: string; archivo: File }
  | { fase: "error"; mensaje: string };

function mensajeError(e: unknown): string {
  const nombre = e instanceof DOMException ? e.name : "";
  if (nombre === "NotAllowedError" || nombre === "SecurityError") {
    return "El navegador no dio permiso para usar la cámara. Actívalo en el candado de la barra de direcciones o usa “Adjuntar foto o PDF”.";
  }
  if (nombre === "NotFoundError" || nombre === "OverconstrainedError") {
    return "No se encontró una cámara en este equipo. Usa “Adjuntar foto o PDF”.";
  }
  if (nombre === "NotReadableError") return "La cámara la está usando otra aplicación. Ciérrala e intenta de nuevo.";
  return "No se pudo abrir la cámara. Usa “Adjuntar foto o PDF”.";
}

/**
 * Ventana con la cámara web (computadoras). Muestra la vista previa, captura,
 * deja repetir y entrega la foto como archivo JPEG. Apaga la cámara al cerrar.
 */
export function CamaraWeb({ onFoto, onCerrar }: { onFoto: (archivo: File) => void; onCerrar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const flujo = useRef<MediaStream | null>(null);
  const [estado, setEstado] = useState<Estado>({ fase: "abriendo" });

  useEffect(() => {
    dialogo.current?.showModal();
    let cancelado = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("", "NotFoundError");
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        if (cancelado) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        flujo.current = stream;
        if (video.current) {
          video.current.srcObject = stream;
          await video.current.play().catch(() => {});
        }
        setEstado({ fase: "viendo" });
      } catch (e) {
        if (!cancelado) setEstado({ fase: "error", mensaje: mensajeError(e) });
      }
    })();
    return () => {
      cancelado = true;
      flujo.current?.getTracks().forEach((t) => t.stop());
      flujo.current = null;
    };
  }, []);

  // Libera la vista previa de la foto capturada.
  useEffect(() => () => {
    if (estado.fase === "capturada") URL.revokeObjectURL(estado.url);
  }, [estado]);

  function capturar() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const lienzo = document.createElement("canvas");
    lienzo.width = v.videoWidth;
    lienzo.height = v.videoHeight;
    lienzo.getContext("2d")?.drawImage(v, 0, 0);
    lienzo.toBlob((blob) => {
      if (!blob) return;
      const hora = new Date().toLocaleString("sv-SE").replace(/[: ]/g, "-");
      const archivo = new File([blob], `foto-${hora}.jpg`, { type: "image/jpeg" });
      setEstado({ fase: "capturada", url: URL.createObjectURL(blob), archivo });
    }, "image/jpeg", 0.9);
  }

  const boton =
    "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition disabled:opacity-60";

  return (
    <dialog ref={dialogo} onCancel={(e) => { e.preventDefault(); onCerrar(); }}
      className="m-auto w-[min(92vw,720px)] rounded-xl bg-white p-0 shadow-xl backdrop:bg-slate-900/60">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="text-sm font-semibold text-slate-900">Tomar foto con la cámara</h2>
        <button type="button" onClick={onCerrar} className="rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Cerrar">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>

      <div className="bg-slate-900">
        {/* El video se queda montado (oculto) para que "Repetir" no apague la cámara. */}
        <video ref={video} playsInline muted
          className={`max-h-[60vh] w-full object-contain ${estado.fase === "viendo" ? "" : "hidden"}`} />
        {estado.fase === "capturada" && (
          // Vista previa local de la foto recién tomada.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={estado.url} alt="Foto capturada" className="max-h-[60vh] w-full object-contain" />
        )}
        {estado.fase === "abriendo" && (
          <p className="p-10 text-center text-sm text-slate-300">Abriendo la cámara… Si el navegador lo pide, dale permiso.</p>
        )}
        {estado.fase === "error" && <p role="alert" className="p-8 text-center text-sm text-red-200">{estado.mensaje}</p>}
      </div>

      <div className="flex justify-end gap-2 px-4 py-3">
        {estado.fase === "capturada" ? (
          <>
            <button type="button" onClick={() => setEstado({ fase: "viendo" })}
              className={`${boton} bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50`}>
              <RotateCcw className="h-4 w-4" aria-hidden />
              Repetir
            </button>
            <button type="button" onClick={() => onFoto(estado.archivo)}
              className={`${boton} bg-red-600 text-white hover:bg-red-700`}>
              Usar esta foto
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={onCerrar} className={`${boton} text-slate-600 hover:bg-slate-100`}>Cancelar</button>
            <button type="button" onClick={capturar} disabled={estado.fase !== "viendo"}
              className={`${boton} bg-red-600 text-white hover:bg-red-700`}>
              <Camera className="h-4 w-4" aria-hidden />
              Capturar
            </button>
          </>
        )}
      </div>
    </dialog>
  );
}
