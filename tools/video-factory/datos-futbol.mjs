#!/usr/bin/env node
/**
 * Lee una liga de PROMIEDOS y devuelve la última fecha jugada, lista para
 * armar el video: partidos con goles por equipo, expulsiones, estadísticas,
 * el fixture de lo que viene y la tabla.
 *
 *   node datos-futbol.mjs --liga=premier
 *   node datos-futbol.mjs --liga=argentina --salida=datos.json
 *
 * Por qué con Chrome y no con fetch: Promiedos arma la página con JavaScript,
 * así que el HTML crudo llega vacío. Se usa el mismo Chrome de Windows que
 * usa render.mjs. El Nine, la otra opción, responde 403 a los programas.
 *
 * Los eventos del partido vienen con un ícono numerado, y el lado del bloque
 * dice de qué equipo es. El mapa de abajo se dedujo contra partidos
 * conocidos (los 3 goles de Brighton y la roja a Fatawu, 19-09-2026).
 */
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import os from 'node:os'
import { join } from 'node:path'

const CHROME = '/mnt/c/Program Files/Google/Chrome/Application/chrome.exe'
const BASE = 'https://www.promiedos.com.ar'

export const LIGAS = {
  premier: { nombre: 'PREMIER LEAGUE', ruta: '/league/premier-league/h' },
  laliga: { nombre: 'LALIGA', ruta: '/league/laliga/bb' },
  seriea: { nombre: 'SERIE A', ruta: '/league/serie-a/bh' },
  bundesliga: { nombre: 'BUNDESLIGA', ruta: '/league/bundesliga/cf' },
  ligue1: { nombre: 'LIGUE 1', ruta: '/league/ligue-1/df' },
  argentina: { nombre: 'LIGA PROFESIONAL', ruta: '/league/liga-profesional/hc' },
}

/* Los tipos se dedujeron contra partidos conocidos del 19 y 20-09-2026:
   los 3 goles de Brighton, la roja a Fatawu y el gol en contra de Unsain
   en Instituto 3-1 Talleres (verificado con La Nación). */
const EVENTO = { 1: 'gol', 2: 'en-contra', 4: 'amarilla', 5: 'roja', 6: 'roja', 9: 'anulado', 15: 'cambio' }

const aWin = (p) => execFileSync('wslpath', ['-w', p]).toString().trim()
export function dom(url, perfil = 'vexter-datos') {
  return execFileSync(CHROME, [
    '--headless=new', '--disable-gpu', '--virtual-time-budget=20000',
    `--user-data-dir=${aWin(join(os.tmpdir(), perfil))}`, '--dump-dom', url,
  ], { maxBuffer: 1 << 28, timeout: 120000, stdio: ['ignore', 'pipe', 'ignore'] }).toString()
}

const lineasDe = (html) => html
  .replace(/<script[\s\S]*?<\/script>/g, ' ')
  .replace(/<style[\s\S]*?<\/style>/g, ' ')
  .replace(/<[^>]+>/g, '\n')
  .replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#39;/g, "'")
  .split('\n').map((l) => l.trim()).filter(Boolean)

/* ── La fecha: los partidos agrupados por día ───────────────────────────── */
const DIA = /^(Lun|Mar|Mié|Mie|Jue|Vie|Sáb|Sab|Dom)\s+(\d{1,2}\/\d{1,2})$/
const FECHA_TORNEO = /^Fecha\s+(\d+)$/
const HORA = /^\d{1,2}:\d{2}$/
/* un partido EN JUEGO: el minuto corriendo, el entretiempo o un corte. Sin
   esto no entraba en ninguna categoría, el sistema creía que la fecha había
   terminado y armaba el video de menos (pasó el 20-09 con Man Utd-Fulham). */
