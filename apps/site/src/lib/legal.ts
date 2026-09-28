/**
 * LA TRABA QUE IMPIDE PUBLICAR UN BORRADOR LEGAL.
 *
 * Los textos de /privacidad y /terminos salen de `docs/legal/*.md`, que se
 * escriben con marcas de trabajo: `[COMPLETAR]` (datos que faltan), `[REVISAR]`
 * (dudas para el abogado), `[PENDIENTE ...]` y `[NOTA INTERNA ...]`. Nada de eso
 * puede llegar a vexter.com.ar.
 *
 * Si alguna marca sigue en el texto y el build es el de PRODUCCIÓN en Vercel,
 * el build falla a propósito: Vercel no reemplaza el sitio y sigue mostrando la
 * versión anterior. En local y en las vistas previas de Vercel el borrador se
 * ve entero, con las marcas, para poder revisarlo.
 */
const MARCAS = /\[(COMPLETAR|REVISAR|PENDIENTE|NOTA INTERNA)[^\]]*\]/g

export function exigirTextoFinal(texto: string, archivo: string): void {
  if (process.env.VERCEL_ENV !== 'production') return

  const quedan = [...new Set(texto.match(MARCAS) ?? [])]
  const esBorrador = /BORRADOR para revisión legal/i.test(texto)
  if (!quedan.length && !esBorrador) return

  throw new Error(
    `${archivo} todavía es un borrador y no se publica en producción. ` +
      (esBorrador ? 'Sacá el aviso de BORRADOR del principio. ' : '') +
      (quedan.length ? `Quedan marcas: ${quedan.join(', ')}.` : ''),
  )
}
