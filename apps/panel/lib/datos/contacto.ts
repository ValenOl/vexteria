/**
 * CÓMO SE TOCA UN CONTACTO: WhatsApp, llamada o mail.
 *
 * Portado tal cual del viejo `/admin` del core (apagado el 2026-09-28), que es
 * donde se afinó con contactos reales. Funciones puras, sin nada de servidor: las usa un
 * componente cliente (misma trampa que `roles.ts`).
 */

/** Un contacto se toca desde el celular: mail abre el cliente, teléfono llama. */
export function contactoHref(contacto: string): string {
  if (contacto.includes('@')) return `mailto:${contacto}`
  const soloNumeros = contacto.replace(/[^\d+]/g, '')
  return soloNumeros.length >= 6 ? `tel:${soloNumeros}` : '#'
}

/**
 * El número en formato WhatsApp, o null si no es un celular.
 *
 * En Argentina los móviles llevan un 9 después del 54: sin ese 9 es un fijo y
 * el link abriría un chat inexistente, así que en ese caso no se ofrece.
 */
export function whatsappNumero(contacto: string): string | null {
  if (contacto.includes('@')) return null
  let n = contacto.replace(/\D/g, '')
  // Los locales vienen como 3511234567 o con el 15 del medio.
  if (n.length === 10 && n.startsWith('3')) n = `549${n}`
  else if (n.length === 12 && n.startsWith('549')) {
    /* ya está */
  } else if (n.length === 11 && n.startsWith('54')) n = `549${n.slice(2)}`
  else if (n.length === 11 && n.includes('15')) n = `549${n.replace('15', '')}`
  else if (!n.startsWith('549')) return null
  return n.length >= 12 && n.length <= 13 ? n : null
}
