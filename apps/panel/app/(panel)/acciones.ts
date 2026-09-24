'use server'

import { redirect } from 'next/navigation'
import { clienteDeServidor } from '@/lib/supabase/servidor'

/** Cerrar sesión. Va por Server Action y no por un link para que sea un POST:
    un GET que desloguea lo puede disparar cualquier imagen en un mail. */
export async function salir() {
  const supabase = await clienteDeServidor()
  await supabase.auth.signOut()
  redirect('/login')
}
