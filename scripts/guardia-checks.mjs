#!/usr/bin/env node
/**
 * Guarda contra checks que mienten.
 *
 * EL PROBLEMA QUE RESUELVE
 * ------------------------
 * Los 4 sitios Astro tenían `"typecheck": "astro check"` sin `@astrojs/check`
 * instalado. El CLI abría un prompt interactivo ("¿lo instalo?"), no recibía
 * respuesta y SALÍA CON CÓDIGO 0. Turbo leyó eso como éxito. Durante semanas
 * el typecheck de 4 workspaces no verificó absolutamente nada, en verde.
 * `packages/site-kit` tenía la misma enfermedad en su forma más pura: un
 * `echo` como typecheck.
 *
 * El patrón es siempre el mismo: UN COMANDO QUE DICE "TODO BIEN" SIN HABER
 * MIRADO NADA. Y un comando así es peor que no tener check, porque además
 * te da confianza.
 *
 * POR QUÉ ESTE CRITERIO Y NO OTRO
 * -------------------------------
 * La tentación es verificar la SALIDA: exigir que aparezca el bloque
 * "Result (N files): - 0 errors". Eso es frágil de manera garantizada — el
 * formato del resumen es un detalle de presentación de `@astrojs/check`, y el
 * día que Astro lo cambie la guarda rompe el pipeline sin que haya nada roto.
 * Una guarda que grita en falso se termina desactivando, y ahí perdimos todo.
 *
 * Esta guarda es ESTÁTICA y mira el CONTRATO DEL REPO, no la salida de nadie:
 *
 *   1. Todo workspace declara un script `typecheck`. Sin script, turbo lo
 *      saltea en silencio y el workspace queda invisible: otro "todo bien"
 *      sin haber mirado.
 *   2. Ese script invoca un checker REAL de la lista blanca de abajo. Un
 *      `echo`, un `true`, un `exit 0` o cualquier cosa que no reconozcamos
 *      se rechaza.
 *   3. Las herramientas que ese checker necesita están DECLARADAS en el
 *      package.json del workspace Y presentes en su node_modules. Esto es
 *      exactamente lo que faltaba en el bug original: `astro check` sin
 *      `@astrojs/check`.
 *
 * Nada de esto depende de la versión de Astro ni del texto que imprima. La
 * lista blanca sí hay que tocarla si mañana entra un checker nuevo (vue-tsc,
 * svelte-check), y eso es a propósito: sumar un checker es una decisión, y
 * quien la toma tiene que venir acá y decir cuáles son sus dependencias.
 *
 * EL TRADEOFF, DICHO CLARO
 * ------------------------
 * Esto verifica que el check PUEDA correr de verdad, no que HAYA corrido.
 * Un `tsc --noEmit` con un `include` que no matchea ningún archivo pasa esta
 * guarda. Es el precio de no acoplarse a la salida de una herramienta de
 * terceros. Cubre la clase de bug que nos pasó — herramienta ausente, script
 * de mentira, workspace invisible — que son las tres formas en que esto se
 * rompió y se puede volver a romper solo.
 *
 * Uso:
 *   node scripts/guardia-checks.mjs
 *   pnpm typecheck            (corre la guarda ANTES de turbo)
 */

import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/**
 * Lista blanca de checkers reales.
 *
 * `detecta`  — cómo reconocer el comando en el script de package.json.
 * `binario`  — el ejecutable que tiene que existir en node_modules/.bin.
 * `requiere` — paquetes que tienen que estar declarados Y instalados en el
 *              workspace. Sin uno de estos el checker no corre de verdad.
 */
const CHECKERS = [
  {
    nombre: 'astro check',
    // Va primero: "astro check" también contiene la palabra "check", pero no
    // contiene "tsc", así que el orden acá es por especificidad, no por azar.
    detecta: /(^|[\s&|;])astro\s+check(\s|$)/,
    binario: 'astro',
    requiere: ['astro', '@astrojs/check', 'typescript'],
  },
  {
    nombre: 'tsc',
    detecta: /(^|[\s&|;/])tsc(\s|$)/,
    binario: 'tsc',
    requiere: ['typescript'],
  },
]

