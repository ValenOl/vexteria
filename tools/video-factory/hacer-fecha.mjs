#!/usr/bin/env node
/**
 * El comando único: de Promiedos al mp4 listo para subir.
 *
 *   node hacer-fecha.mjs --liga=premier
 *   node hacer-fecha.mjs --liga=argentina --forzar     # aunque ya se haya hecho
 *   node hacer-fecha.mjs --liga=seriea --sin-render    # solo los datos
 *
 * Qué hace, en orden:
 *   1. lee la última fecha jugada de esa liga (datos-futbol.mjs)
 *   2. descarta los partidos cuyos goles no dan el marcador
 *   3. arma las frases de cada placa (lineas-futbol.mjs)
 *   4. revisa la guarda: si hay partidos descartados, NO publica
 *   5. escribe `datos-auto.js`, que es lo que lee la pieza
 *   6. renderiza con sonido y deja el mp4 y el texto en Redes/TikTok
 *   7. anota la fecha en `publicados.json` para no repetirla
 *
 * Lo que NO hace, y por qué:
 *
 *   - PUBLICAR. La API de TikTok pide registrar una app y pasar una
 *     auditoría, y un video que se publica solo publica también los errores.
 *   - BAJAR ESCUDOS. Los escudos salen de `escudos.json`, el catálogo que
 *     arma `catalogo-escudos.mjs` de una sola vez. Antes, cuando faltaba un
 *     escudo, este comando lo buscaba en caliente en TheSportsDB por el
 *     nombre corto de Promiedos: así entró el escudo de FC Puimur para
 *     "Man Utd" y el de Deportivo Cali para "Deportivo" (2026-09-20). Ahora,
 *     si un club no está en el catálogo, la placa sale con sus iniciales y la
 *     guarda lo avisa.
 */
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { agenda, leerLiga, LIGAS } from './datos-futbol.mjs'
import { lineas } from './lineas-futbol.mjs'
import { equipo } from './equipos.mjs'
import { marcar } from './estado.mjs'
import { avisar } from './avisar.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
const ENTREGA = '/mnt/c/Users/Vivobook 14/Desktop/Redes/TikTok'
const REGISTRO = join(AQUI, 'publicados.json')

const arg = (n, d = '') => (process.argv.find((a) => a.startsWith(`--${n}=`)) || `=${d}`).split('=').slice(1).join('=')
const tiene = (n) => process.argv.includes(`--${n}`)

/* Cómo se viste el robot en cada liga.
   SIN MÚSICA a propósito (decidido el 2026-09-20): el video sale solo con
   los efectos, y la música se la pone Valentín en TikTok al subirlo, que es
   lo que el algoritmo empuja. Si el video trajera su propia cama, se
   superpondría con el sonido elegido en la app. */
const ESTILO = {
  premier: { vestuario: null },
  bundesliga: { vestuario: 'aleman' },
  laliga: { vestuario: 'espanol' },
  seriea: { vestuario: 'italiano' },
  argentina: { vestuario: 'argentino' },
  ligue1: { vestuario: null },
}

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

/* el nombre como se escribe en una frase (en pantalla va en mayúsculas) */
const EN_TEXTO = {
  premier: 'la Premier League', laliga: 'LaLiga', seriea: 'la Serie A',
  bundesliga: 'la Bundesliga', ligue1: 'la Ligue 1', argentina: 'la Liga Profesional',
}

function golesDe(p, lado) {
  return p.goles.filter((g) => g.equipo === lado)
    .map((g) => `${g.quien}${g.enContra ? ' (e/c)' : ''} <i>${g.minuto}</i>`)
}

function rojasDe(p, lado) {
  return p.rojas.filter((r) => r.equipo === lado)
    .map((r) => `<span class="roja">${r.quien} ${r.minuto}</span>`)
}

