#!/usr/bin/env node
/**
 * La ronda diaria de mails en frío: una ciudad por día, 10 negocios.
 *
 * 1. Elige la ciudad que toca (rotación de `ciudades.mjs`).
 * 2. Busca inmobiliarias y clínicas con la Places API oficial.
 * 3. Entra a la web de cada una: descarta las que ya tienen turnos online o
 *    un chatbot, y saca el mail de contacto.
 * 4. Redacta un mail para cada una y lo deja como BORRADOR en Gmail
 *    (o lo manda, con --enviar).
 * 5. Anota a quién se le escribió, para no repetir nunca.
 *
 * Uso:
 *   node ronda-diaria.mjs --simular          # busca y redacta, no toca Gmail ni el registro
 *   node ronda-diaria.mjs                    # deja 10 borradores en Gmail
 *   node ronda-diaria.mjs --enviar           # los manda directo
 *   node ronda-diaria.mjs --ciudad="Rosario" --cantidad=5 --rubros="inmobiliaria"
 *
 * Los datos (registro, bajas, token, rondas) viven en ~/vexter-prospectos, FUERA
 * del repo: si se vuelve a clonar, no se pierde a quién ya se le escribió.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { CIUDADES, RUBROS } from './ciudades.mjs'
import {
  normalizarNombre,
  dominio,
  esRedSocial,
  esInstitucion,
  detectarSistema,
  extraerEmails,
  elegirEmail,
  esDelNegocio,
  redactar,
  intercalar,
} from './lib-ronda.mjs'
import { entregar } from './gmail.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
try {
  process.loadEnvFile(join(AQUI, '../../.env'))
} catch {
  /* en otro entorno se usan las variables del sistema */
}

const arg = (n, d) => {
  const v = process.argv.find((a) => a.startsWith(`--${n}=`))
  return v ? v.split('=').slice(1).join('=') : d
}
const flag = (n) => process.argv.includes(`--${n}`)

const SIMULAR = flag('simular')
const ENVIAR = flag('enviar')
const CANTIDAD = Number(arg('cantidad', 10))
if (!Number.isInteger(CANTIDAD) || CANTIDAD < 1) {
  console.error('--cantidad tiene que ser un número entero, por ejemplo --cantidad=5')
  process.exit(1)
}
const RUBROS_HOY = arg('rubros', RUBROS.join(',')).split(',').map((r) => r.trim())
const DATOS = process.env.PROSPECTOS_DIR ?? join(homedir(), 'vexter-prospectos')
const ARCHIVO_ESTADO = join(DATOS, 'estado.json')
const ARCHIVO_BAJAS = join(DATOS, 'bajas.txt')

const API_KEY = process.env.GOOGLE_PLACES_API_KEY
if (!API_KEY) {
  console.error('Falta GOOGLE_PLACES_API_KEY en el .env de la raíz.')
  process.exit(1)
}

/* ── Registro: a quién ya se le escribió ────────────────────────────── */

mkdirSync(DATOS, { recursive: true })

const estado = existsSync(ARCHIVO_ESTADO)
  ? JSON.parse(readFileSync(ARCHIVO_ESTADO, 'utf8'))
  : { proxima: 0, contactados: [] }

/* Un mail por línea. Una línea "@negocio.com.ar" da de baja todo el dominio:
   a veces contesta "no" otra persona del mismo lugar. */
const bajas = existsSync(ARCHIVO_BAJAS)
  ? readFileSync(ARCHIVO_BAJAS, 'utf8').split('\n').map((l) => l.trim().toLowerCase()).filter(Boolean)
  : []
const bajasDominio = new Set(bajas.filter((l) => l.startsWith('@')).map((l) => l.slice(1)))

/**
 * Guarda el registro sin pisar lo que haya escrito otra corrida al mismo
 * tiempo (la programada y una manual con --ciudad): relee, suma, y escribe a
 * un temporal que se renombra, así un corte a mitad no deja el JSON roto.
 */
