/** Reglas de archivos adjuntos (fotos y PDF). Servidor y navegador. Ver migración 0700. */

export const TIPOS_ARCHIVO = [
  "image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf",
] as const;

export type TipoArchivo = (typeof TIPOS_ARCHIVO)[number];

/** 10 MB, igual que el límite del bucket en Supabase. */
export const TAMANO_MAXIMO = 10 * 1024 * 1024;

export const EXTENSION: Record<TipoArchivo, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
  "application/pdf": "pdf",
};

export function esTipoArchivo(tipo: string): tipo is TipoArchivo {
  return (TIPOS_ARCHIVO as readonly string[]).includes(tipo);
}

export function esImagen(tipo: string): boolean {
  return tipo.startsWith("image/");
}

export function formatoTamano(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toLocaleString("es-MX", { maximumFractionDigits: 1 })} MB`;
}

/** Lo que el navegador manda antes de subir (el servidor lo valida). */
export type DatosSubida = { nombre: string; tipo: string; tamano: number };

/** Respuesta del servidor: a dónde subir (URL firmada) o por qué no. */
export type RespuestaSubida =
  | { ok: true; archivoId: string; ruta: string; token: string }
  | { ok: false; error: string };

export type ArchivoVista = {
  id: string;
  nombre: string;
  tipo_mime: string;
  tamano: number;
  creado_en: string;
  /** URL temporal (1 hora) para ver o descargar; null si el archivo no se encontró. */
  url: string | null;
};