/* ── 1 a 4: los datos para la pieza ─────────────────────────────────────── */
export function armar(clave) {
  const datos = leerLiga(clave)
  const buenos = datos.partidos.filter((p) => p.coherente !== false)
  const descartados = datos.partidos.length - buenos.length
  const estilo = ESTILO[clave] || {}

  const partidos = buenos.map((p) => {
    const l = lineas(p)
    const L = equipo(p.local), V = equipo(p.visita)
    return {
      local: { id: L.id, nombre: L.nombre, color: L.color, ini: L.ini, verificado: L.verificado },
      visita: { id: V.id, nombre: V.nombre, color: V.color, ini: V.ini, verificado: V.verificado },
      marcador: p.marcador,
      golesL: [...golesDe(p, 'local'), ...rojasDe(p, 'local')],
      golesV: [...golesDe(p, 'visita'), ...rojasDe(p, 'visita')],
      stat: l.stat,
      dato: l.dato,
      globo: l.globo,
    }
  })

  /* la tabla, solo si es coherente con la fecha */
  const tabla = datos.tabla?.coherente
    ? {
        titulo: 'LA TABLA', pie: `Fecha ${datos.fecha}`,
        filas: datos.tabla.filas.slice(0, 5).map((f) => [String(f.pos), f.equipo, String(f.pj), String(f.pts)]),
        globo: `${datos.tabla.filas[0]?.equipo} está arriba`,
      }
    : null

  /* lo que viene, si quedó algo por jugar */
  const proximos = datos.proximos.length
    ? {
        titulo: 'LO QUE VIENE', pie: `${LIGAS[clave].nombre} · fecha ${datos.fecha}`,
        filas: datos.proximos.slice(0, 5).map((x) => ['', `${x.local} - ${x.visita}`, '', x.estado]),
        globo: 'Todavía falta',
      }
    : null

  /* Los escudos que faltan NO se bajan: se reportan. Un club puede faltar por
     dos motivos distintos y conviene separarlos, porque se arreglan distinto:
     si no está en el catálogo, hay que correr `catalogo-escudos.mjs`; si está
     en el catálogo pero falta el PNG, se corre con `--rehacer`. */
  const clubes = [...new Map(partidos.flatMap((p) => [p.local, p.visita]).map((e) => [e.id, e])).values()]
  const sinEscudo = clubes
    .filter((e) => !e.verificado || !existsSync(join(AQUI, 'escudos', `${e.id}.png`)))
    .map((e) => ({ nombre: e.nombre, id: e.id, enCatalogo: e.verificado }))

  return {
    clave,
    nombre: LIGAS[clave].nombre,
    fecha: `${DIAS[new Date().getDay()].toUpperCase()} ${datos.dia}`,
    jornada: `FECHA ${datos.fecha}`,
    bajada: 'Los goles, la tabla y lo que viene',
    saludo: `Así quedó la fecha de ${LIGAS[clave].nombre}`,
    enTexto: EN_TEXTO[clave] || LIGAS[clave].nombre,
    vestuario: estilo.vestuario ?? null,
    sinMusica: true,
    partidos,
    tabla,
    goleadores: proximos,
    _dia: datos.dia,
    _descartados: descartados,
    /* lo que la guarda mira antes de dejar publicar */
    _descartadosDetalle: datos.partidos
      .filter((p) => p.coherente === false)
      .map((p) => `${p.local} ${p.marcador[0]}-${p.marcador[1]} ${p.visita}`),
    _sinEscudo: sinEscudo,
  }
}

/* ── La guarda ───────────────────────────────────────────────────────────
   Los dos problemas que antes pasaban en silencio, ahora se cuentan. Y se
   tratan distinto a propósito, porque no cuestan lo mismo:

     - UN ESCUDO QUE FALTA no frena nada. La placa sale con las iniciales del
       club, que se banca, y el aviso dice qué correr para arreglarlo.
     - UN PARTIDO DESCARTADO sí frena. El 20/09 se publicó LaLiga con dos
       partidos menos, porque los goles leídos no daban el marcador, y no
       quedó rastro de eso en ningún lado. Un video al que le falta un partido
       es peor que no tener video: es un video equivocado.

   Va en su propia función, y no suelta dentro del comando, para poder
   probarla sin depender de que hoy se juegue. Devuelve qué avisar, qué
   imprimir y, si frena, por qué. Quien la llama decide si respeta el freno:
   `hacer-fecha.mjs` lo respeta salvo con --forzar. */