function guardar({ proxima } = {}) {
  const enDisco = existsSync(ARCHIVO_ESTADO)
    ? JSON.parse(readFileSync(ARCHIVO_ESTADO, 'utf8'))
    : { proxima: 0, contactados: [] }
  const claves = new Set(enDisco.contactados.map((c) => `${c.id}|${c.email}`))
  for (const c of estado.contactados) if (!claves.has(`${c.id}|${c.email}`)) enDisco.contactados.push(c)
  if (proxima !== undefined) enDisco.proxima = proxima
  const tmp = `${ARCHIVO_ESTADO}.tmp`
  writeFileSync(tmp, JSON.stringify(enDisco, null, 2), 'utf8')
  renameSync(tmp, ARCHIVO_ESTADO)
}

/* Se excluye por id, por nombre y por dominio: "Best Club" figuró 5 veces con
   datos distintos en la salida en frío, y escribirle dos veces al mismo es lo
   que más rápido termina en un reporte de spam. */
const ya = {
  ids: new Set(estado.contactados.map((c) => c.id)),
  nombres: new Set(estado.contactados.map((c) => normalizarNombre(c.nombre))),
  dominios: new Set(estado.contactados.map((c) => dominio(c.web)).filter(Boolean)),
  emails: new Set([...estado.contactados.map((c) => c.email), ...bajas]),
}

const nombreCiudad = arg('ciudad')
const ciudad = nombreCiudad
  ? CIUDADES.find((c) => normalizarNombre(c.nombre) === normalizarNombre(nombreCiudad))
  : CIUDADES[estado.proxima % CIUDADES.length]
if (!ciudad) {
  console.error(`No conozco "${nombreCiudad}". Agregala en ciudades.mjs.`)
  process.exit(1)
}

/* ── Places API ─────────────────────────────────────────────────────── */

/* locationRestriction no acepta círculos, solo rectángulos: se pasa el
   centro + radio a un rectángulo (ver buscar-negocios.mjs). */
function rectangulo([lat, lng], radioM) {
  const dLat = radioM / 111_320
  const dLng = radioM / (111_320 * Math.cos((lat * Math.PI) / 180))
  return {
    low: { latitude: lat - dLat, longitude: lng - dLng },
    high: { latitude: lat + dLat, longitude: lng + dLng },
  }
}

/* Sin teléfono: para el mail no hace falta. La web ya es SKU Enterprise. */
const CAMPOS = 'places.id,places.displayName,places.websiteUri,places.businessStatus,nextPageToken'
let llamadas = 0

async function buscar(rubro) {
  const encontrados = []
  let pageToken
  for (let pagina = 0; pagina < 3; pagina++) {
    llamadas++
    const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': API_KEY, 'X-Goog-FieldMask': CAMPOS },
      body: JSON.stringify({
        textQuery: `${rubro} en ${ciudad.nombre}`,
        languageCode: 'es',
        regionCode: ciudad.pais,
        locationRestriction: { rectangle: rectangulo(ciudad.centro, ciudad.radio) },
        ...(pageToken ? { pageToken } : {}),
      }),
    })
    if (!res.ok) throw new Error(`Places API ${res.status}: ${(await res.text()).slice(0, 200)}`)
    const data = await res.json()
    for (const p of data.places ?? []) {
      if (p.businessStatus && p.businessStatus !== 'OPERATIONAL') continue
      encontrados.push({ id: p.id, nombre: p.displayName?.text ?? '', web: p.websiteUri ?? '', rubro })
    }
    pageToken = data.nextPageToken
    if (!pageToken) break
    await new Promise((r) => setTimeout(r, 1500)) // la API pide un respiro antes del pageToken
  }
  return encontrados
}

/* ── Leer la web del negocio ────────────────────────────────────────── */

async function bajar(url) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), 12000)
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36',
        'Accept-Language': 'es-AR,es;q=0.9',
      },
    })
    if (!res.ok) return { error: `HTTP ${res.status}` }
    return { html: (await res.text()).slice(0, 2_000_000) }
  } catch (e) {
    return { error: e.name === 'AbortError' ? 'timeout' : 'no-carga' }
  } finally {
    clearTimeout(t)
  }
}

