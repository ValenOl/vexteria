'use server'

import { redirect } from 'next/navigation'
import { clienteDeServidor } from '@/lib/supabase/servidor'

/** Igual que el cambio de contraseña del Perfil: esto abre la bandeja de un
    cliente, no un foro. */
const LARGO_MINIMO_CLAVE = 10

/**
 * Crear la cuenta de alguien a quien invitaron.
 *
 * ⚠️ LA INVITACIÓN NO SE COMPRUEBA ACÁ. La comprueba la base: un trigger sobre
 * `auth.users` rechaza el alta si no hay una invitación vigente para ese mail
 * (ver `supabase/migrations/*_invitaciones.sql`). Chequearlo también en el
 * panel sería una segunda verdad que se desincroniza, y además dejaría un
 * endpoint público para averiguar qué mails están invitados.
 *
 * Por eso el error es UNO SOLO y no dice cuál fue la causa: «no hay invitación»,
 * «la clave es débil» o «ya existe la cuenta» se ven igual desde afuera. Decir
 * cuál convertiría este formulario en un verificador de qué mails tenemos.
 *
 * Tampoco entra directo: Supabase manda un mail de confirmación, y recién al
 * confirmarlo el trigger suma a la persona al negocio. Hasta entonces la cuenta
 * existe pero no ve nada.
 */
export async function registrarse(formulario: FormData) {
  const email = String(formulario.get('email') ?? '').trim().toLowerCase()
  const password = String(formulario.get('password') ?? '')
  const nombre = String(formulario.get('nombre') ?? '').trim().slice(0, 80)

  if (!email || !password) redirect('/registro?error=faltan')
  if (password.length < LARGO_MINIMO_CLAVE) redirect('/registro?error=clave')

  const supabase = await clienteDeServidor()
  const { error } = await supabase.auth.signUp({
    email,
    password,
    /* `nombre` viaja en la metadata y el trigger `crear_perfil` lo copia a
       `profiles`, que es lo que ven los compañeros en vez del mail. */
    options: { data: nombre ? { nombre } : {} },
  })

  if (error) {
    console.error('[registro] no se pudo crear la cuenta', error.message)
    redirect('/registro?error=no')
  }

  redirect('/registro?ok=1')
}
