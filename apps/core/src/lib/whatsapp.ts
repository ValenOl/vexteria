import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { Redis } from '@upstash/redis'
import { and, conversations, desc, eq, getDb, inArray, tenants, type Tenant } from '@vexteria/db'
import { env } from '../env.js'

/**
 * WHATSAPP (Cloud API de Meta): lo que la ruta `/v1/whatsapp/webhook` necesita
 * y que no es "generar la respuesta".
 *
 * La idea de fondo: WhatsApp es OTRA PUERTA al mismo core, no otro producto.
 * El negocio, el prompt, las tools y el estado `humano` son los mismos que en
 * el widget. Lo único que cambia es por dónde entra el mensaje y por dónde sale
 * la respuesta.
 */

/* ───────────────────────────── firma de Meta ──────────────────────────── */

/**
 * ¿El POST lo mandó Meta? Meta firma el cuerpo CRUDO con la clave secreta de
 * la app (HMAC-SHA256) y la manda en `X-Hub-Signature-256: sha256=<hex>`.
 *
 * ⚠️ Se firma el texto tal cual llegó. Si se parsea y se vuelve a serializar,
 * el JSON cambia de espacios u orden y la firma no coincide nunca.
 *
 * Sin esto, cualquiera que conozca la URL podría hacerle decir al bot lo que
 * quiera en el WhatsApp de un negocio, y gastarle el presupuesto.
 */
export function firmaValida(cuerpo: string, cabecera: string | undefined, secreto: string): boolean {
  if (!cabecera?.startsWith('sha256=')) return false
  const esperada = createHmac('sha256', secreto).update(cuerpo, 'utf8').digest()
  const recibida = Buffer.from(cabecera.slice('sha256='.length), 'hex')
  return recibida.length === esperada.length && timingSafeEqual(recibida, esperada)
}

/* ──────────────────────────── lo que manda Meta ─────────────────────────── */

/** Sólo los campos que se usan. El payload real trae mucho más. */
export interface WebhookPayload {
  object?: string
  entry?: Array<{
    changes?: Array<{
      field?: string
      value?: {
        metadata?: { phone_number_id?: string; display_phone_number?: string }
        contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>
        /** Lo que escribió un cliente. */
        messages?: MensajeEntrante[]
        /**
         * COEXISTENCIA: lo que el DUEÑO escribió desde su app de WhatsApp
         * Business en ese mismo número. Llega con `field: 'smb_message_echoes'`.
         * Es la señal de que una persona tomó el chat y el bot se tiene que callar.
         */
        message_echoes?: MensajeEntrante[]
      }
    }>
  }>
}

export interface MensajeEntrante {
  id: string
  from?: string
  /** En los ecos del dueño: a qué cliente le escribió. */
  to?: string
  timestamp?: string
  type: string
  text?: { body?: string }
  button?: { text?: string }
  interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } }
}

/** El texto de un mensaje, si lo tiene. Audio, fotos y stickers devuelven null. */
export function textoDe(m: MensajeEntrante): string | null {
  const t =
    m.text?.body ??
    m.button?.text ??
    m.interactive?.button_reply?.title ??
    m.interactive?.list_reply?.title ??
    null
  return t?.trim() ? t.trim() : null
}

/* ───────────────────────── sesión de cada cliente ───────────────────────── */

/**
 * El `session_id` de la conversación, armado a partir del número del cliente.
 *
 * La tabla pide un uuid (el widget genera uno y lo guarda en el navegador). En
 * WhatsApp no hay navegador, pero sí un número fijo: se arma un uuid v5
 * DETERMINÍSTICO con el número del negocio y el del cliente. El mismo cliente
 * escribiendo mañana cae en la misma conversación, sin guardar nada aparte.
 */