/** Devuelve { email } si califica, o { motivo } si se descarta. */
async function calificar(n) {
  const home = await bajar(n.web)
  if (home.error) return { motivo: `web-${home.error}` }

  const sistema = detectarSistema(home.html)
  if (sistema) return { motivo: `ya-tiene-${sistema}` }

  let emails = extraerEmails(home.html)
  if (!emails.length) {
    // El mail suele estar solo en la página de contacto.
    for (const ruta of ['/contacto', '/contactenos', '/contact']) {
      const p = await bajar(new URL(ruta, n.web).href)
      if (!p.html) continue
      if (detectarSistema(p.html)) return { motivo: `ya-tiene-${detectarSistema(p.html)}` }
      emails = extraerEmails(p.html)
      if (emails.length) break
    }
  }
  const email = elegirEmail(emails, n.web)
  if (!email) return { motivo: 'sin-mail' }
  if (!esDelNegocio(n.nombre, n.web, email)) return { motivo: 'web-no-es-del-negocio' }
  if (ya.emails.has(email)) return { motivo: 'mail-ya-contactado' }
  if (bajasDominio.has(email.split('@')[1])) return { motivo: 'dado-de-baja' }
  return { email }
}

/* ── Main ───────────────────────────────────────────────────────────── */

console.log(`\n  ${ciudad.nombre} · ${RUBROS_HOY.join(', ')} · ${SIMULAR ? 'SIMULACIÓN' : ENVIAR ? 'ENVÍO DIRECTO' : 'borradores'}\n`)

const porRubro = []
let busquedasOk = 0
for (const rubro of RUBROS_HOY) {
  try {
    porRubro.push(await buscar(rubro))
    busquedasOk++
  } catch (e) {
    console.error(`  ⚠ falló la búsqueda de "${rubro}": ${e.message}`)
    porRubro.push([])
  }
}

/* Filtro barato primero (sin red), después lo caro (entrar a cada web). */
const vistos = { ids: new Set(), nombres: new Set(), dominios: new Set() }
const candidatos = []
const revisados = []
for (const n of intercalar(porRubro)) {
  const nom = normalizarNombre(n.nombre)
  const dom = dominio(n.web)
  let motivo = ''
  if (!nom) motivo = 'sin-nombre'
  else if (!n.web) motivo = 'sin-web'
  else if (esRedSocial(n.web)) motivo = 'web-es-red-social'
  else if (esInstitucion(n.nombre)) motivo = 'institucion'
  else if (ya.ids.has(n.id) || ya.nombres.has(nom) || ya.dominios.has(dom)) motivo = 'ya-contactado'
  // Mismo dominio dos veces = cadena con sucursales: se le escribe a una.
  else if (vistos.ids.has(n.id) || vistos.nombres.has(nom) || vistos.dominios.has(dom)) continue
  vistos.ids.add(n.id)
  vistos.nombres.add(nom)
  if (dom) vistos.dominios.add(dom)
  if (motivo) revisados.push({ ...n, motivo })
  else candidatos.push(n)
}

const elegidos = []
const LOTE = 6
for (let i = 0; i < candidatos.length && elegidos.length < CANTIDAD; i += LOTE) {
  const lote = candidatos.slice(i, i + LOTE)
  const resultados = await Promise.all(lote.map(calificar))
  lote.forEach((n, j) => {
    const r = resultados[j]
    if (r.email && elegidos.length < CANTIDAD && !elegidos.some((e) => e.email === r.email)) {
      elegidos.push({ ...n, email: r.email })
      revisados.push({ ...n, motivo: 'elegido', email: r.email })
    } else {
      revisados.push({ ...n, motivo: r.motivo ?? 'sobra' })
    }
  })
  process.stdout.write(`\r  ${revisados.length} revisados · ${elegidos.length}/${CANTIDAD} elegidos   `)
}

