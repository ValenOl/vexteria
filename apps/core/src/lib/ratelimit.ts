import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { env } from '../env.js'

/**
 * Rate limiting (guarda §5 de AGENTS.md).
 *
 * Las demos son endpoints públicos, sin login, con publicidad paga apuntándoles.
 * Esto no protege solo el gasto: protege que la demo SIGA VIVA cuando el cliente
 * real la abre en medio de la campaña.
 */

const redis = new Redis({
  url: env.UPSTASH_REDIS_REST_URL,
  token: env.UPSTASH_REDIS_REST_TOKEN,
})

/** Ventana deslizante: 15 mensajes cada 10 minutos por IP y por tenant. */
const limiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(15, '10 m'),
  analytics: true,
  prefix: 'vexter:rl',
})

export async function checkRateLimit(tenantSlug: string, ip: string) {
  // La clave incluye el tenant: alguien abusando de una demo no deja sin
  // servicio a las otras.
  return limiter.limit(`${tenantSlug}:${ip}`)
}

/**
 * IP del cliente detrás del proxy de Vercel.
 * `x-forwarded-for` puede traer una cadena: la primera es la real.
 */
export function clientIp(headers: Headers): string {
  const fwd = headers.get('x-forwarded-for')
  const first = fwd?.split(',')[0]?.trim()
  return first || headers.get('x-real-ip') || '0.0.0.0'
}
