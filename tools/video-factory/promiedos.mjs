#!/usr/bin/env node
/**
 * Lee PROMIEDOS y devuelve los partidos en JSON.
 *
 *   node promiedos.mjs                        # los partidos de hoy (portada)
 *   node promiedos.mjs --url=https://www.promiedos.com.ar/league/premier-league/hi
 *   node promiedos.mjs --crudo                # el texto plano, para mirar a ojo
 *
 * Por qué así y no con fetch: Promiedos arma la página con JavaScript, así que
 * el HTML crudo llega vacío (solo los "cargando"). Se usa el MISMO Chrome de
 * Windows que usa render.mjs, con `--dump-dom`, que devuelve el DOM ya
 * ejecutado. El Nine, la otra opción, responde 403 a los programas.
 *
 * OJO con los goleadores: en el texto plano las dos columnas (local y visita)
 * quedan mezcladas, así que `goles` es una lista en crudo, en orden de
 * aparición, y NO dice de qué equipo es cada uno. Para una placa, el marcador
 * y los equipos salen de acá; los goleadores se confirman contra otra fuente.
 */
import { execFileSync } from 'node:child_process'
import os from 'node:os'
import { join } from 'node:path'

const CHROME = '/mnt/c/Program Files/Google/Chrome/Application/chrome.exe'
const arg = (n, d) => {
  const v = process.argv.find((a) => a.startsWith(`--${n}=`))
  return v ? v.slice(n.length + 3) : d
}
const url = arg('url', 'https://www.promiedos.com.ar/')
const crudo = process.argv.includes('--crudo')

const aWin = (p) => execFileSync('wslpath', ['-w', p]).toString().trim()
const dom = execFileSync(CHROME, [
  '--headless=new', '--disable-gpu', '--virtual-time-budget=20000',
  `--user-data-dir=${aWin(join(os.tmpdir(), 'vexter-promiedos'))}`,
  '--dump-dom', url,
], { maxBuffer: 1 << 28, timeout: 120000, stdio: ['ignore', 'pipe', 'ignore'] }).toString()

const texto = dom
  .replace(/<script[\s\S]*?<\/script>/g, ' ')
  .replace(/<style[\s\S]*?<\/style>/g, ' ')
  .replace(/<[^>]+>/g, '\n')
  .replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#39;/g, "'")
const lineas = texto.split('\n').map((l) => l.trim()).filter(Boolean)

if (crudo) { console.log(lineas.join('\n')); process.exit(0) }

/* Un partido es: estado ("Final", "21:15", "ET"...), local, gol, "-", gol,
   visita. Después vienen los goleadores hasta el próximo estado. */
/* el estado de un partido. OJO: el minuto de un gol ("62'") se parece al
   minuto de un partido en curso, asi que para cortar la lista de goles se usa
   CORTE, que no incluye minutos sueltos: si no, la lista quedaba vacia. */
const ESTADO = /^(Final|Entretiempo|ET|Susp\.?|\d{1,2}:\d{2}|\d{1,3}')$/
const CORTE = /^(Final|Entretiempo|Susp\.?|\d{1,2}:\d{2})$/
const MINUTO = /^\d{1,3}'?(\+\d)?'?$/
const partidos = []
for (let i = 0; i < lineas.length - 5; i++) {
  if (!ESTADO.test(lineas[i])) continue
  const [estado, local, gl, guion, gv, visita] = lineas.slice(i, i + 6)
  if (guion !== '-' || !/^\d+$/.test(gl) || !/^\d+$/.test(gv)) continue
  const goles = []
  for (let k = i + 6; k < lineas.length && !CORTE.test(lineas[k]); k++) {
    if (MINUTO.test(lineas[k]) && lineas[k + 1] && !MINUTO.test(lineas[k + 1])) {
      goles.push({ minuto: lineas[k].replace(/'?$/, "'"), quien: lineas[k + 1].replace(/;$/, '') })
      k++
    }
  }
  partidos.push({ estado, local, visita, marcador: [Number(gl), Number(gv)], goles })
  i += 5
}

console.log(JSON.stringify({ url, partidos }, null, 2))
