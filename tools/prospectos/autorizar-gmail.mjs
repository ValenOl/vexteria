#!/usr/bin/env node
/**
 * Se corre UNA vez: abre el permiso de Google y guarda el token de Gmail.
 *
 * Levanta un servidor en 127.0.0.1, Google redirige ahí con el código y se
 * cambia por un refresh token que queda en `.gmail-token.json` (con permisos
 * 600). Si el navegador de Windows no llega al localhost de
 * WSL, copiá la URL a la que te mandó Google y pegala acá en la terminal.
 * El token queda en ~/vexter-prospectos, fuera del repo.
 *
 * Uso: node autorizar-gmail.mjs
 */
import { createServer } from 'node:http'
import { writeFileSync, chmodSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { createInterface } from 'node:readline'
import { SCOPE, archivoToken, credenciales } from './gmail.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
try {
  process.loadEnvFile(join(AQUI, '../../.env'))
} catch {
  /* variables del entorno */
}

// Mismo lugar que usa ronda-diaria.mjs: fuera del repo.
const DATOS = process.env.PROSPECTOS_DIR ?? join(homedir(), 'vexter-prospectos')
const PUERTO = 53682
const REDIRECT = `http://127.0.0.1:${PUERTO}`
const { id, secreto } = credenciales()

const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
url.search = new URLSearchParams({
  client_id: id,
  redirect_uri: REDIRECT,
  response_type: 'code',
  scope: SCOPE,
  // offline + consent: sin esto Google no devuelve refresh token la segunda vez.
  access_type: 'offline',
  prompt: 'consent',
})

async function canjear(code) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: id,
      client_secret: secreto,
      redirect_uri: REDIRECT,
      grant_type: 'authorization_code',
    }),
  })
  const data = await res.json()
  if (!res.ok || !data.refresh_token) {
    throw new Error(`Google no devolvió el token: ${data.error ?? 'sin refresh_token'}`)
  }
  mkdirSync(DATOS, { recursive: true })
  const ruta = archivoToken(DATOS)
  // Se crea ya con 600: nadie más del sistema llega a leerlo ni un instante.
  writeFileSync(ruta, JSON.stringify({ refresh_token: data.refresh_token }), { encoding: 'utf8', mode: 0o600 })
  chmodSync(ruta, 0o600) // por si el archivo ya existía con otros permisos
  console.log(`\n  Listo. Token guardado en ${ruta}\n`)
  process.exit(0)
}

const codigoDe = (texto) => {
  try {
    return new URL(texto.trim(), REDIRECT).searchParams.get('code')
  } catch {
    return null
  }
}

createServer(async (req, res) => {
  if (new URL(req.url, REDIRECT).searchParams.get('error')) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Permiso rechazado.')
    console.error('\n  Rechazaste el permiso en Google. No se guardó nada.\n')
    process.exit(1)
  }
  const code = codigoDe(req.url)
  if (!code) {
    res.writeHead(400).end('Falta el código.')
    return
  }
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Listo, ya podés cerrar esta pestaña.')
  await canjear(code).catch((e) => {
    console.error(e.message)
    process.exit(1)
  })
}).listen(PUERTO, '127.0.0.1')

console.log(`
  1. Abrí este link en el navegador y entrá con la cuenta que va a mandar los mails:

     ${url}

  2. Aceptá el permiso. Si la página final no carga, copiá la URL de la barra
     (empieza con ${REDIRECT}) y pegala acá abajo.
`)

createInterface({ input: process.stdin }).on('line', async (linea) => {
  const code = codigoDe(linea)
  if (!code) return console.log('  Esa URL no trae el código. Probá de nuevo.')
  await canjear(code).catch((e) => {
    console.error(e.message)
    process.exit(1)
  })
})
