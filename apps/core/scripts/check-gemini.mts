/**
 * Diagnóstico de la capa LLM (Vertex AI).
 *
 * Responde tres preguntas que, cuando el bot falla, son SIEMPRE las primeras:
 *   1. ¿El service account autentica contra Vertex?
 *   2. ¿El proyecto tiene la Vertex AI API habilitada y con crédito?
 *   3. ¿Qué modelos me responden ahora mismo?
 *
 * Uso: pnpm check:gemini
 */
import { resolve } from 'node:path'
import { createGoogleVertex } from '@ai-sdk/google-vertex'
import { generateText } from 'ai'

// El .env vive en la raíz del repo; este script en apps/core/scripts (ahí se
// resuelven las deps del SDK). Se sube dos niveles a mano en vez de asumir cwd.
process.loadEnvFile(resolve(import.meta.dirname, '..', '..', '..', '.env'))

const PROJECT = process.env.GOOGLE_VERTEX_PROJECT
const LOCATION = process.env.GOOGLE_VERTEX_LOCATION ?? 'us-central1'
const B64 = process.env.GOOGLE_VERTEX_CREDENTIALS_B64

const G = '\x1b[32m', R = '\x1b[31m', Y = '\x1b[33m', D = '\x1b[2m', X = '\x1b[0m'

if (!PROJECT || !B64) {
  console.error(`${R}❌ Faltan GOOGLE_VERTEX_PROJECT o GOOGLE_VERTEX_CREDENTIALS_B64 en .env${X}`)
  process.exit(1)
}

let credentials: { client_email: string; private_key: string }
try {
  const parsed = JSON.parse(Buffer.from(B64, 'base64').toString('utf8'))
  if (!parsed.client_email || !parsed.private_key) throw new Error('sin client_email/private_key')
  credentials = parsed
} catch (e) {
  console.error(`${R}❌ GOOGLE_VERTEX_CREDENTIALS_B64 no decodifica a un JSON de service account${X}`)
  console.error(`   ${D}${(e as Error).message}${X}`)
  process.exit(1)
}

console.log(`\n${D}proyecto: ${PROJECT} · región: ${LOCATION}`)
console.log(`service account: ${credentials.client_email}${X}\n`)

const vertex = createGoogleVertex({
  project: PROJECT,
  location: LOCATION,
  googleAuthOptions: { credentials },
})

const MODELOS = [
  process.env.VEXTER_MODEL ?? 'gemini-2.5-flash',
  ...(process.env.VEXTER_MODEL_FALLBACK ?? 'gemini-2.5-flash-lite,gemini-2.0-flash')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean),
]

let sinCredito = false
let apiApagada = false

async function probar(model: string) {
  const t0 = Date.now()
  try {
    const { text } = await generateText({
      model: vertex(model),
      prompt: 'decí "ok"',
      maxOutputTokens: 32,
      maxRetries: 0,
      // Igual que en producción (chat.ts): sin esto, gemini-2.5-flash se gasta
      // los tokens de salida "pensando" y devuelve texto VACÍO.
      providerOptions: { vertex: { thinkingConfig: { thinkingBudget: 0 } } },
    })
    const ms = Date.now() - t0
    const shown = text.trim() || `${Y}(vacío)${X}`
    console.log(`  ${G}✓${X} ${model.padEnd(26)} responde ${D}(${ms}ms)${X} "${shown}"`)
  } catch (err) {
    const msg = (err as Error).message.replace(/\s+/g, ' ')
    if (/quota|depleted|credit/i.test(msg)) sinCredito = true
    if (/has not been used|is disabled|SERVICE_DISABLED/i.test(msg)) apiApagada = true

    const causa =
      /quota|RESOURCE_EXHAUSTED/i.test(msg) ? 'CUOTA / SIN CRÉDITO' :
      /not found|404|was not found/i.test(msg) ? 'modelo no disponible en esta región/proyecto' :
      /permission|PERMISSION_DENIED|403/i.test(msg) ? 'el service account no tiene permisos' :
      /503|UNAVAILABLE/i.test(msg) ? 'saturado (temporal)' :
      'error'

    console.log(`  ${R}✗${X} ${model.padEnd(26)} ${Y}${causa}${X}`)
    console.log(`    ${D}${msg.slice(0, 150)}${X}`)
  }
}

console.log('Probando la cadena de modelos configurada:\n')
for (const m of MODELOS) await probar(m)

// Menú: qué otros modelos Gemini están disponibles en esta región/proyecto.
// Útil para elegir respaldos que existan de verdad.
const CANDIDATOS = [
  'gemini-3.6-flash',
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
  'gemini-2.0-flash-lite-001',
  'gemini-2.5-pro',
].filter((m) => !MODELOS.includes(m))

console.log('\nOtros modelos disponibles (para elegir respaldos):\n')
for (const m of CANDIDATOS) await probar(m)

console.log()
if (apiApagada) {
  console.log(`${Y}⚠️  La Vertex AI API no está habilitada en el proyecto.${X}`)
  console.log('   console.cloud.google.com → APIs y servicios → habilitá "Vertex AI API"')
} else if (sinCredito) {
  console.log(`${Y}⚠️  Sin crédito / cuota agotada en Vertex.${X}`)
  console.log('   Revisá Facturación → Créditos, y que el proyecto esté vinculado a la cuenta.')
} else {
  console.log(`${G}✓ Auth OK y sin errores de crédito.${X}`)
}
console.log()
