/**
 * Dónde vive el core. Un solo lugar para todos los sitios.
 *
 * En desarrollo apunta al core local; en producción se pisa con la variable
 * `PUBLIC_CORE_URL` del hosting. Si mañana el core cambia de dominio, se toca
 * acá y no en cada sitio de cliente.
 */
export const CORE_URL = import.meta.env.PUBLIC_CORE_URL ?? 'http://localhost:3001'