export function sessionIdWhatsapp(phoneNumberId: string, waId: string): string {
  const h = createHash('sha1').update(`vexter:whatsapp:${phoneNumberId}:${waId}`).digest()
  h[6] = (h[6]! & 0x0f) | 0x50 // versión 5
  h[8] = (h[8]! & 0x3f) | 0x80 // variante RFC 4122
  const x = h.subarray(0, 16).toString('hex')
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`
}

/* ─────────────────────── de qué negocio es el mensaje ───────────────────── */

/** Minúsculas y sin tildes: "Cabañas" y "cabanas" tienen que dar lo mismo. */
export function normalizar(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

export type Eleccion =
  | { tipo: 'negocio'; tenant: Tenant }
  /** Varios negocios comparten el número y todavía no se sabe cuál quiere. */
  | { tipo: 'menu'; opciones: Tenant[] }
  | { tipo: 'ninguno' }

/**
 * Elige el negocio que atiende este mensaje.
 *
 * Con un solo negocio en el número (el caso de un cliente), es ese y listo.
 * Con varios (el número de demos), en este orden:
 *   1. si el mensaje nombra la palabra de una demo, esa (sirve para cambiar);
 *   2. si no, la última demo con la que habló esta persona;
 *   3. si no, un menú para que elija.
 */
export async function elegirNegocio(
  phoneNumberId: string,
  sessionId: string,
  texto: string,
): Promise<Eleccion> {
  const db = getDb()
  const candidatos = await db
    .select()
    .from(tenants)
    .where(and(eq(tenants.whatsappPhoneNumberId, phoneNumberId), eq(tenants.status, 'active')))

  if (candidatos.length === 0) return { tipo: 'ninguno' }
  if (candidatos.length === 1) return { tipo: 'negocio', tenant: candidatos[0]! }

  const t = normalizar(texto)
  const porPalabra = candidatos.find(
    (c) => c.whatsappKeyword && t.includes(normalizar(c.whatsappKeyword)),
  )
  if (porPalabra) return { tipo: 'negocio', tenant: porPalabra }

  const [ultima] = await db
    .select({ tenantId: conversations.tenantId })
    .from(conversations)
    .where(
      and(
        eq(conversations.sessionId, sessionId),
        inArray(
          conversations.tenantId,
          candidatos.map((c) => c.id),
        ),
      ),
    )
    .orderBy(desc(conversations.lastMessageAt))
    .limit(1)
  const anterior = ultima && candidatos.find((c) => c.id === ultima.tenantId)
  if (anterior) return { tipo: 'negocio', tenant: anterior }

  return { tipo: 'menu', opciones: candidatos.filter((c) => c.whatsappKeyword) }
}

/** El texto del menú del número de demos. No se guarda: no es parte de ninguna charla. */
export function textoMenu(opciones: Tenant[]): string {
  const lineas = opciones.map((o) => `• *${o.whatsappKeyword}*: ${o.name}`)
  return [
    '¡Hola! Este es el número de demos de Vexter IA. ¿Qué negocio querés probar? Escribí una palabra:',
    ...lineas,
  ].join('\n')
}

/* ─────────────────────────── no contestar dos veces ─────────────────────── */

const redis = new Redis({ url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN })

/**
 * true la PRIMERA vez que se ve este id de mensaje; false si ya se procesó.
 *
 * Meta reintenta el webhook si tardamos o fallamos, y a veces manda el mismo
 * mensaje dos veces aunque hayamos contestado bien. Sin esto, el cliente recibe
 * dos respuestas y se pagan dos llamadas al modelo.
 *
 * Si Upstash falla, se procesa igual: es peor no contestar que contestar dos veces.
 */
export async function primeraVez(messageId: string): Promise<boolean> {
  try {
    const r = await redis.set(`vexter:wa:msg:${messageId}`, 1, { nx: true, ex: 60 * 60 * 24 })
    return r === 'OK'
  } catch (error) {
    console.error('[whatsapp] no se pudo chequear duplicados', error)
    return true
  }
}

/* ─────────────────────────────── mandar ─────────────────────────────── */

function urlMensajes(phoneNumberId: string): string {
  return `https://graph.facebook.com/${env.WHATSAPP_GRAPH_VERSION}/${phoneNumberId}/messages`
}

/**
 * Manda un texto al cliente. Sólo sirve dentro de las 24 h desde su último
 * mensaje (la "ventana de atención"), que es siempre el caso acá: el bot sólo
 * habla cuando le escriben. Escribirle primero necesitaría una plantilla
 * aprobada por Meta, y eso no está.
 *
 * ⚠️ Argentina: se le contesta al `wa_id` tal cual llega (549...). Con el
 * número de PRUEBA de Meta a veces hay que cargar el destinatario sin el 9;
 * ver docs/whatsapp.md.
 */
export async function mandarTexto(phoneNumberId: string, waId: string, cuerpo: string): Promise<void> {
  if (!env.WHATSAPP_ACCESS_TOKEN) throw new Error('Falta WHATSAPP_ACCESS_TOKEN')
  const res = await fetch(urlMensajes(phoneNumberId), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: waId,
      type: 'text',
      // WhatsApp corta en 4096 caracteres. El bot escribe 2 a 4 oraciones,
      // pero si algún día se va de largo, mejor cortado que rebotado.
      text: { body: cuerpo.slice(0, 4000), preview_url: false },
    }),
  })
  if (!res.ok) {
    throw new Error(`Meta respondió ${res.status}: ${(await res.text()).slice(0, 500)}`)
  }
}

/**
 * Marca el mensaje como leído (los dos tildes azules) y muestra "escribiendo…"
 * mientras el modelo piensa. Es cosmético: si falla, no se corta nada.
 */
export async function marcarLeidoYEscribiendo(phoneNumberId: string, messageId: string): Promise<void> {
  if (!env.WHATSAPP_ACCESS_TOKEN) return
  try {
    await fetch(urlMensajes(phoneNumberId), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        status: 'read',
        message_id: messageId,
        typing_indicator: { type: 'text' },
      }),
    })
  } catch (error) {
    console.warn('[whatsapp] no se pudo marcar como leído', error)
  }
}
