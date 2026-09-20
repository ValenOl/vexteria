#!/usr/bin/env node
/**
 * Baja los escudos de los clubes a `escudos/<id>.png`, que es lo que buscan
 * las placas de `premier-fecha.html`.
 *
 *   node bajar-escudos.mjs arsenal=Arsenal tottenham="Tottenham Hotspur"
 *
 * Fuente: TheSportsDB (clave de prueba `3`, sin registro). Devuelve el
 * escudo en PNG con fondo transparente en `strBadge`.
 *
 * Si un equipo no aparece, lo dice y sigue con el resto: la pieza funciona
 * igual, con el color del club y sus iniciales.
 */
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const AQUI = dirname(fileURLToPath(import.meta.url))
const DESTINO = join(AQUI, 'escudos')
mkdirSync(DESTINO, { recursive: true })

const pares = process.argv.slice(2).map((a) => {
  const i = a.indexOf('=')
  if (i < 0) throw new Error(`usá id=Nombre del club, no "${a}"`)
  return [a.slice(0, i), a.slice(i + 1)]
})
if (!pares.length) throw new Error('no me pasaste ningún equipo')

const FEMENINO = /\b(women|womens|wfc|femenin)/i

const buscar = async (nombre) => {
  const url = `https://www.thesportsdb.com/api/v1/json/3/searchteams.php?t=${encodeURIComponent(nombre)}`
  const r = await fetch(url)
  if (!r.ok) throw new Error(`la API respondió ${r.status}`)
  const { teams } = await r.json()
  /* de fútbol y masculino: la búsqueda trae otros deportes y, peor, devuelve
     el equipo femenino cuando el masculino no está cargado (pasó con Brighton
     y con Mainz). Antes ponía el escudo equivocado sin avisar. */
  return (teams || []).find((t) => t.strSport === 'Soccer' && !FEMENINO.test(t.strTeam))
}

/* Respaldo: la ficha del club en Wikipedia. `wiki` es el titulo exacto de la
   pagina, por ejemplo "Hamburger SV". Se busca entre sus imagenes la del
   escudo y se baja en PNG. */
const porWikipedia = async (titulo) => {
  const api = 'https://en.wikipedia.org/w/api.php'
  const cab = { 'User-Agent': 'vexter-video-factory/1.0 (escudos para piezas propias)' }
  const r = await fetch(`${api}?action=query&titles=${encodeURIComponent(titulo)}&prop=images&imlimit=80&format=json`, { headers: cab })
  const pagina = Object.values((await r.json()).query.pages)[0]
  const archivo = (pagina.images || [])
    .map((i) => i.title)
    .find((n) => /(crest|logo|badge)/i.test(n) && !/commons-logo/i.test(n))
  if (!archivo) return null
  const r2 = await fetch(`${api}?action=query&titles=${encodeURIComponent(archivo)}&prop=imageinfo&iiprop=url&iiurlwidth=600&format=json`, { headers: cab })
  const p2 = Object.values((await r2.json()).query.pages)[0]
  const url = p2.imageinfo?.[0]?.thumburl
  return url ? { strTeam: `${titulo} (Wikipedia)`, strBadge: url.split('?')[0] } : null
}

for (const [id, nombre] of pares) {
  const destino = join(DESTINO, `${id}.png`)
  if (existsSync(destino)) { console.log(`ya estaba: ${id}.png`); continue }
  try {
    const eq = (await buscar(nombre)) || (await porWikipedia(nombre))
    if (!eq?.strBadge) { console.warn(`SIN ESCUDO: ${nombre} (la pieza usa el color del club)`); continue }
    const img = await fetch(eq.strBadge)
    if (!img.ok) throw new Error(`la imagen respondió ${img.status}`)
    const buf = Buffer.from(await img.arrayBuffer())
    if (buf.length < 1000) throw new Error('la imagen vino vacía')
    writeFileSync(destino, buf)
    console.log(`${id}.png  ←  ${eq.strTeam}  (${(buf.length / 1024).toFixed(0)} KB)`)
  } catch (e) {
    console.warn(`FALLÓ ${id}: ${e.message}`)
  }
}
