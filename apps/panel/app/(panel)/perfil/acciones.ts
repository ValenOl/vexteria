'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@supabase/supabase-js'
import { clienteDeServidor } from '@/lib/supabase/servidor'
import { jwksDelProyecto } from '@/lib/supabase/claves'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/supabase/entorno'
import { mandarRecuperacion } from '@/lib/supabase/recuperacion'
import { ROLES, type Rol } from '@/lib/datos/roles'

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

/** Un mail con forma de mail. No prueba que exista: eso lo prueba el mail de
    confirmación cuando la persona se registra. */
const FORMA_DE_MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * ¿Supabase exige confirmar el mail al registrarse?
 *
 * Las invitaciones sólo son seguras SI la respuesta es sí: sin confirmación,
 * cualquiera crea por la API la cuenta de un mail invitado y el trigger la suma
 * al negocio (ver la cabecera de la migración de invitaciones). En vez de
 * confiar en que nadie apague ese ajuste, se le PREGUNTA a Supabase antes de
 * cada invitación: `/auth/v1/settings` es público y `mailer_autoconfirm` dice
 * si las cuentas nacen ya confirmadas.
 *
 * FALLA CERRADO: si no se puede consultar, o la respuesta es rara, se devuelve
 * `false` y no se invita. Es preferible negar una invitación legítima un rato
 * que dejar abierto el agujero.
 */
