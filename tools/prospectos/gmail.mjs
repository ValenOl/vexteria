/**
 * Gmail API sin dependencias: renovar el token y crear borradores o enviar.
 *
 * El permiso pedido es `gmail.compose`: alcanza para borradores y envíos,
 * y NO deja leer la casilla. Menos permiso, menos daño si el token se filtra.
 */
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { armarMime } from './lib-ronda.mjs'

export const SCOPE = 'https://www.googleapis.com/auth/gmail.compose'

export function archivoToken(aqui) {
  return join(aqui, '.gmail-token.json')
}

export function credenciales() {
  const id = process.env.GMAIL_CLIENT_ID
  const secreto = process.env.GMAIL_CLIENT_SECRET
  if (!id || !secreto) {
    throw new Error('Faltan GMAIL_CLIENT_ID y GMAIL_CLIENT_SECRET en el .env de la raíz (ver README).')
  }
  return { id, secreto }
}

let enCache = null

async function accessToken(aqui) {
  if (enCache) return enCache
  const ruta = archivoToken(aqui)
  if (!existsSync(ruta)) throw new Error('No hay token de Gmail. Corré una vez: node autorizar-gmail.mjs')
  const { refresh_token } = JSON.parse(readFileSync(ruta, 'utf8'))
  const { id, secreto } = credenciales()

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: id,
      client_secret: secreto,
      refresh_token,
      grant_type: 'refresh_token',
    }),
  })
  const data = await res.json()
  if (!res.ok) {
    // invalid_grant = el token venció o se revocó. Con la app en modo "Prueba"
    // de Google vence a los 7 días: por eso el README pide pasarla a producción.
    throw new Error(`Gmail no renovó el token (${data.error}). Corré de nuevo: node autorizar-gmail.mjs`)
  }
  // Dura una hora: una ronda entera usa el mismo.
  enCache = data.access_token
  return enCache
}

/** Crea un borrador o manda el mail. Devuelve el id que da Gmail. */
export async function entregar(aqui, { para, asunto, cuerpo }, { enviar }) {
  const token = await accessToken(aqui)
  const raw = armarMime({ para, asunto, cuerpo })
  const url = enviar
    ? 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send'
    : 'https://gmail.googleapis.com/gmail/v1/users/me/drafts'
  const body = enviar ? { raw } : { message: { raw } }

  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`Gmail ${res.status}: ${(await res.text()).slice(0, 200)}`)
  return (await res.json()).id
}