const EN_JUEGO = /^(\d{1,3}'|Entretiempo|ET|Susp\.?|Penales)$/

function partidosDeLiga(html) {
  const lineas = lineasDe(html)
  const juegos = [...html.matchAll(/href="(\/game\/[^"]+)"/g)].map((m) => m[1])
  let g = 0, dia = null, fecha = null
  const salida = []
  for (let i = 0; i < lineas.length - 5; i++) {
    const l = lineas[i]
    if (FECHA_TORNEO.test(l)) { fecha = Number(l.match(FECHA_TORNEO)[1]); continue }
    if (DIA.test(l)) { dia = l.match(DIA)[2]; continue }
    const jugado = l === 'Final' && lineas[i + 3] === '-'
    const enJuego = EN_JUEGO.test(l) && lineas[i + 3] === '-'
    const porJugar = HORA.test(l) && lineas[i + 2] === '-'
    if (!jugado && !enJuego && !porJugar) continue
    if (jugado || enJuego) {
      const [, local, gl, , gv, visita] = lineas.slice(i, i + 6)
      if (!/^\d+$/.test(gl) || !/^\d+$/.test(gv)) continue
      salida.push({ dia, fecha, estado: jugado ? 'Final' : 'En juego', minuto: jugado ? null : l,
        local, visita, marcador: [+gl, +gv], juego: juegos[g++] })
      i += 5
    } else {
      const [hora, local, , visita] = lineas.slice(i, i + 4)
      salida.push({ dia, fecha, estado: hora, local, visita, juego: juegos[g++] })
      i += 3
    }
  }
  return salida
}

/* ── El detalle de un partido: goles por equipo, rojas y estadísticas ───── */
export function detalle(rutaJuego) {
  const html = dom(BASE + rutaJuego, 'vexter-datos-juego')
  const i = html.indexOf('MINUTO A MINUTO')
  const j = html.indexOf('ESTAD', i)
  const frag = html.slice(i, j > 0 ? j : i + 40000)
  const eventos = []
  for (const grupo of frag.split('<div class="calendario-events__items').slice(1)) {
    const minuto = (grupo.match(/item-span">([^<]+)</)?.[1] || '').trim()
    /* Un bloque puede traer VARIOS eventos del mismo minuto (una amarilla y
       una expulsión a los 45+3, por ejemplo), uno por equipo. Y el equipo no
       sale del bloque sino del ORDEN dentro de cada ítem: en el local el
       ícono va antes del nombre, y en la visita el nombre va antes del ícono,
       porque la lista está espejada. */
    /* OJO con el separador: hay un div interno `calendario-events__item-texts`
       que empieza igual. Se corta por `item ` CON espacio, si no se parten los
       nombres del goleador y su asistencia. */
    for (const item of grupo.split('<div class="calendario-events__item ').slice(1)) {
      if (item.includes('item-span')) continue
      const tipo = item.match(/games\/event\/(\d+)/)
      if (!tipo || !EVENTO[tipo[1]]) continue
      const apertura = item.indexOf('>')
      const cuerpo = item.slice(apertura + 1).trimStart()
      const nombres = [...item.matchAll(/>?([^<>]{2,32})</g)].map((m) => m[1].trim())
        .filter((x) => x && !/^\d+'?(\+\d+)?$/.test(x) && !/Fin de los|Entretiempo|INICIO|image/.test(x))
      /* Dos señales, porque Promiedos usa dos convenciones: los goles y los
         cambios marcan el equipo con `row-reverse` en el estilo, y las
         tarjetas lo marcan poniendo el nombre ANTES del ícono. */
      const espejado = item.slice(0, apertura).includes('row-reverse') || !cuerpo.startsWith('<img')
      eventos.push({
        tipo: EVENTO[tipo[1]],
        equipo: espejado ? 'visita' : 'local',
        minuto,
        quien: nombres[0] || '',
        con: nombres[1] || '',
      })
    }
  }

  /* Las estadísticas vienen como "Total Remates" y DESPUÉS los dos valores,
     local y visita: "Total Remates 20 15". Antes se leían los vecinos de la
     etiqueta (uno antes, uno después) y salían corridos. */
  const lineas = lineasDe(html)
  const stat = (etiqueta) => {
    const k = lineas.findIndex((l) => l.toLowerCase() === etiqueta.toLowerCase())
    if (k < 0) return null
    const a = lineas[k + 1], b = lineas[k + 2]
    const valido = (x) => x && /^\d+%?$/.test(x)
    return valido(a) && valido(b) ? [a, b] : null
  }
  return {
    /* el gol en contra se le cuenta al equipo que lo recibe a favor, que es
       el lado donde Promiedos lo muestra, y se marca con `enContra` */
    goles: eventos.filter((e) => e.tipo === 'gol' || e.tipo === 'en-contra')
      .map((e) => ({ ...e, enContra: e.tipo === 'en-contra', tipo: 'gol' })),
    rojas: eventos.filter((e) => e.tipo === 'roja'),
    anulados: eventos.filter((e) => e.tipo === 'anulado'),
    posesion: stat('Posesión'),
    remates: stat('Total Remates'),
    alArco: stat('Remates al arco'),
  }
}

/* ── La tabla, con control de coherencia ────────────────────────────────── */
function tabla(html, fechaTorneo) {
  const lineas = lineasDe(html)
  const k = lineas.findIndex((l) => l === 'Últimas')
  if (k < 0) return null
  const filas = []
  for (let i = k + 1; i < lineas.length - 6 && filas.length < 10; i++) {
    if (!/^\d{1,2}$/.test(lineas[i])) continue
    const [pos, equipo, pts, pj] = lineas.slice(i, i + 4)
    if (!/^\d+$/.test(pts) || !/^\d+$/.test(pj) || /^\d+$/.test(equipo)) continue
    filas.push({ pos: +pos, equipo, pts: +pts, pj: +pj })
    i += 3
  }
  /* Si los partidos jugados no se parecen a la fecha del torneo, la tabla es
     de otra cosa (pasó con la Liga Profesional el 19-09-2026: marcaba 16 con
     la fecha 10). En ese caso NO se usa. */
  const coherente = filas.length > 3 && fechaTorneo
    ? Math.abs(Math.max(...filas.map((f) => f.pj)) - fechaTorneo) <= 1
    : false
  return { filas, coherente }
}

/* ── La agenda del día: qué juega hoy esa liga y a qué hora ─────────────── */
export function agenda(clave, dia = hoyDDMM()) {
  const liga = LIGAS[clave]
  if (!liga) throw new Error(`no conozco la liga "${clave}"`)
  const todos = partidosDeLiga(dom(BASE + liga.ruta))
  const hoy = todos.filter((p) => p.dia === dia)
  return {
    clave, dia,
    partidos: hoy,
    jugados: hoy.filter((p) => p.estado === 'Final').length,
    enJuego: hoy.filter((p) => p.estado === 'En juego').map((p) => `${p.local}-${p.visita} ${p.minuto}`),
    /* la hora de inicio del último partido del día, si queda alguno */
    ultimoInicio: hoy.filter((p) => HORA.test(p.estado)).map((p) => p.estado).sort().pop() || null,
    /* terminó de verdad: ninguno en juego y ninguno por jugar */
    todosTerminados: hoy.length > 0 && hoy.every((p) => p.estado === 'Final'),
  }
}

/* hoy, en hora ARGENTINA (la máquina puede estar en UTC) y como dd/mm */
export function hoyDDMM(d = new Date()) {
  const ar = new Date(d.getTime() - 3 * 3600 * 1000)
  return `${String(ar.getUTCDate()).padStart(2, '0')}/${String(ar.getUTCMonth() + 1).padStart(2, '0')}`
}

/* ── Todo junto ─────────────────────────────────────────────────────────── */
export function leerLiga(clave, { conDetalle = true } = {}) {
  const liga = LIGAS[clave]
  if (!liga) throw new Error(`no conozco la liga "${clave}". Hay: ${Object.keys(LIGAS).join(', ')}`)
  const html = dom(BASE + liga.ruta)
  const todos = partidosDeLiga(html)
  const jugados = todos.filter((p) => p.estado === 'Final' && p.dia)
  if (!jugados.length) throw new Error('no encontré partidos terminados')
  /* la última jornada jugada: el último día con partidos terminados */
  const dia = jugados[jugados.length - 1].dia
  const fecha = jugados[jugados.length - 1].fecha
  const partidos = jugados.filter((p) => p.dia === dia)
  if (conDetalle) for (const p of partidos) {
    Object.assign(p, detalle(p.juego))
    /* control: los goles leídos tienen que dar el marcador. Si no dan, el
       partido queda marcado y el video NO lo usa: es preferible saltearlo
       antes que publicar una placa con un gol de menos. */
    const cuenta = (lado) => p.goles.filter((g) => g.equipo === lado).length
    p.coherente = cuenta('local') === p.marcador[0] && cuenta('visita') === p.marcador[1]
  }
  const proximos = todos.filter((p) => p.estado !== 'Final' && p.fecha === fecha).slice(0, 6)
  return { liga: liga.nombre, clave, fecha, dia, partidos, proximos, tabla: tabla(html, fecha) }
}

/* corrido directo (no importado): la comparación con file:// fallaba por
   las rutas de WSL, así que se mira el nombre del archivo */
if ((process.argv[1] || '').endsWith('datos-futbol.mjs')) {
  const arg = (n, d) => (process.argv.find((a) => a.startsWith(`--${n}=`)) || `=${d}`).split('=')[1]
  const datos = leerLiga(arg('liga', 'premier'), { conDetalle: !process.argv.includes('--rapido') })
  const txt = JSON.stringify(datos, null, 2)
  const salida = arg('salida', '')
  if (salida) { writeFileSync(salida, txt); console.log(`Listo: ${salida}`) } else console.log(txt)
}
