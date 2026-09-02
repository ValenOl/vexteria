import { CHAT_ERRORS, type ChatErrorBody } from '@vexteria/shared'
import { Hono } from 'hono'
import { findActiveTenant, toPublicConfig } from '../lib/tenant.js'

export const configRoute = new Hono()

/**
 * GET /v1/config/:slug
 *
 * El widget pide esto al cargar para pintarse: nombre, saludo, sugerencias,
 * color y si es demo. Es información pública — la ve cualquiera que abra el
 * sitio. Nada sensible pasa por acá.
 */
configRoute.get('/:slug', async (c) => {
  const tenant = await findActiveTenant(c.req.param('slug'))
  if (!tenant) {
    return c.json(
      {
        error: CHAT_ERRORS.TENANT_NOT_FOUND,
        message: 'Este asistente no está disponible.',
      } satisfies ChatErrorBody,
      404,
    )
  }

  // 5 minutos de caché: la config cambia poco y ahorra una consulta a la base
  // en cada carga de página.
  c.header('Cache-Control', 'public, max-age=300')
  return c.json(toPublicConfig(tenant))
})