export function revisar(fecha) {
  const avisos = [], lineas = []

  const sinEscudo = fecha._sinEscudo || []
  if (sinEscudo.length) {
    avisos.push(`${sinEscudo.length} club(es) sin escudo, la placa va con iniciales.`)
    const fuera = sinEscudo.filter((e) => !e.enCatalogo).map((e) => e.nombre)
    const sinPng = sinEscudo.filter((e) => e.enCatalogo).map((e) => e.id)
    if (fuera.length) lineas.push(`  fuera del catálogo: ${fuera.join(', ')} → corré: node catalogo-escudos.mjs --liga=${fecha.clave}`)
    if (sinPng.length) lineas.push(`  sin el PNG: ${sinPng.join(', ')} → corré: node catalogo-escudos.mjs --liga=${fecha.clave} --rehacer`)
  }

  let frena = null
  if (fecha._descartados) {
    avisos.push(`NO publico, se descartaron ${fecha._descartados} partido(s). Revisalo vos.`)
    for (const d of fecha._descartadosDetalle || []) {
      lineas.push(`  descartado: ${d} (los goles leídos no dan el marcador)`)
    }
    frena = `${fecha._descartados} partido(s) con goles que no dan el marcador`
  }

  return { avisos, lineas, frena }
}

/* ── El texto de la publicación ─────────────────────────────────────────── */
function textoPublicacion(f) {
  /* el `stat` ya viene escrito como oración: no se toca (antes se pasaba a
     minúscula y quedaba "brobbey hizo los tres") */
  const tres = f.partidos.slice(0, 3)
    .map((p) => `${p.local.nombre} ${p.marcador[0]}-${p.marcador[1]} ${p.visita.nombre}. ${p.stat}`)
  return `Así quedó la fecha de ${EN_TEXTO[f.clave] || f.nombre}.\n\n${tres.join('\n')}\n\n¿Cuál te sorprendió más?`
}

/* ── El archivo para que Valentín cambie una línea ──────────────────────── */
export function hojaDeLineas(f) {
  const bloques = f.partidos.map((p, i) => [
    `[${i + 1}] ${p.local.nombre} ${p.marcador[0]}-${p.marcador[1]} ${p.visita.nombre}`,
    `dato : ${p.stat}`,
    `robot: ${p.dato.replace(/<\/?span>/g, '*')}`,
    `globo: ${p.globo}`,
  ].join('\n')).join('\n\n')
  return `# ${f.nombre} · ${f.fecha}
# Cambiá lo que quieras de estas líneas y guardá el archivo. Después corré:
#     node rehacer.mjs --liga=${f.clave} --dia=${f._dia.replace('/', '-')}
# y el video se rehace con tus frases (tarda lo mismo que un render normal).
#
# dato  = el renglón gris de la placa (el hecho)
# robot = la frase de abajo, la que tiene la ironía. Lo que va entre *asteriscos*
#         sale resaltado en verde.
# globo = lo que dice el robot arriba. Cortito, que se lea de un vistazo.

${bloques}
`
}

/* ── El registro, para no repetir una fecha ya publicada ────────────────── */
const registro = () => (existsSync(REGISTRO) ? JSON.parse(readFileSync(REGISTRO, 'utf8')) : {})
const yaEsta = (clave, dia) => (registro()[clave] || []).includes(dia)
function anotar(clave, dia) {
  const r = registro()
  r[clave] = [...new Set([...(r[clave] || []), dia])].slice(-20)
  writeFileSync(REGISTRO, JSON.stringify(r, null, 2))
}

