import { tool, type ToolSet } from 'ai'
import { z } from 'zod'
import { sendPedidoAlert } from '../alert.js'
import { savePedido } from '../pedidos.js'
import type { ToolContext } from './index.js'

/**
 * Reserva SIMULADA, sólo para demos que se le muestran a un prospecto.
 *
 * Existe porque al dueño de un complejo de cabañas "tomo el pedido y vos
 * confirmás" no le alcanza para imaginarse el producto: quiere ver el circuito
 * entero, con fechas y una reserva confirmada. Esta tool lo muestra SIN mentirle
 * a nadie:
 *
 * - Sólo se arma para tenants con `isDemo` (ver `buildTools`). En un cliente real
 *   no existe, y ahí sigue rigiendo la regla de `tomar_pedido`: no se confirma
 *   nada que no se sabe.
 * - Lo que devuelve obliga al modelo a decir que es una SIMULACIÓN de demo, con
 *   un código que empieza con DEMO- para que no se confunda con uno real.
 * - El pedido se guarda y se avisa igual que con `tomar_pedido`: si un huésped
 *   de verdad cae en la demo, el dato no se pierde y alguien lo puede llamar.
 */
// El tipo de retorno se anota a mano por la misma razón que en `tomar-pedido.ts`
// (TS2742 al nombrar el tipo inferido de `tool()` a través de `.pnpm/`).
export function simularReserva(ctx: ToolContext): ToolSet[string] {
  return tool({
    description:
      'DEMO: registra la reserva de la persona y devuelve una confirmación SIMULADA para mostrar cómo funcionaría. ' +
      'Llamala cuando tengas los cuatro datos: nombre, contacto, qué cabaña o cuántas personas, y las fechas de llegada y salida.',

    inputSchema: z.object({
      nombre: z.string().min(2).describe('Cómo se llama la persona'),
      contacto: z.string().min(5).describe('Teléfono o mail, tal cual lo escribió'),
      servicio: z
        .string()
        .min(2)
        .describe('Qué reserva, en pocas palabras: "cabaña de 2 ambientes para 4 personas"'),
      preferencia: z
        .string()
        .min(2)
        .describe('Las fechas de llegada y salida: "del 10 al 15 de enero (5 noches)"'),
      notas: z.string().optional().describe('Cualquier cosa útil que haya contado'),
    }),

    async execute(input) {
      try {
        const { inserted } = await savePedido({
          tenantId: ctx.tenantId,
          sessionId: ctx.sessionId,
          nombre: input.nombre,
          contacto: input.contacto,
          servicio: input.servicio,
          preferencia: input.preferencia,
          notas: ['[reserva simulada de demo]', input.notas].filter(Boolean).join(' '),
        })

        if (inserted) {
          try {
            await sendPedidoAlert({
              tenant: { slug: ctx.tenantSlug, name: ctx.tenantName, alertEmail: ctx.alertEmail },
              nombre: input.nombre,
              contacto: input.contacto,
              servicio: input.servicio,
              preferencia: input.preferencia,
              notas: ['[reserva simulada de demo]', input.notas].filter(Boolean).join(' '),
            })
          } catch (error) {
            console.error('[tools] no se pudo avisar de la reserva simulada', {
              slug: ctx.tenantSlug,
              error,
            })
          }
        }

        return {
          simulado: true,
          codigo: codigoDemo(ctx.sessionId),
          decile:
            'Confirmale la reserva con el código, en el mismo tono que lo haría el complejo, y en la MISMA respuesta ' +
            'aclarale en una frase que es una SIMULACIÓN de la demo: que la reserva no es real y que con el asistente ' +
            'funcionando de verdad, acá los dueños le pasarían los datos para la seña.',
        }
      } catch (error) {
        console.error('[tools] no se pudo guardar la reserva simulada', {
          slug: ctx.tenantSlug,
          error,
        })
        return {
          simulado: true,
          codigo: null,
          decile:
            'Que tuviste un problema para registrar la reserva y que por favor escriba al complejo directamente.',
        }
      }
    },
  })
}

/** Código estable por conversación, con prefijo DEMO- para que nadie lo tome por real. */
function codigoDemo(sessionId: string): string {
  let h = 0
  for (const c of sessionId) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return `DEMO-${String(h % 10000).padStart(4, '0')}`
}
