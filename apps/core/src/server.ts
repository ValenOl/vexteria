import { serve } from '@hono/node-server'
import { fileURLToPath } from 'node:url'

/**
 * Servidor de desarrollo local. En Vercel se usa `app` directamente y las
 * variables las inyecta la plataforma.
 *
 * OJO CON EL ORDEN: `./hono-app.js` importa `./env.js`, que valida las variables
 * AL EVALUARSE el módulo. Los imports estáticos de ESM se resuelven ANTES de
 * que corra la primera línea de este archivo — así que un `import { app }`
 * arriba haría explotar la validación antes de cargar el .env.
 * Por eso el .env se carga primero y la app entra por import dinámico.
 */
const envPath = fileURLToPath(new URL('../../../.env', import.meta.url))

try {
  process.loadEnvFile(envPath)
} catch (err) {
  // ENOENT es válido: en Vercel/CI no hay .env y las variables ya están puestas.
  // Cualquier otro error (permisos, sintaxis rota) hay que verlo, no tragarlo.
  if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
    console.error(`No se pudo leer ${envPath}:`, err)
  }
}

const { app } = await import('./hono-app.js')

const port = Number(process.env.PORT ?? 3001)

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`🤖 Vexter core escuchando en http://localhost:${info.port}`)
})
