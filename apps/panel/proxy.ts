import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './lib/supabase/entorno'
import { jwksDelProyecto } from './lib/supabase/claves'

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
 * POR QUÉ `getClaims()` Y NO `getUser()` (2026-09-25, cambio de rendimiento).
 *
 * `getUser()` salía a la red a preguntarle a Supabase Auth si el token vale, y
 * eso costaba 200 a 400ms de CADA request (un pico medido de 1698ms). Como el
 * proxy corre en todas las rutas, ese peaje se pagaba en todas las páginas.
 *
 * `getClaims()` verifica la FIRMA del JWT localmente con la clave pública
 * asimétrica del proyecto (ES256, verificado en el JWKS). No es "confiar en la
 * cookie" como haría `getSession()`: es criptografía, y un token manipulado no
 * pasa. El JWKS se le pasa cacheado a nivel de módulo, porque si no lo iría a
 * buscar en cada request (ver `lib/supabase/claves.ts`).
 *
 * EL REFRESCO DEL TOKEN NO SE PIERDE. `getClaims()` sin argumento llama por
 * dentro a `getSession()`, que si el token está por vencer dispara
 * `_callRefreshToken` y escribe las cookies nuevas por el `setAll` de abajo.
 * Verificado en el `dist` de auth-js 2.117.1, no asumido.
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

  const { data } = await supabase.auth.getClaims(undefined, {
    jwks: (await jwksDelProyecto()) ?? undefined,
  })
  /* `sub` es el id del usuario. Si el token no verifica, `data` viene null. */
  const haySesion = Boolean(data?.claims?.sub)

  const { pathname } = request.nextUrl

  /* `/auth/confirmar` es adonde lleva el link del mail de invitación: se abre
     SIN sesión (la sesión la crea esa página) y también CON sesión, porque el
     que invita puede probar el link en su propio navegador. */
  const esConfirmar = pathname === '/auth/confirmar'

  if (!haySesion && pathname !== '/login' && !esConfirmar) {
    const aLogin = request.nextUrl.clone()
    aLogin.pathname = '/login'
    return NextResponse.redirect(aLogin)
  }

  /* La primera entrada de un invitado: hasta que ponga nombre y contraseña no
     va a ningún otro lado. La marca viaja en el JWT (`user_metadata`), así que
     esto no cuesta una consulta. No es un control de seguridad: el que protege
     es el borrado de la contraseña al confirmar (ver la migración). */
  const metadata = data?.claims?.user_metadata as { pendiente_bienvenida?: unknown } | undefined
  if (
    haySesion &&
    metadata?.pendiente_bienvenida === true &&
    pathname !== '/bienvenida' &&
    !esConfirmar
  ) {
    const aBienvenida = request.nextUrl.clone()
    aBienvenida.pathname = '/bienvenida'
    aBienvenida.search = ''
    return NextResponse.redirect(aBienvenida)
  }

  if (haySesion && pathname === '/login') {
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
