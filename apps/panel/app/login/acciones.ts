'use server'

import { redirect } from 'next/navigation'
import { clienteDeServidor } from '@/lib/supabase/servidor'

/**
 * Entrar con mail y contraseña.
 *
 * El error se devuelve por la URL y no por excepción a propósito: si esto tira,
 * el usuario ve una pantalla de error de Next en vez de "revisá la contraseña".
 *
 * El mensaje es deliberadamente vago ("no coinciden"), sin decir si el mail
 * existe. Decirlo convierte el login en un verificador de qué clientes tenemos.
 */
export async function entrar(formulario: FormData) {
  const email = String(formulario.get('email') ?? '').trim()
  const password = String(formulario.get('password') ?? '')

  if (!email || !password) {
    redirect('/login?error=faltan')
  }

  const supabase = await clienteDeServidor()
  const { error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    redirect('/login?error=credenciales')
  }

  redirect('/bandeja')
}
