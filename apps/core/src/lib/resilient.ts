/**
 * Cadena de modelos con respaldo automático.
 *
 * El problema real, visto en producción: Google devuelve **503 "high demand"**
 * cuando un modelo está saturado. El AI SDK reintenta con backoff, y la persona
 * se come 17 segundos de pantalla en blanco para terminar sin respuesta.
 *
 * Y `streamText` NO tira esos errores: los mete adentro del stream. Desde
 * afuera, un modelo caído se ve exactamente igual que un stream que termina
 * sin texto. Ese es el síntoma que detectamos acá.
 *
 * Estrategia: se pide el primer fragmento con texto. Si no llega ninguno, el
 * modelo falló y se pasa al siguiente de la cadena. Como todavía no se le
 * mandó nada al navegador, el cambio es invisible para la persona.
 */
export async function streamWithFallback(
  modelIds: string[],
  make: (modelId: string) => ReadableStream<string>,
): Promise<{ stream: ReadableStream<string>; modelId: string } | null> {
  for (const modelId of modelIds) {
    const reader = make(modelId).getReader()

    // Se buscan fragmentos hasta encontrar uno con contenido real. Un modelo
    // caído cierra el stream de una sin haber emitido nada.
    let firstChunk: string | undefined
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        if (value && value.length > 0) {
          firstChunk = value
          break
        }
      }
    } catch (error) {
      console.error('[llm] el stream falló al arrancar', { modelId, error })
    }

    if (firstChunk === undefined) {
      console.warn(`[llm] "${modelId}" no devolvió nada — probando el siguiente de la cadena`)
      void reader.cancel().catch(() => {})
      continue
    }

    // Se rearma el stream: primero el fragmento ya consumido, después el resto.
    const stream = new ReadableStream<string>({
      start(controller) {
        controller.enqueue(firstChunk)
      },
      async pull(controller) {
        const { done, value } = await reader.read()
        if (done) controller.close()
        else controller.enqueue(value)
      },
      cancel(reason) {
        void reader.cancel(reason).catch(() => {})
      },
    })

    return { stream, modelId }
  }

  return null
}
