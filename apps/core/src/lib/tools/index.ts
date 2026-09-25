import type { ToolSet } from 'ai'
import { agendarLlamada } from './agendar-llamada.js'
import { derivarAHumano } from './derivar-a-humano.js'
import { tomarPedido } from './tomar-pedido.js'

/**
 * Registro de tools del core (nivel 3 del producto, §4 de AGENTS.md).
 *
 * Un tenant declara en `enabledTools` qué tools puede usar. Los que tienen la
 * lista vacía (las 3 demos) ni se enteran de que esto existe: el core toma la
 * rama de siempre.
 *
 * Las tools se construyen POR REQUEST, no una vez al arrancar, porque necesitan
 * saber de qué tenant y de qué conversación vienen.
 */

/** Lo que la tool sabe de la request, y el modelo no puede tocar. */
export interface ToolContext {
  tenantId: string
  tenantSlug: string
  /** El nombre visible del negocio. Va en el aviso que recibe el dueño. */
  tenantName: string
  /** A qué mail avisarle a ESE negocio. `null` = la casilla interna. */
  alertEmail: string | null
  sessionId: string
}

const REGISTRO = {
  agendar_llamada: agendarLlamada,
  /* Ojo con esta: después de llamarla el bot DEJA DE CONTESTAR en ese hilo.
     Habilitarla en un tenant que no mira el panel deja gente esperando. */
  derivar_a_humano: derivarAHumano,
  tomar_pedido: tomarPedido,
} as const

/** Nombres válidos. Sirve para validar lo que venga de la base. */
export const TOOLS_DISPONIBLES = Object.keys(REGISTRO)

/**
 * Arma el objeto de tools para `generateText` a partir de lo que el tenant
 * tiene habilitado. Un nombre que no existe en el registro se ignora con un
 * warn: un typo en la base no debería tumbar la conversación.
 */
export function buildTools(enabled: readonly string[], ctx: ToolContext): ToolSet {
  const tools: ToolSet = {}

  for (const nombre of enabled) {
    const make = REGISTRO[nombre as keyof typeof REGISTRO]
    if (!make) {
      console.warn('[tools] el tenant pide una tool que no existe', {
        slug: ctx.tenantSlug,
        tool: nombre,
      })
      continue
    }
    tools[nombre] = make(ctx)
  }

  return tools
}
