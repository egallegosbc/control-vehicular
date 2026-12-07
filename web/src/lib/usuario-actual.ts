import { redirect } from "next/navigation";
import { crearClienteServidor } from "./supabase/server";
import { moduloDisponible, puede, type Modulo, type Rol } from "./permisos";
import { MENU } from "./navegacion";

export type UsuarioActual = {
  id: string;
  nombre: string;
  correo: string;
  rol: Rol;
  /** Si no está vacío, el usuario solo ve estas sucursales. */
  sucursalesPermitidas: string[];
  empresa: { id: string; nombre: string; modulosActivos: string[] } | null;
};

/** Usuario con sesión, su perfil y su empresa. Si no hay sesión, manda a /login. */
export async function obtenerUsuarioActual(): Promise<UsuarioActual> {
  const supabase = await crearClienteServidor();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const { data: perfil } = await supabase
    .from("perfiles")
    .select("nombre, rol, activo, sucursales_permitidas, empresas(id, nombre, modulos_activos)")
    .eq("id", auth.user.id)
    .maybeSingle();

  if (!perfil || !perfil.activo) redirect("/login?error=sin-perfil");

  const empresa = perfil.empresas as unknown as
    | { id: string; nombre: string; modulos_activos: string[] }
    | null;

  return {
    id: auth.user.id,
    nombre: perfil.nombre,
    correo: auth.user.email ?? "",
    rol: perfil.rol as Rol,
    sucursalesPermitidas: (perfil.sucursales_permitidas as string[] | null) ?? [],
    empresa: empresa
      ? { id: empresa.id, nombre: empresa.nombre, modulosActivos: empresa.modulos_activos ?? [] }
      : null,
  };
}

export function puedeVerModulo(usuario: UsuarioActual, modulo: Modulo): boolean {
  return (
    puede(usuario.rol, modulo, "ver") &&
    (usuario.rol === "super_admin" || moduloDisponible(modulo, usuario.empresa?.modulosActivos ?? []))
  );
}

export function menuDeUsuario(usuario: UsuarioActual) {
  return MENU.filter((e) => e.modulo === null || puedeVerModulo(usuario, e.modulo));
}

/** Para usar al inicio de cada página de módulo. */
export async function exigirModulo(modulo: Modulo): Promise<UsuarioActual> {
  const usuario = await obtenerUsuarioActual();
  if (!puedeVerModulo(usuario, modulo)) redirect("/?error=sin-permiso");
  return usuario;
}
