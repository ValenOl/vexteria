import { cache } from 'react'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './entorno'

/**
 * El cliente de Supabase para Server Components, Server Actions y Route
 * Handlers. Lleva la sesión del usuario en las cookies, así que cada consulta
 * viaja con su JWT y RLS filtra en la base.
 *
 * Es `async` porque en Next 16 `cookies()` es asíncrono.
 *
 * ENVUELTO EN `cache()` A PROPÓSITO (2026-09-25). `cache()` de React memoiza por
 * REQUEST, así que todas las consultas de una misma pantalla comparten UN cliente
 * en vez de crear uno cada una. Antes eran 8 por pantalla de bandeja, cada uno
 * con su `await cookies()` y su propio envoltorio de fetch, para hablar con el
 * mismo Supabase con la misma sesión.
 *
 * No cambia la seguridad: el alcance de `cache()` es el request, así que dos
 * usuarios distintos NUNCA comparten cliente. Y sigue siendo la sesión del que
 * pide la que viaja en cada consulta, que es lo que hace funcionar a RLS.
 */
export const clienteDeServidor = cache(async () => {
  const cookieStore = await cookies()

  return createServerClient(SUPABASE_URL(), SUPABASE_ANON_KEY(), {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(aPoner) {
        try {
          for (const { name, value, options } of aPoner) {
            cookieStore.set(name, value, options)
          }
        } catch {
          /* Un Server Component no puede escribir cookies, y está bien: el
             refresco de la sesión ya lo hizo `proxy.ts` antes de llegar acá.
             Por eso este catch está vacío a propósito y no es un bug tapado. */
        }
      },
    },
  })
})
