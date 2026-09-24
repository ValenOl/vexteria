import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './lib/supabase/entorno'

/**
 * EN NEXT 16 ESTO SE LLAMA PROXY, NO MIDDLEWARE.
 *
 * Mismo comportamiento, nombre nuevo: el archivo es `proxy.ts`, la función se
 * exporta como `proxy` y el matcher sigue yendo en `export const config`.
 * (Ojo: circula la idea de que el config pasó a llamarse `proxyConfig`. En
 * 16.3.6 esa palabra no existe ni en la doc ni en el `dist`. Verificado.)
 *
 * QUÉ HACE Y QUÉ NO
 *
 * Hace dos cosas, las dos baratas:
 *   1. refresca la sesión de Supabase y reescribe las cookies;
 *   2. un chequeo OPTIMISTA: si no hay sesión, redirige al login.
 *
 * NO es la autorización. El proxy corre en TODAS las rutas, incluidas las que
 * Next prefetchea, así que acá no se consulta la base ni se deciden permisos.
 * La verificación de verdad vive en `app/(panel)/layout.tsx`, pegada a los
 * datos, y el aislamiento por tenant lo hace row level security en la base.
 *
 * El `getUser()` de acá es el que dispara el refresco del token, así que la
 * llamada a Supabase Auth es el precio de mantener la sesión viva. Si algún día
 * pesa, la salida es `getClaims()`, que valida el JWT localmente con la clave
 * asimétrica del proyecto y no sale a la red.
 */
export async function proxy(request: NextRequest) {
  let respuesta = NextResponse.next({ request })

  const supabase = createServerClient(SUPABASE_URL(), SUPABASE_ANON_KEY(), {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(aPoner) {
        for (const { name, value } of aPoner) {
          request.cookies.set(name, value)
        }
        /* Se rearma la respuesta para que las cookies nuevas viajen tanto hacia
           el server (request) como hacia el navegador (response). Si se omite
           esto, la sesión se refresca en el aire y se pierde en la vuelta. */
        respuesta = NextResponse.next({ request })
        for (const { name, value, options } of aPoner) {
          respuesta.cookies.set(name, value, options)
        }
      },
    },
  })

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { pathname } = request.nextUrl

  if (!user && pathname !== '/login') {
    const aLogin = request.nextUrl.clone()
    aLogin.pathname = '/login'
    return NextResponse.redirect(aLogin)
  }

  if (user && pathname === '/login') {
    const aBandeja = request.nextUrl.clone()
    aBandeja.pathname = '/bandeja'
    return NextResponse.redirect(aBandeja)
  }

  return respuesta
}

export const config = {
  /* Todo menos los internos de Next y los archivos estáticos: que el proxy
     corra por cada `.svg` es gastar una llamada a Supabase al aire. */
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
