'use server'

import { redirect } from 'next/navigation'
import { mandarRecuperacion } from '@/lib/supabase/recuperacion'

const FORMA_DE_MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * "¿Olvidaste tu contraseña?": pide el mail de recuperación.
 *
 * LA RESPUESTA ES SIEMPRE LA MISMA, exista o no la cuenta, y salga o no el
 * mail. Decir "ese mail no está registrado" convertiría esta pantalla en un
 * verificador de qué clientes tenemos (mismo criterio que el login).
 */
export async function pedirRecuperacion(formulario: FormData) {
  const email = String(formulario.get('email') ?? '').trim().toLowerCase()
  if (!FORMA_DE_MAIL.test(email)) redirect('/recuperar?error=mail')

  await mandarRecuperacion(email)
  redirect('/recuperar?enviado=1')
}
