import { tool, type ToolSet } from 'ai'
import { z } from 'zod'
import { sendDerivacionAlert } from '../alert.js'
import { marcarParaHumano } from '../conversation.js'
import type { ToolContext } from './index.js'

/**
 * DERIVAR LA CONVERSACIÓN A UNA PERSONA DEL NEGOCIO.
 *
 * EL AGUJERO QUE TAPA. El prompt le decía al bot "si no lo sabés, ofrecé derivar
 * a una persona", pero no existía ningún mecanismo detrás: el bot lo ofrecía, la
 * persona decía que sí, y no pasaba absolutamente nada. Y el filtro "Esperan
 * persona" de la bandeja nunca se llenaba solo, porque un hilo sólo pasaba a
 * `humano` cuando alguien contestaba desde el panel.
 *
 * HACE TRES COSAS, Y LAS TRES SON NECESARIAS:
 *   1. marca el hilo como `humano`, con lo cual **el bot deja de contestar ahí**;
 *   2. manda un mail al negocio, que es lo que hace que alguien se entere;
 *   3. le dice al modelo que ofrezca ADEMÁS el contacto del negocio.
 *
 * ⚠️ POR QUÉ EL PUNTO 3 NO ES OPCIONAL. Después de esto el bot se calla. Si eso
 * pasa un sábado a la noche y nadie mira el panel hasta el lunes, la persona
 * queda esperando a alguien que no va a venir. Un bot que dice "no sé, llamá al
 * 3571-445566" es MEJOR que uno que promete una respuesta que no llega. La vía
 * alternativa es la red de seguridad de toda esta tool.
 *
 * NO SE LE PIDE EL CONTACTO PARA DERIVAR. Alguien que escribe "quiero hablar con
 * una persona" quiere eso, no un formulario. Si ya lo dio, se aprovecha; si no,
 * se deriva igual y el mail avisa que el chat es la única vía de vuelta.
 *
 * `tenantId` y `sessionId` NO son argumentos del modelo: vienen del contexto,
 * por la misma razón que en `tomar-pedido.ts`.
 */
// El tipo de retorno se anota a mano: sin esto TypeScript intenta nombrar el
// tipo inferido de `tool()` a través de una ruta de `.pnpm/` y falla con TS2742.
export function derivarAHumano(ctx: ToolContext): ToolSet[string] {
  return tool({
    description:
      'Deriva la conversación a una persona del negocio y DEJA DE CONTESTAR vos en este chat. ' +
      'Llamala cuando la persona pide hablar con alguien del negocio, o cuando ya intentaste ' +
      'ayudarla y no podés resolverlo y ella quiere seguir adelante. ' +
      'NO la llames para preguntas que podés contestar, ni apenas dudás de algo: derivar de más ' +
      'deja a la persona esperando cuando vos podrías haberla ayudado en el momento.',

    inputSchema: z.object({
      motivo: z
        .string()
        .min(3)
        .describe(
          'Por qué hay que derivarla, en una frase, para que el del negocio sepa qué mirar antes de abrir el chat',
        ),
      nombre: z.string().optional().describe('Cómo se llama, si lo dijo'),
      contacto: z
        .string()
        .optional()
        .describe(
          'Teléfono o mail, SÓLO si ya lo dio en la conversación. No se lo pidas para derivarla.',
        ),
    }),

    async execute(input) {
      try {
        const { yaEstaba } = await marcarParaHumano(ctx.tenantId, ctx.sessionId)

        /* El aviso sale UNA vez. Si la persona insiste, el hilo ya está en
           `humano` y no se manda otro mail: el que lo tiene que leer ya lo
           tiene en la casilla, y repetirlo sólo lograría que lo ignore.

           Va envuelto aparte a propósito: que Resend esté caído no puede
           romperle la conversación a la persona. El hilo YA está derivado. */
        if (!yaEstaba) {
          try {
            await sendDerivacionAlert({
              tenant: {
                slug: ctx.tenantSlug,
                name: ctx.tenantName,
                alertEmail: ctx.alertEmail,
              },
              motivo: input.motivo,
              nombre: input.nombre,
              contacto: input.contacto,
            })
          } catch (error) {
            console.error('[tools] no se pudo avisar de la derivación', {
              slug: ctx.tenantSlug,
              error,
            })
          }
        }

        return {
          derivada: true,
          decile:
            'Que ya avisaste y que una persona del negocio le va a responder por acá mismo. ' +
            'Y DALE TAMBIÉN el teléfono o el mail del negocio que figura en tus instrucciones, ' +
            'para que pueda escribir por ahí si prefiere no esperar. ' +
            'No prometas un plazo: no sabés cuándo van a leer.',
        }
      } catch (error) {
        /* Si no se pudo marcar el hilo, el bot SIGUE contestando (el paso 6b de
           chat.ts mira el estado, y el estado no cambió). Decirle que ya avisó
           sería mentira: nadie se enteró y nadie va a venir. Mejor que la mande
           por el camino que sí funciona. */
        console.error('[tools] no se pudo derivar a un humano', {
          slug: ctx.tenantSlug,
          error,
        })

        return {
          derivada: false,
          decile:
            'Que no pudiste avisarle al negocio en este momento. ' +
            'Dale el teléfono o el mail del negocio que figura en tus instrucciones ' +
            'para que se contacte directo. NO le digas que ya avisaste.',
        }
      }
    },
  })
}
