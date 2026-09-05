import { tool, type ToolSet } from 'ai'
import { z } from 'zod'
import { env } from '../../env.js'
import { sendLeadAlert } from '../alert.js'
import { saveLead, scoreLead } from '../leads.js'
import type { ToolContext } from './index.js'

/**
 * La tool que convierte una charla en un lead (§"Fase 3").
 *
 * Es el nivel 3 del producto: el bot no solo responde, HACE algo. Y lo que hace
 * primero es guardar el lead, no mandar a reservar. La mitad de la gente no
 * reserva nunca, y ese dato es justamente el que no se puede perder.
 *
 * `tenantId` y `sessionId` NO son argumentos del modelo: vienen del contexto de
 * la request. Si los pusiéramos en el `inputSchema`, el modelo podría
 * inventarlos, y un lead atribuido al tenant equivocado es peor que no tenerlo.
 */
// El tipo de retorno se anota a mano a propósito: sin esto, TypeScript intenta
// nombrar el tipo inferido de `tool()` a través de una ruta de `.pnpm/` y falla
// con TS2742 ("cannot be named without a reference to..."). `ToolSet[string]`
// es el tipo que espera el AI SDK y no arrastra rutas internas.
export function agendarLlamada(ctx: ToolContext): ToolSet[string] {
  return tool({
    description:
      'Registra el lead ya calificado y devuelve los links para seguir la charla con un asesor: ' +
      'el de reserva de videollamada y, si está disponible, el de WhatsApp. ' +
      'Llamala SOLO cuando tengas el rubro, el volumen de consultas, si ya tiene web, el nombre y un contacto.',

    inputSchema: z.object({
      rubro: z.string().min(2).describe('De qué es el negocio, ej. "veterinaria"'),
      volumen_consultas: z
        .string()
        .min(1)
        .describe('Cuántas consultas recibe, tal cual lo dijo, ej. "unas 30 por día"'),
      tiene_web: z.boolean().describe('Si el negocio ya tiene página web'),
      nombre: z.string().min(2),
      contacto: z.string().min(5).describe('Mail o teléfono'),
      notas: z.string().optional().describe('Cualquier cosa útil que haya contado'),
    }),

    async execute(input) {
      const scoring = scoreLead({
        tieneWeb: input.tiene_web,
        volumenConsultas: input.volumen_consultas,
      })

      try {
        const { inserted } = await saveLead(
          {
            tenantId: ctx.tenantId,
            sessionId: ctx.sessionId,
            rubro: input.rubro,
            volumenConsultas: input.volumen_consultas,
            tieneWeb: input.tiene_web,
            nombre: input.nombre,
            contacto: input.contacto,
            notas: input.notas,
          },
          scoring,
        )

        // El mail sale solo la primera vez. Si la conversación vuelve a llamar
        // la tool, los datos se actualizan pero no se duplica el aviso.
        if (inserted) {
          await sendLeadAlert({
            rubro: input.rubro,
            volumenConsultas: input.volumen_consultas,
            tieneWeb: input.tiene_web,
            nombre: input.nombre,
            contacto: input.contacto,
            notas: input.notas,
            scoring,
          })
        }
      } catch (error) {
        // Si falla el guardado, la persona igual se merece su link. Perder el
        // lead en la base duele, pero perder la reunión duele más.
        console.error('[tools] no se pudo guardar el lead', {
          slug: ctx.tenantSlug,
          error,
        })
      }

      // Las dos puertas juntas. El lead ya está guardado arriba, así que la
      // persona elige por dónde seguir sin que perdamos el dato si no sigue
      // por ninguna. `whatsapp_url` va solo si está configurada: sin la env,
      // el modelo recibe un objeto con una sola clave y ofrece solo Cal.com.
      return {
        booking_url: env.CALCOM_BOOKING_URL,
        ...(env.WHATSAPP_URL ? { whatsapp_url: env.WHATSAPP_URL } : {}),
      }
    },
  })
}
