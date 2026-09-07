import { z } from 'zod'

/**
 * Contrato de chat entre el widget y el core.
 *
 * Esta es la frontera pública del sistema. Todo lo que entra por acá viene de
 * internet abierto y sin autenticar: se valida con Zod, siempre, sin excepción.
 */

/** Tope de caracteres por mensaje (guarda §5 de AGENTS.md).
 *  Nadie escribe una consulta real de 4000 tokens: quien lo intenta, está abusando. */
export const MAX_MESSAGE_LENGTH = 500

export const chatRequestSchema = z.object({
  /** Slug del tenant, ej. "demo-odonto-delvalle" */
  tenant: z.string().min(1).max(64).regex(/^[a-z0-9-]+$/),
  /** UUID generado por el widget y guardado en localStorage. Agrupa la conversación. */
  sessionId: z.uuid(),
  message: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH),
  /**
   * De dónde llegó la visita, calculado por el widget: `utm_source` del link,
   * el dominio que la mandó, o `directo`.
   *
   * El `.catch(undefined)` es deliberado: si llegara un valor raro, el origen
   * se descarta y la conversación sigue. Es un dato de medición, y un dato de
   * medición NUNCA puede tumbar una charla con un cliente.
   */
  origen: z
    .string()
    .max(40)
    .regex(/^[a-z0-9._-]+$/)
    .optional()
    .catch(undefined),
})

export type ChatRequest = z.infer<typeof chatRequestSchema>

/**
 * Códigos de error del core. El widget decide qué mensaje mostrarle a la persona
 * según el código — nunca muestra el detalle técnico.
 */
export const CHAT_ERRORS = {
  INVALID_REQUEST: 'invalid_request',
  TENANT_NOT_FOUND: 'tenant_not_found',
  TENANT_DISABLED: 'tenant_disabled',
  ORIGIN_NOT_ALLOWED: 'origin_not_allowed',
  RATE_LIMITED: 'rate_limited',
  /** Circuit breaker de presupuesto: el tenant agotó su cuota diaria (§5). */
  BUDGET_EXCEEDED: 'budget_exceeded',
  UPSTREAM_ERROR: 'upstream_error',
} as const

export type ChatErrorCode = (typeof CHAT_ERRORS)[keyof typeof CHAT_ERRORS]

export interface ChatErrorBody {
  error: ChatErrorCode
  /** Mensaje ya redactado para mostrarle a la persona. Nunca detalle técnico. */
  message: string
}

/**
 * Config pública del tenant: lo que el widget necesita para pintarse ANTES
 * del primer mensaje. Acá no va nada sensible — esto lo ve cualquiera.
 */
export interface TenantPublicConfig {
  slug: string
  name: string
  /** Primer mensaje que muestra el chat, ya escrito para ese rubro. */
  greeting: string
  /** Sugerencias clickeables. Bajan muchísimo la fricción del primer mensaje. */
  suggestions: string[]
  accentColor: string
  /** true → el widget muestra el cartel "Demo". Regla de honestidad, §7. */
  isDemo: boolean
}
