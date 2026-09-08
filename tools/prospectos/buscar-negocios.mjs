#!/usr/bin/env node
/**
 * Busca negocios en Google Maps y arma un CSV de prospectos.
 *
 * Usa la Places API oficial, NO scraping. Scrapear Maps viola los términos,
 * se rompe cada vez que Google toca el DOM, te come captchas, y encima
 * devuelve peores datos que la API. Más trabajo y peor resultado.
 *
 * Uso:
 *   node buscar-negocios.mjs
 *   node buscar-negocios.mjs --rubros="odontologia,gimnasio" --zonas="Nueva Cordoba"
 *   node buscar-negocios.mjs --max-paginas=1        # más rápido, menos resultados
 *
 * Necesita GOOGLE_PLACES_API_KEY en el .env de la raíz.
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const AQUI = dirname(fileURLToPath(import.meta.url))

// Igual que el resto del repo: Node 24 lee el .env sin dependencias.
try {
  process.loadEnvFile(join(AQUI, '../../.env'))
} catch {
  /* en CI se usan las variables del entorno */
}

const API_KEY = process.env.GOOGLE_PLACES_API_KEY
if (!API_KEY) {
  console.error('Falta GOOGLE_PLACES_API_KEY en el .env de la raíz.')
  console.error('Se saca en console.cloud.google.com con la Places API (New) habilitada.')
  process.exit(1)
}

const arg = (n, d) => {
  const v = process.argv.find((a) => a.startsWith(`--${n}=`))
  return v ? v.split('=').slice(1).join('=') : d
}

/* ── Qué buscar ───────────────────────────────────────────────────────
   Rubros donde el asistente tiene sentido: atienden con turno y les
   preguntan precios y horarios todo el día. Un kiosco no entra acá. */
const RUBROS = arg(
  'rubros',
  'consultorio odontologico,gimnasio,centro de estetica,dermatologo,kinesiologia,veterinaria,peluqueria,centro de fisioterapia',
).split(',')

/* Córdoba es grande y cada consulta devuelve 60 resultados como techo.
   Partirla por barrio multiplica la cobertura sin pagar más. */
const ZONAS = arg(
  'zonas',
  'Nueva Cordoba,Cerro de las Rosas,Alta Cordoba,Centro,Guemes,General Paz,Villa Belgrano,Alberdi',
).split(',')

/** Centro de Córdoba Capital y radio en metros: acota de verdad, no es un texto. */
const CENTRO = { latitude: -31.4201, longitude: -64.1888 }
const RADIO_M = Number(arg('radio', 25000))
const MAX_PAGINAS = Number(arg('max-paginas', 3))

/**
 * Centro + radio a rectángulo.
 *
 * `locationRestriction` de searchText **no acepta círculos**, solo rectángulos
 * (el círculo va en `locationBias`, que sugiere en vez de limitar). Y para
 * prospectar hay que limitar de verdad: sugerir deja entrar un dentista de
 * Rosario si al algoritmo le parece relevante.
 *
 * Un grado de latitud son ~111,32 km en cualquier lado; uno de longitud se
 * achica con el coseno de la latitud, y en Córdoba (-31,4°) son ~95 km.
 */
function rectangulo({ latitude, longitude }, radioM) {
  const dLat = radioM / 111_320
  const dLng = radioM / (111_320 * Math.cos((latitude * Math.PI) / 180))
  return {
    low: { latitude: latitude - dLat, longitude: longitude - dLng },
    high: { latitude: latitude + dLat, longitude: longitude + dLng },
  }
}

const ZONA_BUSQUEDA = rectangulo(CENTRO, RADIO_M)

/* La máscara define qué se paga. Teléfono y web son SKU Enterprise
   (USD 35/1000), con 5.000 llamadas gratis por mes. Pedir `rating` o
   reseñas encarece sin aportar nada para prospectar: no van. */
