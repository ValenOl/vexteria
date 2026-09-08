import { tool, type ToolSet } from 'ai'
import { z } from 'zod'
import { sendPedidoAlert } from '../alert.js'
import { savePedido } from '../pedidos.js'
import type { ToolContext } from './index.js'

/**
 * La tool que cumple la promesa del mensaje de venta: "toman los pedidos de
 * turno con nombre y teléfono, para que después ustedes los confirmen".
 *
 * Hasta que existió, el visitante escribía "el martes a la mañana me viene
 * bien, soy Laura Gimenez, 3571-445566", el bot contestaba amablemente y el
 * dato se perdía. Cero pedidos guardados en 51 conversaciones de demo, con casi
 * todas terminando en un pedido de turno. Ese era EL agujero del producto.
 *
 * REGLA QUE NO SE NEGOCIA: esto NO agenda ni reserva. No tenemos la agenda del
 * negocio ni sabemos qué hay libre. Se toma el pedido y el negocio confirma. La
 * `description` y el valor de retorno están redactados para que el modelo no
 * pueda confundirse: lo que le devolvemos no es una confirmación, es el texto
 * de lo que tiene que decir.
 *
 * `tenantId` y `sessionId` NO son argumentos del modelo: vienen del contexto de
 * la request. Si estuvieran en el `inputSchema`, el modelo podría inventarlos, y
 * un pedido atribuido al negocio equivocado es peor que no tenerlo.
 */
// El tipo de retorno se anota a mano por la misma razón que en
// `agendar-llamada.ts`: sin esto TypeScript intenta nombrar el tipo inferido de
// `tool()` a través de una ruta de `.pnpm/` y falla con TS2742.
export function tomarPedido(ctx: ToolContext): ToolSet[string] {
  return tool({
    description:
      'Registra el PEDIDO de turno de la persona para que el negocio lo confirme después. ' +
      'NO reserva ni confirma nada: no tenés la agenda del negocio. ' +
      'Llamala cuando tengas los cuatro datos: nombre, contacto, qué servicio quiere y cuándo le viene bien.',

    inputSchema: z.object({
      nombre: z.string().min(2).describe('Cómo se llama la persona'),
      contacto: z.string().min(5).describe('Teléfono o mail, tal cual lo escribió'),
      servicio: z
        .string()
        .min(2)
        .describe(
          'Qué pidió, en pocas palabras: "limpieza", "clase de prueba de funcional", "visita al NOR-133"',
        ),
      preferencia: z
        .string()
        .min(2)
        .describe('Cuándo le viene bien, en sus palabras: "el martes a la mañana", "después de las 18"'),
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
          notas: input.notas,
        })

        // El aviso sale solo la primera vez. Si la conversación corrige el
        // horario, los datos se actualizan pero no se duplica el mail.
        //
        // Va envuelto aparte a propósito: que Resend esté caído no puede
        // romperle la conversación a la persona. El pedido YA está guardado, el
        // aviso es la comodidad. Queda en el log y nada más.
        if (inserted) {
          try {
            await sendPedidoAlert({
              tenant: {
                slug: ctx.tenantSlug,
                name: ctx.tenantName,
                alertEmail: ctx.alertEmail,
              },
              nombre: input.nombre,
              contacto: input.contacto,
              servicio: input.servicio,
              preferencia: input.preferencia,
              notas: input.notas,
            })
          } catch (error) {
            console.error('[tools] no se pudo avisar del pedido', {
              slug: ctx.tenantSlug,
              error,
            })
          }
        }

        return {
          pedido_registrado: true,
          confirmado: false,
          decile:
            'Que ya tomaste el pedido y que del negocio lo contactan para confirmarle el turno. ' +
            'NO le digas que quedó agendado, ni que lo esperan ese día, ni que hay lugar: eso no lo sabés.',
        }
      } catch (error) {
        // Si falla el guardado hay que decirlo, no fingir que salió bien: la
        // persona se iría creyendo que el negocio la va a llamar y no la va a
        // llamar nadie. Mentirle es peor que pedirle el dato por otra vía.
        console.error('[tools] no se pudo guardar el pedido', {
          slug: ctx.tenantSlug,
          error,
        })

        return {
          pedido_registrado: false,
          confirmado: false,
          decile:
            'Que tuviste un problema para registrar el pedido y que por favor llame o escriba al negocio directamente.',
        }
      }
    },
  })
}
