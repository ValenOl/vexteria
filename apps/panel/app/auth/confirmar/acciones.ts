'use server'

import { redirect } from 'next/navigation'
import type { EmailOtpType } from '@supabase/supabase-js'
import { clienteDeServidor } from '@/lib/supabase/servidor'

const TIPOS: EmailOtpType[] = ['email', 'signup', 'magiclink', 'invite', 'recovery']

/**
 * Canjear el link del mail por una sesión.
 *
 * `verifyOtp` con `token_hash` funciona en cualquier navegador (no depende de
 * un `code_verifier` guardado en el del que invitó). Si verifica, la sesión
 * queda en las cookies de ESTE navegador.
 *
 * Adónde ir lo decide `profiles.bienvenida_pendiente`, que prende el trigger
 * `preparar_primera_entrada` al confirmar el mail. NO la metadata del usuario:
 * GoTrue la reescribe entera justo después de confirmar y la marca se perdía
 * (ver `20260928180000_bienvenida_en_profiles.sql`).
 */
export async function confirmar(formulario: FormData) {
  const tokenHash = String(formulario.get('token_hash') ?? '')
  const tipo = String(formulario.get('type') ?? '') as EmailOtpType

  if (!tokenHash || !TIPOS.includes(tipo)) redirect('/login?error=link')

  const supabase = await clienteDeServidor()
  const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: tipo })
  if (error || !data.user) {
    console.error('[confirmar] link inválido o vencido', error?.status, error?.message)
    redirect('/login?error=link')
  }

  const { data: perfil } = await supabase
    .from('profiles')
    .select('bienvenida_pendiente')
    .eq('id', data.user.id)
    .maybeSingle()

  /* La bienvenida manda: si nunca puso nombre ni contraseña, la pone ahí
     aunque haya llegado por el link de recuperación. Si ya la había hecho y
     viene a recuperar, a elegir la contraseña nueva. */
  if (perfil?.bienvenida_pendiente) redirect('/bienvenida')
  redirect(tipo === 'recovery' ? '/nueva-clave' : '/bandeja')
}
