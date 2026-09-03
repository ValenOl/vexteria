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
 *
 * Si el caso declara `tools`, se registran MOCKEADAS: no hacen nada, solo
 * anotan que el modelo las llamó y con qué argumentos, y devuelven un
 * resultado fijo. Sirve para medir lo único que importa antes de escribir la
 * tool de verdad: si el modelo la invoca en el turno correcto y con los datos
 * completos.
 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createGoogleVertex } from '@ai-sdk/google-vertex'
import { generateText, stepCountIs, tool, type ModelMessage, type ToolSet } from 'ai'
import { z } from 'zod'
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

/** Tipos que se pueden declarar en el `inputSchema` de una tool mockeada. */
type CampoTipo = 'string' | 'string?' | 'boolean' | 'boolean?' | 'number' | 'number?'

interface ToolMock {
  description: string
  /** Nombre del campo → tipo. El `?` al final lo hace opcional. */
  inputSchema: Record<string, CampoTipo>
  /** Lo que la tool le devuelve al modelo. Fijo, no se calcula nada. */
  result: unknown
}

interface Caso {
  systemPrompt: string
  /** Mensajes de la persona, en orden. El bot contesta entre uno y otro. */
  turnos: string[]
  /** Si viene, se envuelve el prompt con la guarda de §5 igual que producción
      (`buildInstructions`). Sin esto se prueba el prompt del tenant en crudo. */
  wrapAs?: { name: string; isDemo?: boolean }
  /** Tools mockeadas disponibles para el modelo. */
  tools?: Record<string, ToolMock>
}

/** Una invocación registrada: qué tool, en qué turno, con qué argumentos. */
interface Invocacion {
  turno: number
  tool: string
  args: unknown
}

function campoZod(tipo: CampoTipo) {
  const opcional = tipo.endsWith('?')
  const base = opcional ? tipo.slice(0, -1) : tipo
  const schema = base === 'boolean' ? z.boolean() : base === 'number' ? z.number() : z.string()
  return opcional ? schema.optional() : schema
}

/**
 * Arma las tools del AI SDK a partir del JSON del caso.
 *
 * El `execute` no hace nada más que anotar la llamada en `registro`: la tool de
 * verdad todavía no existe, y para lo que se está midiendo no hace falta.
 */
function buildToolsMock(defs: Record<string, ToolMock>, registro: Invocacion[], turno: () => number): ToolSet {
  const tools: ToolSet = {}
  for (const [nombre, def] of Object.entries(defs)) {
    const shape: Record<string, z.ZodTypeAny> = {}
    for (const [campo, tipo] of Object.entries(def.inputSchema)) shape[campo] = campoZod(tipo)

    tools[nombre] = tool({
      description: def.description,
      inputSchema: z.object(shape),
      execute: async (args) => {
        registro.push({ turno: turno(), tool: nombre, args })
        return def.result
      },
    })
  }
  return tools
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
  const invocaciones: Invocacion[] = []
  let turnoActual = 0
  let msTotal = 0
  let costo = 0

  const tools = caso.tools
    ? buildToolsMock(caso.tools, invocaciones, () => turnoActual)
    : undefined

  for (const turno of caso.turnos) {
    turnoActual += 1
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
        ...(tools ? { tools, stopWhen: stepCountIs(4) } : {}),
      })
      const ms = Date.now() - t0
      msTotal += ms

      const p = PRECIOS[modelo]!
      const usage = r.totalUsage ?? r.usage
      costo +=
        ((usage.inputTokens ?? 0) / 1e6) * p.in + ((usage.outputTokens ?? 0) / 1e6) * p.out

      // Se guardan TODOS los mensajes generados (incluidas las tool calls y sus
      // resultados), no solo el texto: si no, el modelo pierde el hilo de que ya
      // llamó la tool y la vuelve a llamar en el turno siguiente.
      historial.push(...r.response.messages)

      // Las tools que se llamaron EN ESTE turno.
      for (const inv of invocaciones.filter((i) => i.turno === turnoActual)) {
        console.log(`\n${Y}🔧 ${inv.tool}(${JSON.stringify(inv.args)})${X}`)
      }

      console.log(`\n${G}🤖 ${r.text.trim()}${X}`)
      console.log(`${D}   ${ms}ms · ${usage.inputTokens} in / ${usage.outputTokens} out${X}`)
    } catch (err) {
      console.log(`\n${Y}✗ ${(err as Error).message.slice(0, 160)}${X}`)
      break
    }
  }

  console.log(
    `\n${B}  Total: ${msTotal}ms · USD ${costo.toFixed(6)} por conversación${X}`,
  )
  console.log(`${D}  (a 1.000 conversaciones: USD ${(costo * 1000).toFixed(2)})${X}`)

  if (caso.tools) {
    if (invocaciones.length === 0) {
      console.log(`${Y}  ⚠ el modelo NO llamó ninguna tool en toda la conversación${X}`)
    } else {
      const resumen = invocaciones.map((i) => `turno ${i.turno}: ${i.tool}`).join(' · ')
      console.log(`${B}  Tools: ${resumen}${X}`)
    }
  }
}

console.log()
