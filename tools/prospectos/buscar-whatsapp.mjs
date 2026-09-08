#!/usr/bin/env node
/**
 * Segundo paso: entra a la web de cada negocio y busca el WhatsApp.
 *
 * Por qué hace falta: Google Maps publica casi siempre el FIJO del local. El
 * WhatsApp está en la web, en el botón flotante de la esquina. En la ronda 1
 * los 7 prospectos tenían WhatsApp y se encontró así, a mano. Esto automatiza
 * exactamente ese paso.
 *
 * Uso:
 *   node buscar-whatsapp.mjs                        # toma el CSV más nuevo
 *   node buscar-whatsapp.mjs --csv=salida/otro.csv
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const AQUI = dirname(fileURLToPath(import.meta.url))
const SALIDA = join(AQUI, 'salida')

const arg = (n, d) => {
  const v = process.argv.find((a) => a.startsWith(`--${n}=`))
  return v ? v.split('=').slice(1).join('=') : d
}

const CONCURRENCIA = Number(arg('jobs', 6))
const TIMEOUT_MS = Number(arg('timeout', 12000))

/* ── CSV mínimo, sin dependencias ─────────────────────────────────── */
function leerCsv(texto) {
  const filas = []
  let campo = ''
  let fila = []
  let entreComillas = false

  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (entreComillas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++ }
      else if (c === '"') entreComillas = false
      else campo += c
    } else if (c === '"') entreComillas = true
    else if (c === ',') { fila.push(campo); campo = '' }
    else if (c === '\n') { fila.push(campo); filas.push(fila); fila = []; campo = '' }
    else if (c !== '\r') campo += c
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila) }

  const [cab, ...resto] = filas
  return resto
    .filter((f) => f.length === cab.length)
    .map((f) => Object.fromEntries(cab.map((k, i) => [k.replace(/^﻿/, ''), f[i]])))
}

const csv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`

/**
 * Saca el número de WhatsApp del HTML.
 *
 * Se buscan las formas en que aparece un botón de WhatsApp, de la más
 * confiable a la menos: los enlaces oficiales primero, y recién al final un
 * número suelto con formato de celular argentino. Ese último caso da falsos
 * positivos (a veces es el fijo escrito raro), por eso se marca la confianza.
 */
function extraerWhatsapp(html) {
  const patrones = [
    { re: /wa\.me\/(\+?\d[\d\s-]{7,})/i, confianza: 'alta' },
    { re: /api\.whatsapp\.com\/send\?[^"'\s]*phone=(\+?\d[\d\s-]{7,})/i, confianza: 'alta' },
    { re: /web\.whatsapp\.com\/send\?[^"'\s]*phone=(\+?\d[\d\s-]{7,})/i, confianza: 'alta' },
    { re: /whatsapp:\/\/send\?[^"'\s]*phone=(\+?\d[\d\s-]{7,})/i, confianza: 'alta' },
    { re: /(?:whatsapp|wsp|wpp)[^<>{}]{0,80}?(\+?54\s?9?\s?\d{2,4}[\s-]?\d{3}[\s-]?\d{4})/i, confianza: 'media' },
  ]

  for (const { re, confianza } of patrones) {
    const m = html.match(re)
    if (!m) continue
    let n = m[1].replace(/\D/g, '')
    // Los links suelen venir sin prefijo de país: 3515551234 es de Córdoba.
    if (n.length === 10 && n.startsWith('3')) n = `549${n}`
    if (n.startsWith('54') && !n.startsWith('549')) n = `549${n.slice(2)}`
    if (n.length < 12 || n.length > 13) continue
    return { numero: n, link: `wa.me/${n}`, confianza }
  }
  return null
}

async function revisar(url) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      redirect: 'follow',
      headers: {
        // Sin un user agent de navegador, varios sitios devuelven 403.
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36',
        'Accept-Language': 'es-AR,es;q=0.9',
      },
    })
    if (!res.ok) return { error: `HTTP ${res.status}` }
    return { html: await res.text() }
  } catch (e) {
    return { error: e.name === 'AbortError' ? 'timeout' : e.message.slice(0, 40) }
  } finally {
    clearTimeout(t)
  }
}

/* ── Main ─────────────────────────────────────────────────────────── */
const archivo =
  arg('csv') ??
  join(SALIDA, readdirSync(SALIDA).filter((f) => f.endsWith('.csv')).sort().pop() ?? '')

const filas = leerCsv(readFileSync(archivo, 'utf8'))
const conWeb = filas.filter((f) => f.web && !f.whatsapp)

console.log(`${filas.length} negocios · ${conWeb.length} para revisar (tienen web y no tenemos su celular)\n`)

let hechos = 0
let hallados = 0

for (let i = 0; i < conWeb.length; i += CONCURRENCIA) {
  const lote = conWeb.slice(i, i + CONCURRENCIA)
  await Promise.all(
    lote.map(async (f) => {
      const r = await revisar(f.web)
      if (r.html) {
        const wa = extraerWhatsapp(r.html)
        if (wa) {
          f.whatsapp = wa.link
          f.tipo_telefono = `web-${wa.confianza}`
          hallados++
        } else {
          f.tipo_telefono = 'web-sin-whatsapp'
        }
      } else {
        f.tipo_telefono = `web-${r.error}`
      }
      hechos++
      process.stdout.write(`\r  ${hechos}/${conWeb.length} revisados · ${hallados} WhatsApp nuevos   `)
    }),
  )
}

const cabecera = 'nombre,rubro,zona,direccion,telefono,tipo_telefono,whatsapp,web,maps'
const cuerpo = filas
  .map((f) =>
    [f.nombre, f.rubro, f.zona, f.direccion, f.telefono, f.tipo_telefono, f.whatsapp, f.web, f.maps]
      .map(csv)
      .join(','),
  )
  .join('\n')

const destino = archivo.replace(/\.csv$/, '-con-whatsapp.csv')
writeFileSync(destino, `﻿${cabecera}\n${cuerpo}\n`, 'utf8')

const total = filas.filter((f) => f.whatsapp).length
console.log(`\n
  ${hallados} WhatsApp encontrados en las webs
  ${total} contactos con WhatsApp en total (${((total / filas.length) * 100).toFixed(0)}% de la lista)

  ${destino}

  Ojo: los marcados "web-media" salieron de un número suelto cerca de la
  palabra WhatsApp. Verificá esos a ojo antes de escribirles.`)