const CAMPOS = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.nationalPhoneNumber',
  'places.internationalPhoneNumber',
  'places.websiteUri',
  'places.googleMapsUri',
  'nextPageToken',
].join(',')

let llamadas = 0

async function buscar(textQuery, pageToken) {
  llamadas++
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': API_KEY,
      'X-Goog-FieldMask': CAMPOS,
    },
    body: JSON.stringify({
      textQuery,
      languageCode: 'es',
      regionCode: 'AR',
      locationRestriction: { rectangle: ZONA_BUSQUEDA },
      ...(pageToken ? { pageToken } : {}),
    }),
  })

  if (!res.ok) {
    const detalle = await res.text()
    throw new Error(`Places API ${res.status}: ${detalle.slice(0, 300)}`)
  }
  return res.json()
}

/**
 * En Argentina los móviles llevan un 9 después del +54. Sin ese 9 es un fijo,
 * y WhatsApp con fijo casi nunca funciona: por eso se marca en vez de armar un
 * link que no va a abrir nada. (Pasó con Caffaratti en la ronda 1.)
 */
function whatsapp(internacional) {
  if (!internacional) return { tipo: '', link: '' }
  const solo = internacional.replace(/\D/g, '')
  if (solo.startsWith('549')) return { tipo: 'movil', link: `wa.me/${solo}` }
  if (solo.startsWith('54')) return { tipo: 'fijo', link: '' }
  return { tipo: 'raro', link: '' }
}

const csv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`

const encontrados = new Map()

console.log(`Buscando ${RUBROS.length} rubros en ${ZONAS.length} zonas de Córdoba...\n`)

for (const rubro of RUBROS) {
  for (const zona of ZONAS) {
    const consulta = `${rubro.trim()} en ${zona.trim()}, Córdoba, Argentina`
    let token
    let pagina = 0

    try {
      do {
        const data = await buscar(consulta, token)
        for (const p of data.places ?? []) {
          if (encontrados.has(p.id)) continue
          const wa = whatsapp(p.internationalPhoneNumber)
          encontrados.set(p.id, {
            nombre: p.displayName?.text ?? '',
            rubro: rubro.trim(),
            zona: zona.trim(),
            direccion: p.formattedAddress ?? '',
            telefono: p.nationalPhoneNumber ?? '',
            tipo_telefono: wa.tipo,
            whatsapp: wa.link,
            web: p.websiteUri ?? '',
            maps: p.googleMapsUri ?? '',
          })
        }
        token = data.nextPageToken
        pagina++
        // La API pide un respiro antes de aceptar el pageToken.
        if (token && pagina < MAX_PAGINAS) await new Promise((r) => setTimeout(r, 1500))
      } while (token && pagina < MAX_PAGINAS)

      process.stdout.write(`\r  ${encontrados.size} negocios · ${llamadas} llamadas   `)
    } catch (err) {
      console.error(`\n  ⚠ falló "${consulta}": ${err.message}`)
    }
  }
}

const filas = [...encontrados.values()]
const conWhatsapp = filas.filter((f) => f.whatsapp).length

const cabecera = 'nombre,rubro,zona,direccion,telefono,tipo_telefono,whatsapp,web,maps'
const cuerpo = filas
  .map((f) =>
    [f.nombre, f.rubro, f.zona, f.direccion, f.telefono, f.tipo_telefono, f.whatsapp, f.web, f.maps]
      .map(csv)
      .join(','),
  )
  .join('\n')

mkdirSync(join(AQUI, 'salida'), { recursive: true })
const destino = join(AQUI, 'salida', `prospectos-${new Date().toISOString().slice(0, 10)}.csv`)
writeFileSync(destino, `﻿${cabecera}\n${cuerpo}\n`, 'utf8')

console.log(`\n
  ${filas.length} negocios únicos
  ${conWhatsapp} con celular (WhatsApp probable)
  ${filas.length - conWhatsapp} con fijo o sin teléfono
  ${llamadas} llamadas usadas de las 5.000 gratis del mes

  ${destino}`)
