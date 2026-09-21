import { getDb, pedidos, sql } from '@vexteria/db'

/**
 * Pedidos de turno que toma el asistente de un tenant.
 *
 * Es la acción central del producto y la que el mensaje de venta promete:
 * "toman los pedidos de turno con nombre y teléfono, para que después ustedes
 * los confirmen". Ojo con esa segunda mitad: acá NO se agenda nada. Se guarda
 * lo que la persona pidió para que el negocio lo confirme.
 *
 * No hay scoring como en `leads`: un pedido de turno no se prioriza por
 * temperatura, se atiende. Todos valen lo mismo y todos hay que devolverlos.
 */

export interface PedidoInput {
  tenantId: string
  sessionId: string
  nombre: string
  contacto: string
  servicio: string
  preferencia: string
  notas?: string
}

/**
 * Guarda el pedido. Idempotente por (tenant_id, session_id).
 *
 * Devuelve `inserted: true` solo la primera vez, para que el llamador decida si
 * manda el aviso: una conversación que corrige el horario no tiene que generar
 * dos mails al consultorio. `xmax = 0` es el truco de Postgres para distinguir
 * INSERT de UPDATE en un upsert, el mismo que usa `saveLead`.
 */
export async function savePedido(input: PedidoInput): Promise<{ inserted: boolean }> {
  const db = getDb()

  const result = await db.execute<{ inserted: boolean }>(sql`
    INSERT INTO ${pedidos} (tenant_id, session_id, nombre, contacto, servicio, preferencia, notas)
    VALUES (${input.tenantId}, ${input.sessionId}, ${input.nombre}, ${input.contacto},
            ${input.servicio}, ${input.preferencia}, ${input.notas ?? null})
    ON CONFLICT (tenant_id, session_id) DO UPDATE SET
      nombre = EXCLUDED.nombre,
      contacto = EXCLUDED.contacto,
      servicio = EXCLUDED.servicio,
      preferencia = EXCLUDED.preferencia,
      notas = EXCLUDED.notas,
      updated_at = now()
    RETURNING (xmax = 0) AS inserted
  `)

  /* postgres-js devuelve el array directo, sin `.rows` (decisión O). */
  return { inserted: result[0]?.inserted ?? false }
}
