'use server'

import { redirect } from 'next/navigation'
import { clienteDeServidor } from '@/lib/supabase/servidor'
import { jwksDelProyecto } from '@/lib/supabase/claves'

/** El mismo mínimo que el cambio de contraseña del Perfil. */
const LARGO_MINIMO_CLAVE = 10

/**
 * La primera entrada de alguien invitado: su nombre y su contraseña.
 *
 * Es OBLIGATORIA por dos razones:
 *   · auditoría: sin nombre, en la lista del negocio aparece sólo un mail, y
 *     sin contraseña la persona no puede volver a entrar sin otro link;
 *   · seguridad: al confirmar el mail el trigger `preparar_primera_entrada`
 *     BORRÓ cualquier contraseña previa (la de un posible intruso que se
 *     registró antes por la API). La única contraseña que vale es la de acá,
 *     puesta por quien demostró ser dueño del mail.
 *
 * ⚠️ En `next dev` la contraseña queda en el log del servidor, como en
 * `cambiarContrasena` del Perfil. En producción no pasa.
 */
export async function completarBienvenida(formulario: FormData) {
  const nombre = String(formulario.get('nombre') ?? '').trim().slice(0, 80)
  const password = String(formulario.get('password') ?? '')

  if (!nombre) redirect('/bienvenida?error=nombre')
  if (password.length < LARGO_MINIMO_CLAVE) redirect('/bienvenida?error=clave')

  const supabase = await clienteDeServidor()
  const { data } = await supabase.auth.getClaims(undefined, {
    jwks: (await jwksDelProyecto()) ?? undefined,
  })
  const id = typeof data?.claims?.sub === 'string' ? data.claims.sub : null
  if (!id) redirect('/login')

  const { error: errorClave } = await supabase.auth.updateUser({ password })
  if (errorClave) {
    console.error('[bienvenida] no se pudo guardar la contraseña', errorClave.message)
    redirect('/bienvenida?error=no')
  }

  /* `nombre` y `bienvenida_pendiente` son las únicas columnas que un usuario
     puede escribir (privilegio de columna), y la política sólo deja la propia
     fila. La marca se apaga recién acá, con la contraseña ya guardada. */
  const { error: errorPerfil } = await supabase
    .from('profiles')
    .update({ nombre, bienvenida_pendiente: false })
    .eq('id', id)
  if (errorPerfil) {
    console.error('[bienvenida] no se pudo guardar el perfil', errorPerfil.message)
    redirect('/bienvenida?error=no')
  }

  redirect('/bandeja')
}