/** Comandos que salen 0 sin mirar nada. Se detectan aparte para poder gritar claro. */
const NO_OPS = /^(echo|true|:|exit\s+0|node\s+-e\s+['"]{2})\b/

/** Lee un JSON, o null si no existe. */
function leerJson(ruta) {
  if (!existsSync(ruta)) return null
  try {
    return JSON.parse(readFileSync(ruta, 'utf8'))
  } catch (e) {
    throw new Error(`no pude parsear ${ruta}: ${e.message}`)
  }
}

/**
 * Los workspaces salen de pnpm-workspace.yaml, no de una lista hardcodeada:
 * si mañana alguien agrega `tools/*` a los globs, la guarda lo cubre sola.
 * Solo soporta globs de la forma `dir/*`, que es lo único que usamos.
 */
function descubrirWorkspaces() {
  const yaml = readFileSync(join(RAIZ, 'pnpm-workspace.yaml'), 'utf8')
  const globs = []
  let dentroDePackages = false
  for (const linea of yaml.split('\n')) {
    if (/^packages:\s*$/.test(linea)) {
      dentroDePackages = true
      continue
    }
    if (dentroDePackages) {
      const item = linea.match(/^\s*-\s*['"]?([^'"#\s]+)['"]?/)
      if (item) {
        globs.push(item[1])
        continue
      }
      if (linea.trim() !== '' && !linea.startsWith('#')) dentroDePackages = false
    }
  }

  const dirs = []
  for (const glob of globs) {
    if (glob.endsWith('/*')) {
      const padre = join(RAIZ, glob.slice(0, -2))
      if (!existsSync(padre)) continue
      for (const hijo of readdirSync(padre, { withFileTypes: true })) {
        if (!hijo.isDirectory()) continue
        const dir = join(padre, hijo.name)
        if (existsSync(join(dir, 'package.json'))) dirs.push(dir)
      }
    } else {
      const dir = join(RAIZ, glob)
      if (existsSync(join(dir, 'package.json'))) dirs.push(dir)
    }
  }
  return dirs.sort()
}

/** ¿Está el paquete declarado en package.json (cualquier campo de deps)? */
function estaDeclarado(pkg, nombre) {
  for (const campo of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
    if (pkg[campo] && nombre in pkg[campo]) return campo
  }
  return null
}

const fallas = []
const ok = []

for (const dir of descubrirWorkspaces()) {
  const rel = dir.slice(RAIZ.length + 1)
  const pkg = leerJson(join(dir, 'package.json'))
  const nombre = pkg.name ?? rel

  const falla = (motivo, arreglo) => fallas.push({ nombre, rel, motivo, arreglo })

  const script = pkg.scripts?.typecheck
  if (!script) {
    falla(
      'no declara un script "typecheck".',
      'Turbo saltea en silencio los workspaces sin el script, así que este quedaría\n' +
        '    sin verificar y el pipeline igual saldría en verde. Agregale un typecheck real.',
    )
    continue
  }

  const cmd = script.trim()

  if (NO_OPS.test(cmd)) {
    falla(
      `su typecheck no verifica nada, es un no-op:\n      ${cmd}`,
      'Un comando que sale 0 sin mirar nada es peor que no tener check: da confianza falsa.\n' +
        '    Poné un checker de verdad (tsc / astro check).',
    )
    continue
  }

  const checker = CHECKERS.find((c) => c.detecta.test(cmd))
  if (!checker) {
    falla(
      `no reconozco el checker de su typecheck:\n      ${cmd}`,
      'La guarda solo confía en checkers de su lista blanca (' +
        CHECKERS.map((c) => c.nombre).join(', ') +
        ').\n' +
        '    Si sumaste uno nuevo a propósito, declaralo en CHECKERS de scripts/guardia-checks.mjs\n' +
        '    junto con las dependencias que necesita para correr.',
    )
    continue
  }

  const problemas = []

  for (const dep of checker.requiere) {
    const campo = estaDeclarado(pkg, dep)
    if (!campo) {
      problemas.push(`"${dep}" no está declarado en su package.json`)
      continue
    }
    if (campo === 'peerDependencies') {
      problemas.push(
        `"${dep}" está solo como peerDependency; para correr su propio check ` +
          `lo necesita en devDependencies`,
      )
      continue
    }
    if (!existsSync(join(dir, 'node_modules', dep, 'package.json'))) {
      problemas.push(`"${dep}" está declarado pero NO instalado (falta correr pnpm install)`)
    }
  }

  const binario = join(dir, 'node_modules', '.bin', checker.binario)
  if (!existsSync(binario)) {
    problemas.push(`no existe el ejecutable node_modules/.bin/${checker.binario}`)
  }

  if (problemas.length > 0) {
    falla(
      `su typecheck usa "${checker.nombre}" pero no puede correr de verdad:\n` +
        problemas.map((p) => `      - ${p}`).join('\n'),
      'Este es EXACTAMENTE el bug original: `astro check` sin `@astrojs/check` abre un\n' +
        '    prompt interactivo y sale con código 0. Turbo lo lee como éxito y no se\n' +
        '    verifica nada. Instalá lo que falta antes de seguir.',
    )
    continue
  }

  ok.push(`${nombre.padEnd(22)} ${checker.nombre.padEnd(12)} (${rel})`)
}

const rojo = (s) => `\x1b[31m${s}\x1b[0m`
const verde = (s) => `\x1b[32m${s}\x1b[0m`
const negrita = (s) => `\x1b[1m${s}\x1b[0m`

if (fallas.length > 0) {
  console.error('')
  console.error(rojo(negrita('  ✗ GUARDA DE CHECKS: hay typechecks que no verifican nada')))
  console.error('')
  for (const f of fallas) {
    console.error(rojo(`  ✗ ${f.nombre}`) + `  (${f.rel})`)
    console.error(`    ${f.motivo}`)
    console.error(`    → ${f.arreglo}`)
    console.error('')
  }
  console.error(
    `  ${fallas.length} workspace(s) con el check roto. NO se corre turbo: un pipeline que`,
  )
  console.error('  sale en verde sin haber verificado es peor que uno que falla.')
  console.error('')
  process.exit(1)
}

console.log(verde('  ✓ guarda de checks: los ' + ok.length + ' workspaces tienen un typecheck real'))
for (const l of ok) console.log('    ' + l)
