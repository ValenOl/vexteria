/**
 * Banco de pruebas de system prompts.
 *
 * Escribir un prompt y cargarlo en la base para recién ahí ver si sirve es el
 * camino lento. Esto corre una conversación contra los modelos de la cadena y
 * te muestra la respuesta, la latencia y el costo de cada uno, sin tocar Neon
 * ni levantar el core.
 *
 * Sirve sobre todo para decidir si un tenant necesita el modelo caro: el bot
 * del consultorio solo busca datos, pero el del gimnasio tiene que RAZONAR
 * sobre planes. No es la misma exigencia y no tiene por qué ser el mismo modelo.
 *
 * Uso:
 *   pnpm probar:prompt <archivo.json>
 *
 * El archivo lleva { systemPrompt, turnos: [...] } — ver scripts/prompts/.
 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createGoogleVertex } from '@ai-sdk/google-vertex'
import { generateText, type ModelMessage } from 'ai'
import { buildInstructions } from '../src/lib/prompt.js'
import type { Tenant } from '@vexteria/db'

process.loadEnvFile(resolve(import.meta.dirname, '..', '..', '..', '.env'))

const G = '\x1b[32m', C = '\x1b[36m', Y = '\x1b[33m', D = '\x1b[2m', B = '\x1b[1m', X = '\x1b[0m'

/** Precios por millón de tokens, Vertex AI. Espejo de la tabla de lib/llm.ts. */
const PRECIOS: Record<string, { in: number; out: number }> = {
  'gemini-2.5-flash-lite': { in: 0.1, out: 0.4 },
  'gemini-2.5-flash': { in: 0.3, out: 2.5 },
}

const MODELOS = Object.keys(PRECIOS)

interface Caso {
  systemPrompt: string
  /** Mensajes de la persona, en orden. El bot contesta entre uno y otro. */
  turnos: string[]
  /** Si viene, se envuelve el prompt con la guarda de §5 igual que producción
      (`buildInstructions`). Sin esto se prueba el prompt del tenant en crudo. */
  wrapAs?: { name: string; isDemo?: boolean }
}

const archivo = process.argv[2]
if (!archivo) {
  console.error('Falta el archivo del caso. Uso: pnpm probar:prompt <archivo.json>')
  process.exit(1)
}

const caso = JSON.parse(await readFile(archivo, 'utf8')) as Caso

/** El prompt tal cual lo recibe el modelo en producción. */
const systemPrompt = caso.wrapAs
  ? buildInstructions({
      systemPrompt: caso.systemPrompt,
      name: caso.wrapAs.name,
      isDemo: caso.wrapAs.isDemo ?? false,
    } as Tenant)
  : caso.systemPrompt

console.log(`${D}  system prompt: ${systemPrompt.length} caracteres${X}`)

const project = process.env.GOOGLE_VERTEX_PROJECT
const b64 = process.env.GOOGLE_VERTEX_CREDENTIALS_B64
if (!project || !b64) {
  console.error('Faltan GOOGLE_VERTEX_PROJECT o GOOGLE_VERTEX_CREDENTIALS_B64 en .env')
  process.exit(1)
}

const vertex = createGoogleVertex({
  project,
  location: process.env.GOOGLE_VERTEX_LOCATION ?? 'us-central1',
  googleAuthOptions: { credentials: JSON.parse(Buffer.from(b64, 'base64').toString('utf8')) },
})

for (const modelo of MODELOS) {
  console.log(`\n${B}${'━'.repeat(64)}${X}`)
  console.log(`${B}  ${modelo}${X}`)
  console.log(`${B}${'━'.repeat(64)}${X}`)

  const historial: ModelMessage[] = []
  let msTotal = 0
  let costo = 0

  for (const turno of caso.turnos) {
    historial.push({ role: 'user', content: turno })
    console.log(`\n${C}👤 ${turno}${X}`)

    const t0 = Date.now()
    try {
      const r = await generateText({
        model: vertex(modelo),
        system: systemPrompt,
        messages: historial,
        maxOutputTokens: 500,
        maxRetries: 0,
        // Igual que producción: sin razonamiento, que se cobra como salida.
        providerOptions: { vertex: { thinkingConfig: { thinkingBudget: 0 } } },
      })
      const ms = Date.now() - t0
      msTotal += ms

      const p = PRECIOS[modelo]!
      costo +=
        ((r.usage.inputTokens ?? 0) / 1e6) * p.in + ((r.usage.outputTokens ?? 0) / 1e6) * p.out

      historial.push({ role: 'assistant', content: r.text })
      console.log(`\n${G}🤖 ${r.text.trim()}${X}`)
      console.log(`${D}   ${ms}ms · ${r.usage.inputTokens} in / ${r.usage.outputTokens} out${X}`)
    } catch (err) {
      console.log(`\n${Y}✗ ${(err as Error).message.slice(0, 160)}${X}`)
      break
    }
  }

  console.log(
    `\n${B}  Total: ${msTotal}ms · USD ${costo.toFixed(6)} por conversación${X}`,
  )
  console.log(`${D}  (a 1.000 conversaciones: USD ${(costo * 1000).toFixed(2)})${X}`)
}

console.log()
