// Va primero a propósito: los módulos ESM se evalúan en orden, así que cuando
// `env.ts` corra su validación, el .env ya está cargado. Ver load-env.ts.
import './load-env.js'

// ⚠️ Import aparentemente al pepe, pero es OBLIGATORIO: Vercel detecta el
// runtime analizando el entrypoint sin ejecutarlo, y busca un import LITERAL
// del paquete `hono` en ESTE archivo. Que llegue por la cadena
// (server -> hono-app -> hono) no le alcanza, ni tampoco `@hono/node-server`.
// Sin esta línea el deploy muere con "No entrypoint found which imports hono".
import 'hono'

import { serve } from '@hono/node-server'
import { app } from './hono-app.js'

/**
 * Servidor Node. Es el entrypoint tanto en desarrollo como en Vercel, que
 * detecta este archivo y lo arranca pasándole el puerto por PORT.
 *
 * Los imports de arriba son ESTÁTICOS a propósito: Vercel analiza el
 * entrypoint sin ejecutarlo y necesita ver que la cadena llega a Hono. Con un
 * `await import()` dinámico rechaza el deploy.
 */
const port = Number(process.env.PORT ?? 3001)

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`🤖 Vexter core escuchando en http://localhost:${info.port}`)
})
