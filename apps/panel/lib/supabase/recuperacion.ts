import { createClient } from '@supabase/supabase-js'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './entorno'

/**
 * El mail de recuperación de Supabase ("poné una contraseña nueva").
 *
 * VIVE ACÁ Y NO EN UN ARCHIVO `'use server'` A PROPÓSITO: todo lo que se
 * exporta de uno de esos se vuelve una acción que cualquier navegador puede
 * llamar con los argumentos que quiera. Esto recibe un mail cualquiera, así que
 * lo llaman sólo las acciones que ya decidieron a quién mandárselo.
 *
 * Mismo cliente SIN sesión que el de las invitaciones: el de servidor usa PKCE
 * y el link sólo andaría en el navegador de quien lo pidió. La plantilla de
 * Supabase lleva a /auth/confirmar con `type=recovery`. Supabase deja un mail
 * por dirección cada 60 segundos.
 */
export async function mandarRecuperacion(email: string): Promise<boolean> {
  const suelto = createClient(SUPABASE_URL(), SUPABASE_ANON_KEY(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  const { error } = await suelto.auth.resetPasswordForEmail(email)
  if (error) {
    console.error('[recuperacion] no salió el mail', error.status, error.message)
    return false
  }
  return true
}