/* ── Redactar y entregar ────────────────────────────────────────────── */

const hoy = new Date().toISOString().slice(0, 10)
const salida = []
let gmailRoto = false
for (const n of elegidos) {
  const { asunto, cuerpo } = redactar({ ...n, ciudad: ciudad.nombre, pais: ciudad.pais })
  const fila = { ...n, ciudad: ciudad.nombre, asunto, cuerpo, fecha: hoy }
  if (!SIMULAR) {
    try {
      fila.gmail = await entregar(DATOS, { para: n.email, asunto, cuerpo }, { enviar: ENVIAR })
      fila.estado = ENVIAR ? 'enviado' : 'borrador'
      // Se anota apenas sale cada uno: si se corta a la mitad, no se repite nadie.
      estado.contactados.push({ id: n.id, nombre: n.nombre, web: n.web, email: n.email, ciudad: ciudad.nombre, rubro: n.rubro, fecha: hoy, estado: fila.estado })
      guardar()
    } catch (e) {
      fila.estado = `error: ${e.message}`
      console.error(`\n  ⚠ ${n.nombre}: ${e.message}`)
      // Sin token o sin credenciales fallan todos igual: no tiene sentido seguir.
      if (/token|GMAIL_CLIENT/.test(e.message)) {
        gmailRoto = true
        salida.push(fila)
        break
      }
    }
  }
  salida.push(fila)
}

/* La ciudad avanza aunque hoy no haya salido ningún mail: si una ciudad ya se
   agotó, quedarse en ella repetiría la misma búsqueda vacía todos los días.
   Solo se queda si se rompió Gmail o fallaron todas las búsquedas. */
if (!SIMULAR && !nombreCiudad && !gmailRoto && busquedasOk > 0) {
  estado.proxima = (estado.proxima + 1) % CIUDADES.length
  guardar({ proxima: estado.proxima })
}

/* Un archivo legible por ronda, con lo que se mandó y por qué se descartó al resto. */
const slug = normalizarNombre(ciudad.nombre).replace(/ /g, '-')
const informe = join(DATOS, 'rondas', `${hoy}-${slug}${SIMULAR ? '-simulacion' : ''}.md`)
mkdirSync(dirname(informe), { recursive: true })
const motivos = Object.entries(
  revisados.reduce((acc, r) => ((acc[r.motivo] = (acc[r.motivo] ?? 0) + 1), acc), {}),
).sort((a, b) => b[1] - a[1])

writeFileSync(
  informe,
  `# Ronda ${hoy} · ${ciudad.nombre}

${salida.length} mails${SIMULAR ? ' (simulación, no se tocó Gmail)' : ''} · ${revisados.length} negocios revisados · ${llamadas} llamadas a Places

## Por qué se descartó al resto

${motivos.map(([m, n]) => `- ${m}: ${n}`).join('\n')}

## Los mails

${salida
  .map(
    (f) => `### ${f.nombre} (${f.rubro})

- Para: ${f.email}
- Web: ${f.web}
- Estado: ${f.estado ?? 'simulado'}

**${f.asunto}**

${f.cuerpo}
`,
  )
  .join('\n---\n\n')}`,
  'utf8',
)

const proxima = CIUDADES[estado.proxima % CIUDADES.length].nombre
const hechos = SIMULAR ? salida.length : salida.filter((f) => f.gmail).length
const resumen = gmailRoto
  ? `Gmail no está andando: ${hechos} de ${elegidos.length} llegaron. Se repite esta ciudad mañana.`
  : `${hechos} mails ${SIMULAR ? 'simulados' : ENVIAR ? 'enviados' : 'en borradores de Gmail'}${hechos < CANTIDAD ? ` (faltaron ${CANTIDAD - hechos}: no hubo más que califiquen)` : ''}`
console.log(`\n
  ${resumen}
  ${llamadas} llamadas a Places
  Informe: ${informe}
  Próxima ciudad: ${proxima}
`)
