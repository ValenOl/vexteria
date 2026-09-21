#!/usr/bin/env node
/**
 * Arma el catálogo de escudos de las ligas que hacen video, de una sola vez,
 * y los baja a `escudos/<id>.png`.
 *
 *   node catalogo-escudos.mjs                 # todas las ligas
 *   node catalogo-escudos.mjs --liga=laliga   # una sola
 *   node catalogo-escudos.mjs --rehacer       # vuelve a bajar los que ya están
 *
 * POR QUÉ ESTA FUENTE Y NO OTRA
 *
 * La asociación nombre → escudo no se adivina: viene del mismo `<img>` de
 * Promiedos, que trae el nombre en el `alt` y el id del escudo en el `src`.
 *
 *     <img src="https://api.promiedos.com.ar/images/team/bei/4" alt="Deportivo">
 *
 * Es el mismo nombre que `datos-futbol.mjs` ya lee para los partidos y el
 * mismo escudo que la página muestra al lado del resultado. Por eso no puede
 * traer un club de otro país.
 *
 * Lo que había antes buscaba en TheSportsDB por nombre corto y se quedaba con
 * el primer resultado, sin verificar país ni liga. Con eso "Man Utd" trajo el
 * escudo de FC Puimur y "Deportivo" el de Deportivo Cali (2026-09-20).
 *
 * El sufijo `/4` del src es la resolución más alta: PNG de 300x300.
 *
 * LA TRAMPA DEL `alt`: NO TODO ESCUDO ES UN EQUIPO
 *
 * La página trae los escudos en tres lugares, y sólo dos son equipos:
 *
 *   1. la TABLA de posiciones, con el nombre CORTO ("Deportivo", "Betis"),
 *      que es justo el que necesita el render: los partidos ya jugados NO
 *      traen escudo, sus nombres salen del texto, y son estos mismos;
 *   2. los PRÓXIMOS partidos (`class="team"`), con el nombre largo y oficial
 *      ("RC Deportivo", "Real Betis");
 *   3. la tabla de GOLEADORES, que muestra el escudo del club pero pone en el
 *      `alt` el nombre del JUGADOR ("Kylian Mbappe", "Raphinha").
 *
 * El tercero usa la misma clase CSS que el primero. Lo que sí los separa es
 * que la tabla de posiciones escribe el nombre en negrita (`font-weight: 700`)
 * y la de goleadores no (`400`).
 *
 * Por eso se lee POR BLOQUE (`table_team_block`), donde el escudo y su `alt`
 * viven en el mismo nodo. No se empareja nada por posición, así que no hay
 * desalineo posible. La primera versión sí emparejaba por índice y en la Liga
 * Profesional, que muestra CUATRO tablas, le dio a River el escudo de Vélez.
 *
 * Arriba de eso van dos controles que hacen ruidoso cualquier error futuro:
 *
 *   - LISTA BLANCA: el escudo de cada fila tiene que estar entre los que
 *     aparecen en los próximos partidos de esa liga.
 *   - RECUENTO: la cantidad de clubes distintos tiene que coincidir con la de
 *     los próximos partidos.
 *
 * Si un control falla, la liga se salta con un aviso en vez de escribir un
 * escudo dudoso.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dom, LIGAS } from './datos-futbol.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
const ESCUDOS = join(AQUI, 'escudos')
const CATALOGO = join(AQUI, 'escudos.json')
const BASE = 'https://www.promiedos.com.ar'
const IMAGEN = (id) => `https://api.promiedos.com.ar/images/team/${id}/4`

const arg = (n, d = '') => (process.argv.find((a) => a.startsWith(`--${n}=`)) || `=${d}`).split('=').slice(1).join('=')
const tiene = (n) => process.argv.includes(`--${n}`)

const sinAcentos = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '')
const idDe = (nombre) => sinAcentos(nombre).toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const lineasDe = (html) => html
  .replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ')
  .replace(/<[^>]+>/g, '\n').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#39;/g, "'")
  .split('\n').map((l) => l.trim()).filter(Boolean)

/* Los escudos de los PRÓXIMOS partidos. Nombre largo y oficial, y sin
   ambigüedad posible: son los clubes de esta liga y nada más. Sirven de lista
   blanca para todo lo demás. */
function deLosProximos(html) {
  const pares = new Map()
  for (const m of html.matchAll(/<img[^>]*images\/team\/([a-z0-9]+)\/\d+"[^>]*>/gi)) {
    if (!/class="[^"]*\bteam\b[^"]*"/i.test(m[0])) continue
    const alt = m[0].match(/alt="([^"]*)"/i)?.[1]?.trim()
    if (alt) pares.set(alt, m[1])
  }
  return pares
}

/* Los escudos de la TABLA de posiciones, leídos por bloque: el `<img>` con su
   `alt` y el nombre están dentro del mismo `table_team_block`, así que cada
   par se arma solo. Los bloques de goleadores quedan afuera porque su nombre
   no va en negrita. */
