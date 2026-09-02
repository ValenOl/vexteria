import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { Hono } from 'hono'
import { env } from '../env.js'

export const widgetRoute = new Hono()

const WIDGET_PATH = fileURLToPath(
  new URL('../../../widget/dist/chat.js', import.meta.url),
)

/**
 * GET /chat.js — el script embebible.
 *
 * Servirlo desde el mismo origen que la API tiene una ventaja concreta: el
 * widget deduce `apiBase` del `src` de su propio tag, así que el cliente pega
 * UN solo tag y no configura nada más.
 *
 * 📌 En producción esto debería salir de un CDN, no de la función. Sirve
 * perfecto para desarrollo y para las demos; cuando haya volumen, se mueve.
 */
widgetRoute.get('/', async (c) => {
  try {
    const js = await readFile(WIDGET_PATH, 'utf8')
    c.header('Content-Type', 'application/javascript; charset=utf-8')
    c.header('Cache-Control', 'public, max-age=300')
    return c.body(js)
  } catch {
    return c.text('// widget no compilado — corré: pnpm --filter @vexteria/widget build', 404)
  }
})

/* ─────────────────────────────────────────────────────────────────────
 * Página de prueba del widget.
 *
 * Se monta SOLO fuera de producción. Una ruta de testing viva en el core
 * productivo es superficie de ataque gratis: si no la vas a usar, no existe.
 * ───────────────────────────────────────────────────────────────────── */
const PRUEBA_PATH = fileURLToPath(
  new URL('../../../widget/prueba.html', import.meta.url),
)

export const pruebaRoute = new Hono()

pruebaRoute.get('/', async (c) => {
  if (env.NODE_ENV === 'production') return c.notFound()
  try {
    const html = await readFile(PRUEBA_PATH, 'utf8')
    c.header('Content-Type', 'text/html; charset=utf-8')
    return c.body(html)
  } catch {
    return c.text('No se encontró prueba.html', 404)
  }
})
