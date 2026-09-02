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
/**
 * Recibe un lector de cabeceras, no un objeto `Headers`.
 *
 * Depender del tipo `Headers`/`Request` del entorno es acoplarse al host: cada
 * runtime (Node, Vercel, Cloudflare, Bun) los declara distinto y el mismo
 * código que compila en tu máquina revienta en el deploy. Con una función se
 * pasa `c.req.header` de Hono y no hace falta ningún tipo global.
 */
export function clientIp(header: (name: string) => string | undefined): string {
  const fwd = header('x-forwarded-for')
  const first = fwd?.split(',')[0]?.trim()
  return first || header('x-real-ip') || '0.0.0.0'
}
