'use server'

import { revalidatePath } from 'next/cache'
import { clienteDeServidor } from '@/lib/supabase/servidor'
import { jwksDelProyecto } from '@/lib/supabase/claves'
import type { Rol } from '@/lib/datos/roles'

export type Resultado = { ok: true; mensaje?: string } | { ok: false; error: string }

/** El mínimo de Supabase Auth es 6. Se pide más porque esto abre la bandeja de
    un cliente, no un foro. */
const LARGO_MINIMO_CLAVE = 10

async function miId(): Promise<string | null> {
  const supabase = await clienteDeServidor()
  const { data } = await supabase.auth.getClaims(undefined, {
    jwks: (await jwksDelProyecto()) ?? undefined,
  })
  return typeof data?.claims?.sub === 'string' ? data.claims.sub : null
}

/** Tu nombre, que es lo que van a ver tus compañeros en vez de tu mail. */
export async function guardarNombre(nombre: string): Promise<Resultado> {
  const limpio = nombre.trim()
  if (!limpio) return { ok: false, error: 'Poné un nombre.' }
  if (limpio.length > 80) return { ok: false, error: 'Máximo 80 caracteres.' }

  const id = await miId()
  if (!id) return { ok: false, error: 'Se venció la sesión. Entrá de nuevo.' }

  const supabase = await clienteDeServidor()
  /* La política "edito mi perfil" ya impide tocar el de otro, y además impide
     que alguien se haga staff a sí mismo. Acá no se repite ese control. */
  const { error } = await supabase.from('profiles').update({ nombre: limpio }).eq('id', id)
  if (error) {
    console.error('[perfil] no se pudo guardar el nombre', error)
    return { ok: false, error: 'No se pudo guardar. Probá de nuevo.' }
  }

  revalidatePath('/perfil')
  return { ok: true, mensaje: 'Nombre guardado.' }
}

/**
 * Cambiar tu contraseña.
 *
 * ⚠️ EN `next dev` LA CONTRASEÑA QUEDA EN EL LOG DEL SERVIDOR, EN TEXTO PLANO.
 * Next loguea los argumentos de cada Server Action mientras desarrollás:
 *
 *     └─ ƒ cambiarContrasena("loquehayasescrito") in 711ms
 *
 * En producción NO pasa: `next start` no loguea los argumentos. Pero si probás
 * esto en dev, esa clave quedó escrita en la terminal y en cualquier archivo al
 * que se haya redirigido la salida. Cambiala después de probar, y no uses una
 * clave de verdad para probar.
 *
 * No se pide la actual, y es una decisión, no un olvido: `updateUser` corre con
 * la sesión ya validada, así que el que la cambia YA demostró ser el dueño de
 * la cuenta. Pedir la vieja protege contra una sesión robada en una máquina
 * ajena, que es un escenario real; si algún día importa, se agrega. Hoy sería
 * teatro, porque con la sesión abierta también se puede leer toda la bandeja.
 */
export async function cambiarContrasena(nueva: string): Promise<Resultado> {
  if (nueva.length < LARGO_MINIMO_CLAVE) {
    return { ok: false, error: `Mínimo ${LARGO_MINIMO_CLAVE} caracteres.` }
  }

  const supabase = await clienteDeServidor()
  const { error } = await supabase.auth.updateUser({ password: nueva })
  if (error) {
    console.error('[perfil] no se pudo cambiar la contraseña', error)
    return { ok: false, error: error.message }
  }

  return { ok: true, mensaje: 'Contraseña cambiada.' }
}

/**
 * Cambiarle el rol a alguien.
 *
 * ⚠️ NO TE DEJA CAMBIARTE EL TUYO, y esto no es una comodidad: si el único
 * dueño de un negocio se baja a 'viewer', ese negocio se queda SIN dueño y
 * nadie puede volver a invitar ni a arreglarlo desde el panel. Es un bloqueo
 * sin vuelta, y lo único que lo destraba es entrar a la base a mano. RLS no lo
 * puede impedir (para la política sos un owner haciendo algo que un owner
 * puede hacer), así que se impide acá.
 */
export async function cambiarRol(
  userId: string,
  tenantId: string,
  rol: Rol,
): Promise<Resultado> {
  const id = await miId()
  if (!id) return { ok: false, error: 'Se venció la sesión. Entrá de nuevo.' }
  if (userId === id) {
    return { ok: false, error: 'No podés cambiarte el rol a vos mismo. Pedíselo a otro dueño.' }
  }

  const supabase = await clienteDeServidor()
  const { error } = await supabase
    .from('tenant_members')
    .update({ rol })
    .eq('user_id', userId)
    .eq('tenant_id', tenantId)

  if (error) {
    console.error('[perfil] no se pudo cambiar el rol', error)
    return { ok: false, error: 'No se pudo. ¿Seguís siendo dueño de ese negocio?' }
  }

  revalidatePath('/perfil')
  return { ok: true, mensaje: 'Rol cambiado.' }
}

/** Sacar a alguien de un negocio. Misma protección que `cambiarRol`: no podés
    sacarte a vos, porque te dejaría afuera sin forma de volver a entrar. */
export async function sacarDelNegocio(userId: string, tenantId: string): Promise<Resultado> {
  const id = await miId()
  if (!id) return { ok: false, error: 'Se venció la sesión. Entrá de nuevo.' }
  if (userId === id) {
    return { ok: false, error: 'No podés sacarte a vos mismo. Pedíselo a otro dueño.' }
  }

  const supabase = await clienteDeServidor()
  const { error } = await supabase
    .from('tenant_members')
    .delete()
    .eq('user_id', userId)
    .eq('tenant_id', tenantId)

  if (error) {
    console.error('[perfil] no se pudo sacar a la persona', error)
    return { ok: false, error: 'No se pudo. ¿Seguís siendo dueño de ese negocio?' }
  }

  revalidatePath('/perfil')
  return { ok: true, mensaje: 'Listo, ya no tiene acceso.' }
}
