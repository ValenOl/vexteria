import { z } from 'zod'

/**
 * Variables de entorno, validadas al arrancar.
 *
 * Si falta una, el proceso muere ACÁ con un mensaje claro — no dentro de una
 * request a las 3 de la mañana con un `undefined` incomprensible.
 */
const schema = z.object({
  DATABASE_URL: z.string().min(1),

  /* ── Vertex AI (capa LLM, ver apps/core/src/lib/llm.ts) ────────────────────
     Se usa Vertex y no la Gemini API de AI Studio porque en Argentina esta
     última exige prepago con tarjeta antes de tocar cualquier crédito. Vertex
     consume los créditos del Google Developer Program directo. docs/decisiones.md. */
  GOOGLE_VERTEX_PROJECT: z.string().min(1),
  GOOGLE_VERTEX_LOCATION: z.string().default('us-central1'),
  /** JSON del service account, en base64. Se arma con:
   *  `base64 -w0 vertex-sa.json`
   *  Va en base64 para no escapar los `\n` de la private key en el .env. */
  GOOGLE_VERTEX_CREDENTIALS_B64: z.string().min(1),

  UPSTASH_REDIS_REST_URL: z.string().url(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1),

  /** Modelo por defecto. Ver AGENTS.md §4 para costos.
   *  El lite es el PRIMARIO a propósito: medido 1.4s vs 3.2s, 3x más barato, y
   *  con las preguntas reales del consultorio respondió igual de bien o mejor
   *  (más conciso y empujando al turno). Ver decisión E en docs/decisiones.md. */
  VEXTER_MODEL: z.string().default('gemini-2.5-flash-lite'),
  /** Modelos de respaldo, separados por coma. Se prueban en orden.
   *  Vertex rebota con 429 (cuota) o 503 (saturación); sin respaldo, la demo
   *  queda muerta justo cuando la campaña está corriendo.
   *  En Vertex se usan ids versionados/GA: son estables, no como los alias
   *  de AI Studio que se pudrían. */
  VEXTER_MODEL_FALLBACK: z.string().default('gemini-2.5-flash'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),

  /* ── Alerta del circuit breaker por mail (§5) ─────────────────────────────
     Opcionales: si no están, el aviso se saltea con un warn en el log en vez
     de tirar el proceso. En producción tienen que estar los tres. Resend:
     una API key, y el `from` sobre un dominio verificado (vexter.com.ar). */
  RESEND_API_KEY: z.string().min(1).optional(),
  ALERT_EMAIL_FROM: z.string().min(1).optional(),
  ALERT_EMAIL_TO: z.string().email().optional(),

  /** Dónde reserva la llamada quien llega por el bot de vexter.com.ar.
   *  Con default como `PUBLIC_CORE_URL`: es un dato público y estable, así que
   *  el core arranca sin configurar nada y se pisa con la env si cambia. */
  CALCOM_BOOKING_URL: z.string().url().default('https://cal.com/valentin-olivero'),

  /** La segunda puerta: WhatsApp. Este mercado vive ahí (de los 7 sitios de la
   *  ronda 1, los 7 publican WhatsApp y solo 4 un mail). Reservar un slot en
   *  Cal.com es mucho pedir para un consultorio; mandar un mensaje no es nada.
   *  Se ofrece SIEMPRE junto al link de Cal.com, nunca en lugar del lead ya
   *  guardado: primero se captura, después se elige la puerta.
   *  Sin configurar, el bot ofrece solo Cal.com y no se rompe nada. */
  WHATSAPP_URL: z
    .string()
    .url()
    .optional()
    .describe('Link wa.me con el número de Valentín, ej. https://wa.me/549...'),

  /* ── WhatsApp (Cloud API de Meta, ruta /v1/whatsapp/webhook) ────────────────
     Opcionales: sin ellas la ruta responde 503 y el resto del core sigue igual.
     Cómo se consiguen, en docs/whatsapp.md. */
  /** Lo inventás vos y lo pegás igual en Meta, al configurar el webhook. */
  WHATSAPP_VERIFY_TOKEN: z.string().min(1).optional(),
  /** "Clave secreta de la app" en Meta. Con esto se comprueba que el mensaje viene de Meta. */
  WHATSAPP_APP_SECRET: z.string().min(1).optional(),
  /** Token permanente de un usuario del sistema con permiso whatsapp_business_messaging. */
  WHATSAPP_ACCESS_TOKEN: z.string().min(1).optional(),
  /** Versión de la Graph API. Se sube a mano cuando Meta anuncia que vence. */
  WHATSAPP_GRAPH_VERSION: z.string().default('v23.0'),
})

const parsed = schema.safeParse(process.env)

if (!parsed.success) {
  console.error('❌ Variables de entorno inválidas:')
  // Una línea por variable con el motivo real. `treeifyError` anida tanto que
  // la consola de Node lo colapsa en "[Array]" y no te enterás de nada.
  for (const issue of parsed.error.issues) {
    console.error(`   • ${issue.path.join('.') || '(raíz)'}: ${issue.message}`)
  }
  console.error(`   Archivo esperado: ${process.cwd()}/../../.env`)
  throw new Error('Configuración inválida — revisá tu .env')
}

export const env = parsed.data
