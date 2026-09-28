'use server'

import { redirect } from 'next/navigation'
import { clienteDeServidor } from '@/lib/supabase/servidor'

/** El mismo mínimo que la bienvenida y el Perfil. */
const LARGO_MINIMO_CLAVE = 10

/**
 * Poner la contraseña nueva, después de entrar por el link de recuperación.
 *
 * Después cierra las OTRAS sesiones de la cuenta: si alguien perdió la
 * contraseña porque se la robaron, la sesión del que la robó no tiene que
 * seguir abierta. La de este navegador queda.
 *
 * ⚠️ En `next dev` la contraseña queda en el log del servidor, como en el
 * Perfil. En producción no pasa.
 */
export async function guardarClaveNueva(formulario: FormData) {
  const password = String(formulario.get('password') ?? '')
  if (password.length < LARGO_MINIMO_CLAVE) redirect('/nueva-clave?error=clave')

  const supabase = await clienteDeServidor()
  const { error } = await supabase.auth.updateUser({ password })
  if (error) {
    console.error('[nueva-clave] no se pudo guardar', error.message)
    redirect('/nueva-clave?error=no')
  }

  await supabase.auth.signOut({ scope: 'others' })
  redirect('/bandeja')
}
