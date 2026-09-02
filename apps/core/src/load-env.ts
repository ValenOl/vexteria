/**
 * Carga el .env de la raíz del monorepo. Se importa PRIMERO, siempre.
 *
 * Por qué un módulo aparte: `env.ts` valida las variables al evaluarse, y en
 * ESM los módulos importados se evalúan en orden ANTES del cuerpo del archivo
 * que los importa. Así, poner `import './load-env.js'` arriba de todo garantiza
 * que el .env ya esté cargado cuando `env.ts` corra su validación.
 *
 * Antes esto se resolvía con un `await import()` dinámico dentro de server.ts,
 * pero eso rompe el análisis estático: Vercel no podía ver que el servidor usa
 * Hono y rechazaba el entrypoint con "No entrypoint found which imports hono".
 * Con imports estáticos se cumplen las dos cosas a la vez.
 */
import { fileURLToPath } from 'node:url'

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
