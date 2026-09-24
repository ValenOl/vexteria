import { createBrowserClient } from '@supabase/ssr'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './entorno'

/**
 * El cliente para componentes con `'use client'`. Por ahora no se usa: el login
 * va por Server Action y la sesión se lee en el servidor. Queda listo para el
 * paso 5, donde la bandeja va a escuchar cambios en tiempo real.
 */
export function clienteDeNavegador() {
  return createBrowserClient(SUPABASE_URL(), SUPABASE_ANON_KEY())
}
