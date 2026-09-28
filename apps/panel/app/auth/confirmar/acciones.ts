'use server'

import { redirect } from 'next/navigation'
import type { EmailOtpType } from '@supabase/supabase-js'
import { clienteDeServidor } from '@/lib/supabase/servidor'

const TIPOS: EmailOtpType[] = ['email', 'signup', 'magiclink', 'invite']

/**
 * Canjear el link del mail por una sesión.
 *
 * `verifyOtp` con `token_hash` funciona en cualquier navegador (no depende de
 * un `code_verifier` guardado en el del que invitó). Si verifica, la sesión
 * queda en las cookies de ESTE navegador.
 *
 * El `refreshSession` de después es necesario: la confirmación dispara el
 * trigger `preparar_primera_entrada`, que marca `pendiente_bienvenida` en la
 * metadata, pero el token que devuelve `verifyOtp` puede haberse armado antes
 * de ese cambio. Refrescar trae uno nuevo, leído de la base, con la marca
 * adentro: es la que el proxy mira para mandar a /bienvenida.
 */
export async function confirmar(formulario: FormData) {
  const tokenHash = String(formulario.get('token_hash') ?? '')
  const tipo = String(formulario.get('type') ?? '') as EmailOtpType

  if (!tokenHash || !TIPOS.includes(tipo)) redirect('/login?error=link')

  const supabase = await clienteDeServidor()
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: tipo })
  if (error) {
    console.error('[confirmar] link inválido o vencido', error.status, error.message)
    redirect('/login?error=link')
  }

  await supabase.auth.refreshSession()
  /* /bienvenida decide: si falta nombre y contraseña se queda, si no, a la bandeja. */
  redirect('/bienvenida')
}