function deLaTabla(html) {
  const pares = new Map()
  for (const b of html.matchAll(/<div class="table_team_block[^"]*"[^>]*>([\s\S]{0,900}?)<\/p>/g)) {
    if (b[1].match(/font-weight:\s*(\d+)/)?.[1] !== '700') continue
    const img = b[1].match(/images\/team\/([a-z0-9]+)\/\d+"[^>]*alt="([^"]*)"/)
    if (img) pares.set(img[2].trim(), img[1])
  }
  return pares
}

const ligas = arg('liga') ? [arg('liga')] : Object.keys(LIGAS)
for (const c of ligas) if (!LIGAS[c]) throw new Error(`liga desconocida: ${c}`)

/* ── 1. El catálogo ─────────────────────────────────────────────────────── */
const catalogo = existsSync(CATALOGO) ? JSON.parse(readFileSync(CATALOGO, 'utf8')) : {}
let avisos = 0

const anotar = (nombre, escudo, clave) => {
  const previo = catalogo[nombre]
  /* Si un nombre ya apuntaba a OTRO escudo, algo cambió en la fuente. Se
     queda con el nuevo, pero que quede en pantalla. */
  if (previo && previo.escudo !== escudo) {
    console.warn(`  OJO: "${nombre}" cambió de escudo (${previo.escudo} → ${escudo})`)
    avisos++
  }
  catalogo[nombre] = {
    id: idDe(nombre),
    escudo,
    ligas: [...new Set([...(previo?.ligas || []), clave])].sort(),
  }
}

for (const clave of ligas) {
  const html = dom(BASE + LIGAS[clave].ruta)
  const proximos = deLosProximos(html)
  const tabla = deLaTabla(html)
  const validos = new Set(proximos.values())

  /* lista blanca: una fila de la tabla cuyo escudo no juegue esta liga es un
     bloque que no era de la tabla */
  const filas = [...tabla].filter(([, escudo]) => validos.has(escudo))
  const colados = tabla.size - filas.length
  const clubes = new Set(filas.map(([, e]) => e))

  /* recuento: los clubes de la tabla tienen que ser los de los próximos
     partidos. Si no dan, algo cambió en la página y no se escribe nada. */
  if (!validos.size || clubes.size !== validos.size) {
    console.warn(`SALTEO ${LIGAS[clave].nombre}: la tabla dio ${clubes.size} clubes y los próximos partidos ${validos.size}. No toco el catálogo.`)
    avisos++
    continue
  }

  for (const [nombre, escudo] of proximos) anotar(nombre, escudo, clave)
  for (const [nombre, escudo] of filas) anotar(nombre, escudo, clave)
  console.log(`${LIGAS[clave].nombre}: ${clubes.size} clubes · ${proximos.size} nombres largos + ${filas.length} de la tabla` +
    (colados ? ` (${colados} bloque(s) descartados por la lista blanca)` : ''))
}

/* Dos nombres distintos pueden compartir escudo (el mismo club escrito de dos
   formas). Lo que sí es un error es que dos escudos DISTINTOS quieran el mismo
   nombre de archivo, porque uno pisaría al otro. */
const porId = new Map()
for (const [nombre, e] of Object.entries(catalogo)) {
  const choque = porId.get(e.id)
  if (choque && choque.escudo !== e.escudo) {
    console.warn(`CHOQUE de archivo: "${nombre}" y "${choque.nombre}" quieren ambos ${e.id}.png con escudos distintos`)
    avisos++
  }
  if (!choque) porId.set(e.id, { nombre, escudo: e.escudo })
}

const ordenado = Object.fromEntries(Object.entries(catalogo).sort(([a], [b]) => a.localeCompare(b, 'es')))
writeFileSync(CATALOGO, `${JSON.stringify(ordenado, null, 2)}\n`)
console.log(`\nCatálogo: ${Object.keys(ordenado).length} nombres · ${new Set(Object.values(ordenado).map((e) => e.escudo)).size} escudos distintos`)

/* ── 2. Los PNG ─────────────────────────────────────────────────────────── */
mkdirSync(ESCUDOS, { recursive: true })

/* un archivo por nombre, pero una sola descarga por escudo */
const aBajar = new Map()
for (const [nombre, e] of Object.entries(ordenado)) {
  if (!aBajar.has(e.escudo)) aBajar.set(e.escudo, { ids: [], nombres: [] })
  aBajar.get(e.escudo).ids.push(e.id)
  aBajar.get(e.escudo).nombres.push(nombre)
}

let bajados = 0, salteados = 0, fallados = 0
for (const [escudo, { ids, nombres }] of aBajar) {
  const faltan = ids.filter((id) => !existsSync(join(ESCUDOS, `${id}.png`)))
  if (!faltan.length && !tiene('rehacer')) { salteados++; continue }
  const destinos = tiene('rehacer') ? ids : faltan
  try {
    const r = await fetch(IMAGEN(escudo), {
      headers: { 'User-Agent': 'Mozilla/5.0', Referer: `${BASE}/` },
    })
    if (!r.ok) throw new Error(`respondió ${r.status}`)
    const buf = Buffer.from(await r.arrayBuffer())
    if (buf.length < 1000) throw new Error(`vino vacío (${buf.length} bytes)`)
    for (const id of destinos) writeFileSync(join(ESCUDOS, `${id}.png`), buf)
    bajados++
    console.log(`${destinos.map((i) => `${i}.png`).join(' + ')}  ←  ${nombres.join(' / ')}  (${(buf.length / 1024).toFixed(0)} KB)`)
  } catch (e) {
    fallados++
    console.warn(`FALLÓ ${nombres.join(' / ')} (${escudo}): ${e.message}`)
  }
}

console.log(`\n${bajados} bajados · ${salteados} ya estaban · ${fallados} fallaron · ${avisos} aviso(s)`)
if (fallados) process.exitCode = 1
