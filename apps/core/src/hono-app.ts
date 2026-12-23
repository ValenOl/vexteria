import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import { chatRoute } from './routes/chat.js'
import { configRoute } from './routes/config.js'
import { mensajesRoute } from './routes/mensajes.js'
import { pruebaRoute, widgetRoute } from './routes/widget.js'
import { whatsappRoute } from './routes/whatsapp.js'

/**
 * Core de Vexter IA — un solo backend para todos los tenants (decisión A1).
 *
 * La app se exporta separada del servidor para que el mismo código corra en
 * Vercel, Cloudflare, Node o Bun sin tocar una línea.
 *
 * ⚠️ NO renombrar este archivo a `app.ts`. Vercel busca el entrypoint del
 * servidor por nombre y en orden: app.js, index.js, server.js. Si existe
 * `dist/app.js` lo toma a él, espera un `export default` que sea función o
 * servidor, no lo encuentra y la función muere con
 * "Invalid export found in module". Con este nombre cae a `dist/server.js`,
 * que es el que sabe arrancar.
 */
export const app = new Hono()

app.use('*', logger())

// El widget se embebe en dominios ajenos: sin CORS abierto no hay producto.
// El control de quién puede usar cada tenant NO se hace acá — se hace por
// tenant en isOriginAllowed(), que es donde tenemos la lista real.
app.use('/v1/*', cors({ origin: '*', allowMethods: ['GET', 'POST', 'OPTIONS'] }))

app.get('/health', (c) => c.json({ ok: true }))

app.route('/chat.js', widgetRoute)
app.route('/prueba', pruebaRoute)
app.route('/v1/chat', chatRoute)
app.route('/v1/config', configRoute)
app.route('/v1/mensajes', mensajesRoute)
// Lo llama Meta, no un navegador: no pasa por CORS ni por la lista de orígenes.
// La defensa es la firma de cada mensaje (ver routes/whatsapp.ts).
app.route('/v1/whatsapp/webhook', whatsappRoute)

// `/admin` (el panel privado de leads) se apagó el 2026-09-28: lo reemplaza el
// panel (`apps/panel`, panel.vexter.com.ar), que hace lo mismo con sesión por
// usuario y RLS en vez de una llave compartida. Queda en el historial de git.

app.onError((err, c) => {
  console.error('[core] error no controlado', err)
  return c.json({ error: 'upstream_error', message: 'Algo falló. Probá de nuevo.' }, 500)
})
