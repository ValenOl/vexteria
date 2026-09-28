'use server'

import { revalidatePath } from 'next/cache'
import { clienteDeServidor } from '@/lib/supabase/servidor'

export type Resultado = { ok: true } | { ok: false; error: string }

/**
 * Marcar (o desmarcar) que ya se contactó a un lead o se llamó por un pedido.
 *
 * El panel sólo dice "marcado" o "no": QUIÉN y CUÁNDO los pone el trigger
 * `sellar_contactado` en la base, así que la fecha que se manda acá se descarta.
 * Si el que marca no es dueño ni agente de ese negocio, RLS deja la consulta en
 * 0 filas sin error: por eso se pide el `id` de vuelta y se cuenta.
 */
export async function marcarContactado(
  tabla: 'leads' | 'pedidos',
  id: string,
  marcado: boolean,
  slug: string,
): Promise<Resultado> {
  if (tabla !== 'leads' && tabla !== 'pedidos') return { ok: false, error: 'Tabla inválida.' }

  const supabase = await clienteDeServidor()
  const { data, error } = await supabase
    .from(tabla)
    .update({ contactado_en: marcado ? new Date().toISOString() : null })
    .eq('id', id)
    .select('id')

  if (error) {
    console.error('[cartera] no se pudo marcar', error)
    return { ok: false, error: 'No se pudo guardar. Probá de nuevo.' }
  }
  if (!data?.length) return { ok: false, error: 'No tenés permiso para marcar en este negocio.' }

  revalidatePath(`/negocio/${slug}`)
  return { ok: true }
}
