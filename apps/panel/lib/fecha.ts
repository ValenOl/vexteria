/**
 * Fechas para mostrar.
 *
 * ⚠️ EL SERVIDOR CORRE EN UTC Y VALENTÍN ESTÁ EN UTC-3. Cualquier hora que se
 * muestre va convertida a la zona de Córdoba, si no la bandeja miente por tres
 * horas y es el tipo de error que se descubre tarde ("este mensaje entró a las
 * 3 de la mañana"... no, entró a medianoche).
 */
const ZONA = 'America/Argentina/Cordoba'

const MINUTO = 60_000
const HORA = 60 * MINUTO
const DIA = 24 * HORA

/** "hace 2 min", "hace 1 h", "ayer", "el 14/9". Para la lista de hilos. */
export function haceCuanto(iso: string, ahora = Date.now()): string {
  const delta = ahora - new Date(iso).getTime()

  if (delta < MINUTO) return 'ahora'
  if (delta < HORA) return `hace ${Math.floor(delta / MINUTO)} min`
  if (delta < DIA) {
    const h = Math.floor(delta / HORA)
    return `hace ${h} h`
  }
  if (delta < 2 * DIA) return 'ayer'

  return new Intl.DateTimeFormat('es-AR', {
    day: 'numeric',
    month: 'numeric',
    timeZone: ZONA,
  }).format(new Date(iso))
}

/** "14/9 a las 21:14". Para los mensajes, donde la hora exacta importa. */
export function fechaYHora(iso: string): string {
  return new Intl.DateTimeFormat('es-AR', {
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: ZONA,
  }).format(new Date(iso))
}
