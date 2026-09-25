'use server'

import { revalidatePath } from 'next/cache'
import { clienteDeServidor } from '@/lib/supabase/servidor'
import { jwksDelProyecto } from '@/lib/supabase/claves'

/** Lo más largo que se puede escribir de una. No es un documento, es un chat. */
const LARGO_MAXIMO = 2000

export type ResultadoResponder = { ok: true } | { ok: false; error: string }

/**
 * RESPONDER UN HILO DESDE LA BANDEJA.
 *
 * Hace DOS cosas, y las dos son obligatorias:
 *
 *   1. guarda el mensaje firmado con `autor_id`, para que el hilo diga quién
 *      habló y no muestre "El bot" abajo de algo que escribió una persona;
 *   2. pasa el hilo a `humano` y se lo asigna a quien contestó. **Esto es lo
 *      que hace que el bot se calle**: el core mira `estado` antes de generar
 *      (ver `apps/core/src/routes/chat.ts`, paso 6b). Sin esto, el bot le
 *      seguiría hablando al cliente arriba de la persona que está atendiendo.
 *
 * QUÉ PASA SI FALLA LA SEGUNDA. Se avisa y NO se traga el error, aunque el
 * mensaje ya esté guardado. Es el peor escenario posible: alguien cree que tomó
 * el hilo, el bot sigue contestando, y hay dos voces hablándole al cliente. Es
 * preferible un cartel feo a esa confusión.
 *
 * NO hay verificación de permisos acá a propósito: la hace RLS en la base. La
 * política "owner y agent escriben" exige además que `autor_id` sea el del que
 * escribe, así que nadie puede firmar por otro. Un `viewer` rebota en la base.
 */
export async function responder(
  conversacionId: string,
  texto: string,
): Promise<ResultadoResponder> {
  const contenido = texto.trim()
  if (!contenido) return { ok: false, error: 'Escribí algo antes de mandar.' }
  if (contenido.length > LARGO_MAXIMO) {
    return { ok: false, error: `Son ${contenido.length} caracteres y el máximo es ${LARGO_MAXIMO}.` }
  }

  const supabase = await clienteDeServidor()

  /* Verificación local del JWT: no sale a la red (ver lib/supabase/claves.ts). */
  const { data } = await supabase.auth.getClaims(undefined, {
    jwks: (await jwksDelProyecto()) ?? undefined,
  })
  const autorId = typeof data?.claims?.sub === 'string' ? data.claims.sub : null
  if (!autorId) return { ok: false, error: 'Se venció la sesión. Entrá de nuevo.' }

  /* `role: 'assistant'` porque el que habla es el NEGOCIO, igual que cuando
     habla el bot. Lo que los distingue es `autor_id`. Así el historial que el
     core le manda al modelo sigue siendo coherente si el hilo vuelve al bot. */
  const { error: errorMensaje } = await supabase.from('messages').insert({
    conversation_id: conversacionId,
    role: 'assistant',
    content: contenido,
    autor_id: autorId,
  })

  if (errorMensaje) {
    console.error('[bandeja] no se pudo guardar la respuesta', errorMensaje)
    return { ok: false, error: 'No se pudo guardar el mensaje. Probá de nuevo.' }
  }

  const { error: errorHilo } = await supabase
    .from('conversations')
    .update({ estado: 'humano', asignado_a: autorId })
    .eq('id', conversacionId)

  if (errorHilo) {
    console.error('[bandeja] el mensaje se guardó pero el hilo no pasó a humano', errorHilo)
    return {
      ok: false,
      error: 'Se guardó tu mensaje, pero el hilo no quedó tomado y el bot puede seguir contestando. Avisá.',
    }
  }

  /* La bandeja entera, no sólo este hilo: el orden de la lista y el punto de
     estado cambian con esto. */
  revalidatePath('/bandeja', 'layout')
  return { ok: true }
}
