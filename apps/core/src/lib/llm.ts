import { createGoogleVertex } from '@ai-sdk/google-vertex'
import type { EmbeddingModel, LanguageModel } from 'ai'
import { env } from '../env.js'

/**
 * Capa de LLM (decisión A6 de AGENTS.md).
 *
 * Todo el core habla con el modelo A TRAVÉS de este módulo. Nadie más importa
 * `@ai-sdk/google-vertex`. Cambiar de proveedor = cambiar este archivo, nada más.
 *
 * ── Por qué Vertex AI y no la Gemini API (AI Studio) ──────────────────────────
 * Argentina es país de "prepago" para la Gemini API: exige cargar saldo con
 * tarjeta antes de poder usar NADA, incluso los créditos gratis del Google
 * Developer Program. Vertex AI (`aiplatform.googleapis.com`) NO tiene esa
 * restricción: los mismos créditos se consumen directo, sin tarjeta. Probado
 * el 2026-09-02 (informe de facturación: $0.88 de Vertex AI cubiertos 100% por
 * el crédito). Decisión registrada en docs/decisiones.md.
 *
 * El auth cambia: Vertex usa service account, no API key. El JSON de la cuenta
 * de servicio viaja en `GOOGLE_VERTEX_CREDENTIALS_B64` (base64) para no pelear
 * con los `\n` de la private key dentro del .env.
 */

function serviceAccount(): { client_email: string; private_key: string } {
  let json: string
  try {
    json = Buffer.from(env.GOOGLE_VERTEX_CREDENTIALS_B64, 'base64').toString('utf8')
  } catch {
    throw new Error('GOOGLE_VERTEX_CREDENTIALS_B64 no es base64 válido')
  }

  let parsed: { client_email?: string; private_key?: string }
  try {
    parsed = JSON.parse(json)
  } catch {
    throw new Error('GOOGLE_VERTEX_CREDENTIALS_B64 decodifica pero no es JSON válido')
  }

  if (!parsed.client_email || !parsed.private_key) {
    throw new Error('El JSON del service account no tiene client_email / private_key')
  }
  return { client_email: parsed.client_email, private_key: parsed.private_key }
}

const vertex = createGoogleVertex({
  project: env.GOOGLE_VERTEX_PROJECT,
  location: env.GOOGLE_VERTEX_LOCATION,
  googleAuthOptions: { credentials: serviceAccount() },
})

export function chatModel(modelId: string): LanguageModel {
  return vertex(modelId)
}

/**
 * Modelos a intentar, en orden. El segundo entra solo si el primero falla.
 *
 * `preferido` es el override del tenant (columna `tenants.model`). Existe por
 * una razón medida: `gemini-2.5-flash-lite` no llama las tools de forma
 * confiable, y la cadena no lo salva sola porque el lite no falla, contesta
 * igual pero mal. El tenant que usa tools tiene que poder pedir otro modelo.
 * Sin override, se usa `VEXTER_MODEL` como siempre.
 */
export function modelChain(preferido?: string | null): string[] {
  const fallbacks = env.VEXTER_MODEL_FALLBACK.split(',')
    .map((m) => m.trim())
    .filter(Boolean)
  const primero = preferido?.trim() || env.VEXTER_MODEL
  return [...new Set([primero, ...fallbacks])]
}

/**
 * Embeddings para el RAG.
 *
 * `text-embedding-005` es el modelo nativo de Vertex, sale 768 dimensiones por
 * defecto → coincide con `EMBEDDING_DIMENSIONS` y con el schema sin tocar nada.
 * OJO: si ya hubiera embeddings guardados con otro modelo, hay que reindexar.
 * Al 2026-09-02 el RAG todavía no está en producción, así que no hay deuda.
 */
export function embeddingModel(): EmbeddingModel {
  return vertex.textEmbeddingModel('text-embedding-005')
}

/**
 * Dimensiones del vector de embeddings.
 * Debe coincidir con `vector('embedding', { dimensions: N })` del schema.
 */
export const EMBEDDING_DIMENSIONS = 768

/**
 * Precios en USD por millón de tokens (Vertex AI, tier estándar, verificados
 * 2026-09-02 — AGENTS.md §4).
 *
 * En Vertex los ids son GA estables, con ventanas de deprecación largas: no
 * existen los alias `-latest` de AI Studio. Un id fijo acá NO es una bomba de
 * tiempo como lo era en AI Studio.
 */
const PRICING: Record<string, { input: number; output: number }> = {
  'gemini-2.5-flash': { input: 0.3, output: 2.5 },
  'gemini-2.5-flash-lite': { input: 0.1, output: 0.4 },
  'gemini-2.0-flash': { input: 0.15, output: 0.6 },
}

/**
 * Costo real de una respuesta.
 *
 * Los tokens leídos de caché se cobran ~90% más barato, así que se descuentan
 * aparte: si no, el circuit breaker de §5 sobrestima el gasto y corta de más.
 */
export function estimateCostUsd(params: {
  model: string
  inputTokens: number
  outputTokens: number
  cachedInputTokens?: number
}): number {
  const price = PRICING[params.model]
  // Modelo sin precio en la tabla: no adivinamos. Cero es honesto y visible.
  if (!price) return 0

  const cached = params.cachedInputTokens ?? 0
  const fresh = Math.max(0, params.inputTokens - cached)

  const cost =
    (fresh / 1_000_000) * price.input +
    (cached / 1_000_000) * price.input * 0.1 +
    (params.outputTokens / 1_000_000) * price.output

  return Number(cost.toFixed(6))
}