async function confirmacionDeMailExigida(): Promise<boolean> {
  try {
    const r = await fetch(`${SUPABASE_URL()}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_ANON_KEY() },
      signal: AbortSignal.timeout(5000),
      cache: 'no-store',
    })
    if (!r.ok) return false
    const s = (await r.json()) as { mailer_autoconfirm?: unknown }
    return s.mailer_autoconfirm === false
  } catch {
    return false
  }
}

/**
 * Le manda a `email` el link de acceso de Supabase (el mail que sale por Resend
 * desde no-reply@vexter.com.ar, con la plantilla que apunta a /auth/confirmar).
 * Si la cuenta no existe, Supabase la crea en ese momento, y el trigger
 * `exigir_invitacion` sólo lo deja si hay una invitación vigente.
 *
 * ⚠️ CON UN CLIENTE APARTE Y NO CON `clienteDeServidor()`, y es obligatorio.
 * El cliente de servidor lleva la sesión del DUEÑO en las cookies y usa el
 * flujo PKCE: pedir el link con él guardaría el `code_verifier` en el
 * navegador del que invita, y el link sólo funcionaría ahí, no en el del
 * invitado. Este cliente no guarda nada y no toca la sesión de nadie. El link
 * que llega usa `token_hash`, que se verifica en cualquier navegador.
 *
 * Supabase deja pedir un link por mail cada 60 segundos: si se reenvía antes,
 * vuelve error y la pantalla lo dice.
 */
async function mandarLinkDeAcceso(email: string): Promise<boolean> {
  const suelto = createClient(SUPABASE_URL(), SUPABASE_ANON_KEY(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  const { error } = await suelto.auth.signInWithOtp({ email, options: { shouldCreateUser: true } })
  if (error) {
    console.error('[perfil] no salió el link de acceso', error.status, error.message)
    return false
  }
  return true
}

/**
 * Invitar a alguien al negocio.
 *
 * Anota la invitación y le MANDA EL MAIL con el link de acceso: la persona hace
 * clic, entra, y en /bienvenida pone su nombre y su contraseña. No hay que
 * pasarle ningún link a mano.
 *
 * Si el mail ya tenía una cuenta confirmada, el trigger
 * `invitar_a_cuenta_existente` la suma al negocio en el acto y no hace falta
 * mandar nada: entra con la contraseña que ya tiene.
 *
 * Todo el control de permisos está en la base (`invitaciones`): sólo un dueño de
 * ESE negocio puede insertar, y la firma (`invitada_por`) la tiene que poner
 * quien está logueado. Acá sólo se normaliza, se manda el mail y se traducen los
 * errores.
 */
export async function invitar(tenantId: string, email: string, rol: Rol): Promise<Resultado> {
  /* La base exige minúsculas y sin espacios (check), así que se normaliza acá:
     "Lucía@Gmail.com " y "lucia@gmail.com" son la misma persona. */
  const limpio = email.trim().toLowerCase()
  if (!FORMA_DE_MAIL.test(limpio)) return { ok: false, error: 'Ese mail no parece válido.' }
  if (!ROLES.some((r) => r.valor === rol)) return { ok: false, error: 'Elegí un rol.' }

  const id = await miId()
  if (!id) return { ok: false, error: 'Se venció la sesión. Entrá de nuevo.' }

  if (!(await confirmacionDeMailExigida())) {
    console.error(
      '[perfil] invitar rechazado: Supabase no exige confirmar el mail (o no se pudo consultar). ' +
        'Auth → Sign In / Providers → Email → "Confirm email" tiene que estar prendido.',
    )
    return {
      ok: false,
      error: 'Las invitaciones están apagadas por un problema de configuración. Avisale a Vexter.',
    }
  }

  const supabase = await clienteDeServidor()

  /* Una invitación VENCIDA del mismo mail chocaría con el índice único y no
     dejaría volver a invitar. Se limpia antes; la política de delete es la
     misma del dueño, así que si no lo sos, esto no borra nada. */
  await supabase
    .from('invitaciones')
    .delete()
    .eq('tenant_id', tenantId)
    .eq('email', limpio)
    .lt('vence_en', new Date().toISOString())

  const { data: anotada, error } = await supabase
    .from('invitaciones')
    .insert({ tenant_id: tenantId, email: limpio, rol, invitada_por: id })
    .select('id')
    .single()

  if (error || !anotada) {
    if (error?.code === '23505') {
      return { ok: false, error: 'Ya hay una invitación pendiente para ese mail. Podés reenviarla.' }
    }
    if (error?.code === '42501') {
      return { ok: false, error: 'Sólo el dueño del negocio puede invitar.' }
    }
    console.error('[perfil] no se pudo invitar', error)
    return { ok: false, error: 'No se pudo invitar. Probá de nuevo.' }
  }

  revalidatePath('/perfil')

  /* Si la persona ya tenía cuenta, el trigger la sumó y borró la invitación en
     el mismo insert. El `RETURNING` igual devuelve la fila, así que se pregunta
     si sigue existiendo. */
  const { data: sigue } = await supabase
    .from('invitaciones')
    .select('id')
    .eq('id', anotada.id)
    .maybeSingle()
  if (!sigue) {
    return { ok: true, mensaje: `${limpio} ya tenía cuenta: quedó sumado al negocio.` }
  }

  if (!(await mandarLinkDeAcceso(limpio))) {
    return {
      ok: false,
      error: 'La invitación quedó anotada, pero el mail no salió. Probá "Reenviar" en un minuto.',
    }
  }
  return { ok: true, mensaje: `Listo. Le mandamos el mail a ${limpio}.` }
}

/**
 * Mandarle a alguien del equipo un link para poner una contraseña nueva (la
 * perdió, o nunca terminó la bienvenida).
 *
 * Es el mail de RECUPERACIÓN de Supabase y le llega a la persona, no al dueño:
 * el dueño no ve el link ni puede entrar con él. Por eso alcanza con chequear
 * acá que quien lo pide sea dueño de ESE negocio (o staff) y que la persona
 * sea de ese negocio; lo que se protege es que no se use para mandarle mails
 * a cualquiera desde vexter.com.ar.
 */
export async function mandarAcceso(userId: string, tenantId: string): Promise<Resultado> {
  const id = await miId()
  if (!id) return { ok: false, error: 'Se venció la sesión. Entrá de nuevo.' }

  const supabase = await clienteDeServidor()
  /* Todo por RLS: si no compartís el negocio, estas consultas vienen vacías. */
  const [{ data: yo }, { data: soyStaff }, { data: miembro }, { data: perfil }] = await Promise.all([
    supabase.from('tenant_members').select('rol').eq('tenant_id', tenantId).eq('user_id', id).maybeSingle(),
    supabase.from('profiles').select('es_staff').eq('id', id).maybeSingle(),
    supabase.from('tenant_members').select('user_id').eq('tenant_id', tenantId).eq('user_id', userId).maybeSingle(),
    supabase.from('profiles').select('email').eq('id', userId).maybeSingle(),
  ])

  if (yo?.rol !== 'owner' && !soyStaff?.es_staff) {
    return { ok: false, error: 'Sólo el dueño del negocio puede mandar el link.' }
  }
  if (!miembro || !perfil?.email) return { ok: false, error: 'Esa persona no está en este negocio.' }

  if (!(await mandarRecuperacion(perfil.email as string))) {
    return { ok: false, error: 'No salió. Supabase deja un mail por minuto: probá en un rato.' }
  }
  return { ok: true, mensaje: `Le mandamos el link a ${perfil.email}.` }
}

/** Volver a mandar el mail de una invitación pendiente (se venció el link de
    1 hora, cayó en spam, lo borró). La invitación en sí dura 7 días. */
export async function reenviarInvitacion(invitacionId: string): Promise<Resultado> {
  const id = await miId()
  if (!id) return { ok: false, error: 'Se venció la sesión. Entrá de nuevo.' }

  const supabase = await clienteDeServidor()
  /* RLS: sólo el dueño de ese negocio la ve. Si no la ve, no hay a quién mandar. */
  const { data: inv } = await supabase
    .from('invitaciones')
    .select('email, vence_en')
    .eq('id', invitacionId)
    .maybeSingle()

  if (!inv) return { ok: false, error: 'Esa invitación ya no existe.' }
  if (new Date(inv.vence_en as string).getTime() <= Date.now()) {
    return { ok: false, error: 'La invitación venció. Cancelala e invitá de nuevo.' }
  }

  if (!(await mandarLinkDeAcceso(inv.email as string))) {
    return { ok: false, error: 'No salió. Supabase deja un mail por minuto: probá en un rato.' }
  }
  return { ok: true, mensaje: 'Mail reenviado.' }
}

/** Anular una invitación pendiente. Si la persona ya la usó no hay nada que
    anular: la invitación se consume sola al confirmar el mail. */
export async function cancelarInvitacion(invitacionId: string): Promise<Resultado> {
  const id = await miId()
  if (!id) return { ok: false, error: 'Se venció la sesión. Entrá de nuevo.' }

  const supabase = await clienteDeServidor()
  const { error } = await supabase.from('invitaciones').delete().eq('id', invitacionId)

  if (error) {
    console.error('[perfil] no se pudo cancelar la invitación', error)
    return { ok: false, error: 'No se pudo cancelar. ¿Seguís siendo dueño de ese negocio?' }
  }

  revalidatePath('/perfil')
  return { ok: true, mensaje: 'Invitación cancelada.' }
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
