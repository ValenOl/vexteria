import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './entorno'

/**
 * El cliente de Supabase para Server Components, Server Actions y Route
 * Handlers. Lleva la sesión del usuario en las cookies, así que cada consulta
 * viaja con su JWT y RLS filtra en la base.
 *
 * Es `async` porque en Next 16 `cookies()` es asíncrono.
 */
export async function clienteDeServidor() {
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
}
