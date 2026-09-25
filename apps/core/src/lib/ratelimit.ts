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

/**
 * OTRO limitador, MUCHO más suelto, para la consulta de mensajes nuevos.
 *
 * POR QUÉ NO ALCANZA EL DE ARRIBA. Ese son 15 cada 10 minutos: es el costo de
 * un mensaje, que dispara una llamada al modelo y se paga en dólares. Pero el
 * widget pregunta "¿hay algo nuevo?" cada pocos segundos mientras espera una
 * respuesta humana, y con ese límite se quedaría sin cupo en el primer minuto
 * y ADEMÁS dejaría a la persona sin poder escribir, porque comparten la clave.
 *
 * Una consulta de mensajes es un SELECT con índice y no llama a ningún modelo:
 * cuesta órdenes de magnitud menos. 150 cada 10 minutos da lugar a preguntar
 * cada 6 segundos con margen, y sigue cortando a cualquiera que abuse.
 *
 * El prefijo es distinto a propósito: si compartieran clave, preguntar
 * consumiría el cupo de escribir, que es exactamente lo que hay que evitar.
 */
const limiterConsulta = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(150, '10 m'),
  analytics: true,
  prefix: 'vexter:rl:consulta',
})

export async function checkRateLimit(tenantSlug: string, ip: string) {
  // La clave incluye el tenant: alguien abusando de una demo no deja sin
  // servicio a las otras.
  return limiter.limit(`${tenantSlug}:${ip}`)
}

/** El límite de la consulta de mensajes nuevos. Ver el comentario de arriba. */
export async function checkRateLimitConsulta(tenantSlug: string, ip: string) {
  return limiterConsulta.limit(`${tenantSlug}:${ip}`)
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
