import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_KEY, SUPABASE_URL, supabaseConfigurado } from "@/lib/supabase/config";

const RUTAS_PUBLICAS = ["/login"];

/**
 * Se ejecuta antes de cada página: renueva la sesión de Supabase y manda a
 * /login a quien no ha iniciado sesión.
 */
export async function proxy(request: NextRequest) {
  const publica = RUTAS_PUBLICAS.some((r) => request.nextUrl.pathname.startsWith(r));
  if (!supabaseConfigurado) {
    return publica ? NextResponse.next() : NextResponse.redirect(new URL("/login", request.url));
  }

  let respuesta = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (lista) => {
        lista.forEach(({ name, value }) => request.cookies.set(name, value));
        respuesta = NextResponse.next({ request });
        lista.forEach(({ name, value, options }) => respuesta.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const conSesion = Boolean(data?.claims);

  if (!conSesion && !publica) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if (conSesion && publica) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  return respuesta;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
