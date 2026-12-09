/** Datos y validaciones del SAT para facturar (CFDI 4.0). Servidor y navegador. */

export type TipoPersona = "fisica" | "moral";

/** Catálogo c_RegimenFiscal del SAT, con el tipo de persona al que aplica. */
export const REGIMENES_FISCALES: { clave: string; nombre: string; aplica: TipoPersona[] }[] = [
  { clave: "601", nombre: "General de Ley Personas Morales", aplica: ["moral"] },
  { clave: "603", nombre: "Personas Morales con Fines no Lucrativos", aplica: ["moral"] },
  { clave: "605", nombre: "Sueldos y Salarios e Ingresos Asimilados a Salarios", aplica: ["fisica"] },
  { clave: "606", nombre: "Arrendamiento", aplica: ["fisica"] },
  { clave: "607", nombre: "Régimen de Enajenación o Adquisición de Bienes", aplica: ["fisica"] },
  { clave: "608", nombre: "Demás ingresos", aplica: ["fisica"] },
  { clave: "610", nombre: "Residentes en el Extranjero sin Establecimiento Permanente en México", aplica: ["fisica", "moral"] },
  { clave: "611", nombre: "Ingresos por Dividendos (socios y accionistas)", aplica: ["fisica"] },
  { clave: "612", nombre: "Personas Físicas con Actividades Empresariales y Profesionales", aplica: ["fisica"] },
  { clave: "614", nombre: "Ingresos por intereses", aplica: ["fisica"] },
  { clave: "615", nombre: "Régimen de los ingresos por obtención de premios", aplica: ["fisica"] },
  { clave: "616", nombre: "Sin obligaciones fiscales", aplica: ["fisica"] },
  { clave: "620", nombre: "Sociedades Cooperativas de Producción que optan por diferir sus ingresos", aplica: ["moral"] },
  { clave: "621", nombre: "Incorporación Fiscal", aplica: ["fisica"] },
  { clave: "622", nombre: "Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras", aplica: ["fisica", "moral"] },
  { clave: "623", nombre: "Opcional para Grupos de Sociedades", aplica: ["moral"] },
  { clave: "624", nombre: "Coordinados", aplica: ["moral"] },
  { clave: "625", nombre: "Régimen de las Actividades Empresariales con ingresos a través de Plataformas Tecnológicas", aplica: ["fisica"] },
  { clave: "626", nombre: "Régimen Simplificado de Confianza", aplica: ["fisica", "moral"] },
];

export function nombreRegimen(clave: string | null | undefined): string | null {
  const r = REGIMENES_FISCALES.find((x) => x.clave === clave);
  return r ? `${r.clave} · ${r.nombre}` : null;
}

/** RFC genéricos del SAT: público en general y extranjeros. */
export const RFC_GENERICOS = ["XAXX010101000", "XEXX010101000"];

const PATRON_RFC = /^([A-ZÑ&]{3,4})(\d{2})(\d{2})(\d{2})([A-Z\d]{3})$/;

/** Limpia el RFC: mayúsculas, sin espacios ni guiones. */
export function limpiarRfc(valor: string): string {
  return valor.toUpperCase().replace(/[\s-]/g, "");
}

/**
 * Revisa el formato del RFC (no consulta al SAT): 3 letras (moral) o 4 (física),
 * fecha AAMMDD válida y homoclave de 3 caracteres.
 */
export function validarRfc(valor: string): { ok: true; tipo: TipoPersona } | { ok: false; error: string } {
  const rfc = limpiarRfc(valor);
  if (RFC_GENERICOS.includes(rfc)) return { ok: true, tipo: "fisica" };
  const m = PATRON_RFC.exec(rfc);
  if (!m) return { ok: false, error: "El RFC tiene 12 caracteres (persona moral) o 13 (persona física)." };
  const [, letras, aa, mm, dd] = m;
  const mes = Number(mm);
  const dia = Number(dd);
  // El año de 2 dígitos puede ser 19xx o 20xx; se valida con un año bisiesto para no rechazar el 29 de febrero.
  const diasMes = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mes - 1];
  if (!diasMes || dia < 1 || dia > diasMes || (mes === 2 && dia === 29 && Number(aa) % 4 !== 0)) {
    return { ok: false, error: "La fecha dentro del RFC no es válida." };
  }
  return { ok: true, tipo: letras.length === 3 ? "moral" : "fisica" };
}

/** Regímenes que aplican al tipo de persona del RFC (todos si aún no hay RFC válido). */
export function regimenesPara(rfc: string) {
  const r = validarRfc(rfc);
  return r.ok ? REGIMENES_FISCALES.filter((x) => x.aplica.includes(r.tipo)) : REGIMENES_FISCALES;
}
