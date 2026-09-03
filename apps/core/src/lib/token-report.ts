/**
 * Desglose ESTIMADO de los input-tokens de cada request de chat.
 *
 * Para decidir si vale la pena el context caching (§4 de AGENTS.md) hace falta
 * un número que hoy no tenemos: qué proporción de cada request es el system
 * prompt fijo. Esa es la parte que un cache explícito colapsa al 10% del costo.
 *
 * La API de Gemini solo devuelve el total de input-tokens, no el desglose. Así
 * que se estima por proporción de caracteres y se escala al total real que sí
 * devuelve la API. No es exacto, pero para una relación alcanza y no cuesta una
 * llamada extra a `countTokens` en el camino crítico.
 *
 * Se loguea, no se guarda: es una medición para tomar una decisión, no una
 * métrica de producto. Cuando esté decidido el caching, esto se puede sacar.
 */

interface TokenReport {
  slug: string
  model: string
  /** El system prompt ya armado (buildInstructions). Es el prefijo cacheable. */
  instructions: string
  /** El historial como lo pasa el AI SDK: `content` casi siempre es string,
      pero el tipo admite partes, así que se mide con cuidado. */
  history: readonly { content: unknown }[]
  message: string
  /** Totales REALES que devolvió el modelo. */
  inputTokens: number
  outputTokens: number
  /** Cuánto input ya cubrió el cache implícito de Gemini 2.5 (0 si no pegó). */
  cacheReadTokens: number
}

export function logTokenBreakdown(r: TokenReport): void {
  const len = (c: unknown) => (typeof c === 'string' ? c.length : JSON.stringify(c ?? '').length)
  const promptChars = r.instructions.length
  const historyChars = r.history.reduce((n, m) => n + len(m.content), 0)
  const messageChars = r.message.length
  const totalChars = promptChars + historyChars + messageChars || 1

  // Repartir el total real de input-tokens entre las tres partes según su peso
  // en caracteres. El total es exacto; el reparto es la aproximación.
  const scale = r.inputTokens / totalChars
  const promptTokens = Math.round(promptChars * scale)
  const historyTokens = Math.round(historyChars * scale)
  const messageTokens = Math.round(messageChars * scale)

  const pct = (n: number) => (r.inputTokens ? Math.round((n / r.inputTokens) * 100) : 0)

  console.info('[chat] tokens', {
    slug: r.slug,
    model: r.model,
    input: r.inputTokens,
    output: r.outputTokens,
    cacheRead: r.cacheReadTokens,
    est: { prompt: promptTokens, history: historyTokens, message: messageTokens },
    // Fracción de la request que es prompt fijo: el techo de ahorro de un cache
    // explícito (antes de restarle el ~10% que igual se cobra y el storage).
    cacheableSharePct: pct(promptTokens),
    // Cuánto de esta request YA cubrió el cache implícito de Gemini 2.5.
    implicitHitPct: pct(r.cacheReadTokens),
    // Qué tan buena fue la estimación de 4 chars/token para este request.
    realCharsPerToken: (totalChars / (r.inputTokens || 1)).toFixed(2),
  })
}