/* ── El comando ─────────────────────────────────────────────────────────── */
if ((process.argv[1] || '').endsWith('hacer-fecha.mjs')) {
  const clave = arg('liga', 'premier')
  if (!LIGAS[clave]) throw new Error(`liga desconocida: ${clave}`)

  /* Red de seguridad: aunque a este comando lo llame otro, NO se arma el
     video si algún partido del día sigue en juego o falta jugarse. Si no,
     queda un partido afuera (pasó el 20-09: se armó la Premier mientras
     Fulham-Man Utd iba 73'). Con --forzar se saltea a propósito. */
  const hoy = agenda(clave)
  const faltan = hoy.partidos.filter((x) => x.estado !== 'Final')
  if (faltan.length && !tiene('forzar')) {
    const detalle = faltan.map((x) => `${x.local}-${x.visita} (${x.estado})`).join(', ')
    console.log(`La fecha de ${clave} no terminó: ${detalle}`)
    console.log('No hago el video para no dejar un partido afuera. Con --forzar se hace igual.')
    process.exit(0)
  }

  const fecha = armar(clave)
  if (!fecha.partidos.length) throw new Error('la fecha no tiene partidos usables')
  console.log(`${fecha.nombre} · ${fecha.fecha} · ${fecha.partidos.length} partidos` +
    (fecha._descartados ? ` (${fecha._descartados} descartados por datos incompletos)` : ''))
  for (const p of fecha.partidos) console.log(`  ${p.local.nombre} ${p.marcador[0]}-${p.marcador[1]} ${p.visita.nombre} · ${p.globo}`)

  const revision = revisar(fecha)
  for (const l of revision.lineas) console.log(l)
  for (const a of revision.avisos) avisar(`${clave}: ${a}`)
  if (revision.frena && !tiene('forzar')) {
    console.log('\nCon --forzar se hace igual, con esos partidos afuera.')
    marcar(clave, { etapa: 'revisar', partidos: fecha.partidos.length + fecha._descartados,
      terminados: fecha.partidos.length, detalle: revision.frena })
    process.exit(0)
  }

  if (yaEsta(clave, fecha._dia) && !tiene('forzar')) {
    console.log(`\nEsta fecha (${fecha._dia}) ya se hizo. Con --forzar se rehace igual.`)
    process.exit(0)
  }

  writeFileSync(join(AQUI, 'datos-auto.js'), `window.VEXTER_FECHA = ${JSON.stringify(fecha, null, 2)}\n`)
  console.log('\nDatos escritos en datos-auto.js')
  if (tiene('sin-render')) process.exit(0)

  /* cuántos cuadros va a tener, para la barra del tablero: los mismos
     tiempos que usa la pieza (2,8 de intro + 6,2 por partido + 5,6 por panel
     + 3,4 de cierre) a 30 cuadros por segundo */
  const paneles = [fecha.tabla, fecha.goleadores].filter(Boolean).length
  const cuadros = Math.round((2.8 + fecha.partidos.length * 6.2 + paneles * 5.6 + 3.4) * 30)
  marcar(clave, { etapa: 'armando', cuadros, detalle: `renderizando ${cuadros} cuadros` })

  console.log('Renderizando…')
  execFileSync('node', [join(AQUI, 'render.mjs'), '--html=futbol-fecha.html', '--f=tiktok', '--jobs=4', '--q=auto=1'],
    { cwd: AQUI, stdio: 'inherit' })

  /* cada día su carpeta: Redes/TikTok/20-09/. Windows no acepta la barra en
     el nombre, así que el 20/09 se guarda como 20-09. */
  const mp4 = join(AQUI, 'salida', 'futbol-fecha-auto-1-tiktok-1080x1920.mp4')
  const carpeta = join(ENTREGA, fecha._dia.replace('/', '-'))
  mkdirSync(carpeta, { recursive: true })
  const nombreFinal = `${clave}-tiktok-1080x1920.mp4`
  copyFileSync(mp4, join(carpeta, nombreFinal))
  writeFileSync(join(carpeta, `textos-${clave}.txt`),
    `${fecha.nombre} · ${fecha.fecha}\nArmado solo por hacer-fecha.mjs\n\n${textoPublicacion(fecha)}\n`)
  /* la hoja editable y los datos crudos, para poder rehacerlo con otra frase */
  writeFileSync(join(carpeta, `lineas-${clave}.txt`), hojaDeLineas(fecha))
  writeFileSync(join(AQUI, `datos-${clave}-${fecha._dia.replace('/', '-')}.json`), JSON.stringify(fecha, null, 2))
  anotar(clave, fecha._dia)
  console.log(`\nListo: ${join(carpeta, nombreFinal)}`)
}
