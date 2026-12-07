import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { SUPABASE_KEY, SUPABASE_URL } from "./config";

/** Cliente de Supabase para componentes de servidor y acciones. */
export async function crearClienteServidor() {
  const almacen = await cookies();
  // Supabase lee la hora (Date.now) para revisar si la sesión venció.
  // io() le avisa a Next.js que esto se calcula en cada visita, no al prerenderizar.
  await io();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => almacen.getAll(),
      setAll: (lista) => {
        try {
          lista.forEach(({ name, value, options }) => almacen.set(name, value, options));
        } catch {
          // Llamado desde un componente de servidor: el proxy renueva la sesión.
        }
      },
    },
  });
}
