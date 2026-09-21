import { getDb, leads, sql } from '@vexteria/db'

/**
 * Leads del bot calificador de vexteria.com (§"Fase 3").
 *
 * Dos piezas: el scoring (orientativo, para priorizar la bandeja de entrada) y
 * el guardado idempotente.
 */

export type Scoring = 'caliente' | 'tibio' | 'frio'

/**
 * Saca el primer número que aparezca en un texto libre.
 * El volumen lo escribe una persona: "unas 30 por día", "30/40", "un montón".
 */
function primerNumero(texto: string): number | null {
  const m = texto.match(/\d+/)
  return m ? Number(m[0]) : null
}

/**
 * Qué tan caliente está el lead.
 *
 * Es una heurística, no una ciencia: sirve para saber a cuál contestar primero,
 * no para descartar a nadie. Los dos ejes que importan son si YA tiene web (o
 * sea, si hay dónde poner el widget mañana) y cuántas consultas recibe (o sea,
 * si el bot le resuelve un dolor real o es un capricho).
 */
export function scoreLead(p: { tieneWeb: boolean; volumenConsultas: string }): Scoring {
  const texto = p.volumenConsultas.toLowerCase()
  const n = primerNumero(texto)

  const muchas =
    (n !== null && n >= 20) || /much|montón|monton|un rato|todo el día|todo el dia|no doy abasto/.test(texto)
  const pocas = n !== null && n < 10

  if (p.tieneWeb && muchas) return 'caliente'
  if (!p.tieneWeb && pocas) return 'frio'
  return 'tibio'
}

export interface LeadInput {
  tenantId: string
  sessionId: string
  rubro: string
  volumenConsultas: string
  tieneWeb: boolean
  nombre: string
  contacto: string
  notas?: string
}

/**
 * Guarda el lead. Idempotente por (tenant_id, session_id).
 *
 * Devuelve `inserted: true` solo la primera vez. Con eso el llamador decide si
 * manda el mail, así una conversación que llama la tool dos veces no genera dos
 * avisos. `xmax = 0` es el truco de Postgres para distinguir INSERT de UPDATE
 * en un upsert, el mismo que usa `getOrCreateConversation`.
 */
export async function saveLead(
  input: LeadInput,
  scoring: Scoring,
): Promise<{ inserted: boolean }> {
  const db = getDb()

  const result = await db.execute<{ inserted: boolean }>(sql`
    INSERT INTO ${leads} (tenant_id, session_id, rubro, volumen_consultas, tiene_web, nombre, contacto, notas, scoring)
    VALUES (${input.tenantId}, ${input.sessionId}, ${input.rubro}, ${input.volumenConsultas},
            ${input.tieneWeb}, ${input.nombre}, ${input.contacto}, ${input.notas ?? null}, ${scoring})
    ON CONFLICT (tenant_id, session_id) DO UPDATE SET
      rubro = EXCLUDED.rubro,
      volumen_consultas = EXCLUDED.volumen_consultas,
      tiene_web = EXCLUDED.tiene_web,
      nombre = EXCLUDED.nombre,
      contacto = EXCLUDED.contacto,
      notas = EXCLUDED.notas,
      scoring = EXCLUDED.scoring,
      updated_at = now()
    RETURNING (xmax = 0) AS inserted
  `)

  /* postgres-js devuelve el array directo, sin `.rows` (decisión O). */
  return { inserted: result[0]?.inserted ?? false }
}
