import { CHAT_ERRORS, type ChatErrorBody } from '@vexteria/shared'
import { Hono } from 'hono'
import { z } from 'zod'
import { mensajesDeHumanoDesde } from '../lib/conversation.js'
import { checkRateLimitConsulta, clientIp } from '../lib/ratelimit.js'
import { findActiveTenant, isOriginAllowed } from '../lib/tenant.js'

export const mensajesRoute = new Hono()

/**
 * GET /v1/mensajes?tenant=…&sessionId=…&desde=…
 *
 * LA MITAD DE SERVIDOR DE LA ENTREGA. El widget pregunta acá si alguien del
 * negocio le contestó desde el panel, mientras la persona espera con el chat
 * abierto. Sin esto, una respuesta escrita en la bandeja se guarda en la base y
 * no llega nunca: el widget sólo habla con el core cuando la persona escribe.
 *
 * DEVUELVE SÓLO LO QUE ESCRIBIÓ UN HUMANO. Las respuestas del bot el widget ya
 * las pintó cuando las recibió; si volvieran por acá, se verían dos veces.
 *
 * ⚠️ LAS MISMAS DEFENSAS QUE `/v1/chat`, NI UNA MENOS. Es un endpoint público
 * sin login que devuelve texto de una conversación, así que:
 *   · valida la entrada, porque viene de internet abierto;
 *   · comprueba que el tenant exista y esté activo;
 *   · comprueba el origen contra la lista del tenant;
 *   · tiene rate limit, aunque con su propio cupo (ver `ratelimit.ts`).
 *
 * EL MODELO DE CONFIANZA ES EL MISMO QUE EL DEL CHAT, y conviene decirlo en voz
 * alta: quien tenga el `sessionId` puede leer lo que le contestaron en ESA
 * conversación. Es el mismo poder que ya tiene para seguir escribiendo en ella.
 * El `sessionId` es un uuid v4 que vive en el localStorage del visitante y no
 * aparece en ninguna URL. No se puede listar ni adivinar: sin el id exacto, de
 * acá no sale nada.
 *
 * NO llama al modelo ni escribe en la base: es un SELECT con índice. Por eso
 * puede tener un cupo mucho más alto que el de mandar un mensaje.
 */
const consultaSchema = z.object({
  tenant: z.string().min(1).max(64),
  sessionId: z.string().uuid(),
  /* Del lado del widget siempre sale un ISO. Si viene cualquier cosa se rechaza
     en vez de caer a "desde el principio de los tiempos", que devolvería la
     conversación entera en cada consulta. */
  desde: z.string().datetime(),
})

function fail(code: ChatErrorBody['error'], message: string, status: 400 | 403 | 404 | 429) {
  return Response.json({ error: code, message } satisfies ChatErrorBody, { status })
}

mensajesRoute.get('/', async (c) => {
  const parsed = consultaSchema.safeParse({
    tenant: c.req.query('tenant'),
    sessionId: c.req.query('sessionId'),
    desde: c.req.query('desde'),
  })
  if (!parsed.success) {
    return fail(CHAT_ERRORS.INVALID_REQUEST, 'Consulta inválida.', 400)
  }
  const { tenant: slug, sessionId, desde } = parsed.data

  /* El tenant y el rate limit no dependen uno del otro: van juntos. */
  const [tenant, rl] = await Promise.all([
    findActiveTenant(slug),
    checkRateLimitConsulta(slug, clientIp((n) => c.req.header(n))),
  ])

  if (!tenant) {
    return fail(CHAT_ERRORS.TENANT_NOT_FOUND, 'Este asistente no está disponible.', 404)
  }
  if (!isOriginAllowed(tenant, c.req.header('origin') ?? null)) {
    return fail(CHAT_ERRORS.ORIGIN_NOT_ALLOWED, 'Este asistente no está disponible acá.', 403)
  }
  if (!rl.success) {
    return fail(CHAT_ERRORS.RATE_LIMITED, 'Demasiadas consultas. Esperá un momento.', 429)
  }

  const mensajes = await mensajesDeHumanoDesde(tenant.id, sessionId, desde)

  /* Sin caché: la gracia es justamente ver lo último. Un proxy que guarde esto
     cinco segundos deja a la persona mirando una respuesta que ya cambió. */
  c.header('Cache-Control', 'no-store')
  return c.json({ mensajes })
})
