/**
 * Dónde vive el core. Un solo lugar para todos los sitios.
 *
 * El default es producción: así cada demo nueva en Vercel funciona sin cargar
 * ninguna variable de entorno. Para desarrollo contra el core local, poné
 * `PUBLIC_CORE_URL=http://localhost:3001` en el `.env` del sitio.
 * Si el core cambia de dominio, se toca acá y no en cada sitio de cliente.
 */
export const CORE_URL = import.meta.env.PUBLIC_CORE_URL ?? 'https://vexteria-core.vercel.app'
