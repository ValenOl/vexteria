/**
 * Efectos de sonido sintetizados, sin un solo archivo de audio.
 *
 * Por que sintetizar y no bajar efectos de un banco: igual que los cuadros,
 * el sonido tiene que salir IDENTICO del mismo comando dentro de un año, y no
 * depender de una licencia ni de un archivo que alguien borra. Todo sale de
 * senos, ruido y envolventes, con una semilla fija.
 *
 * La pieza declara sus efectos en un <script id="sonidos" type="application/json">
 * que arma su propio JS: [{ "t": 7.0, "tipo": "tic" }, ...]. render.mjs lo lee
 * con --dump-dom, llama a `sintetizar` y mete el WAV en el mp4.
 *
 * Tipos: tic, tac, pop, ding, buzz, hmm, sello, whoosh, redoble (con `dur`),
 * bips (con `dur`: la voz del robot, pitiditos cortos mientras habla).
 */
import { writeFileSync } from 'node:fs'

const SR = 44100

/* ruido blanco con semilla: el mismo en cada render */
function ruido(semilla) {
  let s = semilla >>> 0 || 1
  return () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1
}

/** Suma `fn(t)` al buffer entre `ini` y `ini + dur` segundos. */
function sumar(buf, ini, dur, fn, vol = 1) {
  const a = Math.max(0, Math.round(ini * SR))
  const b = Math.min(buf.length, Math.round((ini + dur) * SR))
  for (let i = a; i < b; i++) buf[i] += fn((i - a) / SR) * vol
}

const env = (t, ataque, caida) => (t < ataque ? t / ataque : Math.exp(-(t - ataque) / caida))
const seno = (f, t) => Math.sin(2 * Math.PI * f * t)

const EFECTOS = {
  tic: (buf, c) => sumar(buf, c.t, .06, (t) => seno(2100, t) * env(t, .001, .012), .45),
  tac: (buf, c) => sumar(buf, c.t, .06, (t) => seno(1500, t) * env(t, .001, .012), .45),

  /* pop: un seno que cae de 900 a 250 Hz. La caida es lo que suena a burbuja. */
  pop: (buf, c) => sumar(buf, c.t, .12, (t) => {
    const f = 250 + 650 * Math.exp(-t / .025)
    return Math.sin(2 * Math.PI * f * t) * env(t, .002, .035)
  }, .5),

  /* ding: arpegio mayor rapido, la "respuesta correcta" */
  ding: (buf, c) => {
    ;[1046.5, 1318.5, 1568].forEach((f, i) =>
      sumar(buf, c.t + i * .075, .9, (t) => (seno(f, t) + .3 * seno(f * 2, t)) * env(t, .003, .22), .32))
  },

  /* buzz: dos cuadradas desafinadas, la chicharra de "incorrecto" */
  buzz: (buf, c) => sumar(buf, c.t, .5, (t) => {
    const q = (f) => (Math.sin(2 * Math.PI * f * t) > 0 ? 1 : -1)
    const e = t < .01 ? t / .01 : t > .42 ? Math.max(0, (.5 - t) / .08) : 1
    return (q(110) + q(116.5)) * .5 * e
  }, .22),

  /* hmm: dos notas que bajan, la duda de "leyenda" */
  hmm: (buf, c) => {
    sumar(buf, c.t, .26, (t) => seno(523, t) * env(t, .01, .09), .38)
    sumar(buf, c.t + .2, .45, (t) => seno(392, t) * env(t, .01, .16), .38)
  },

  /* sello: golpe grave + chasquido de ruido. Es el que tiene que sentirse. */
  sello: (buf, c) => {
    sumar(buf, c.t, .3, (t) => seno(62 + 50 * Math.exp(-t / .03), t) * env(t, .002, .07), .9)
    const n = ruido(91)
    let lp = 0
    sumar(buf, c.t, .06, (t) => { lp += .35 * (n() - lp); return lp * env(t, .001, .015) }, .8)
  },

  /* whoosh: ruido por un pasabajos que se abre y se cierra */
  whoosh: (buf, c) => {
    const n = ruido(17)
    let lp = 0
    const d = c.dur || .4
    sumar(buf, c.t, d, (t) => {
      const p = t / d
      const k = .02 + .3 * Math.sin(Math.PI * p)
      lp += k * (n() - lp)
      return lp * Math.sin(Math.PI * p)
    }, .9)
  },

  /* redoble: golpecitos de ruido cada vez mas fuertes */
  redoble: (buf, c) => {
    const n = ruido(33)
    const d = c.dur || 1
    for (let k = 0; k < d * 28; k++) {
      const ini = k / 28
      const vol = .12 + .5 * (ini / d)
      let lp = 0
      sumar(buf, c.t + ini, .03, (t) => { lp += .5 * (n() - lp); return lp * env(t, .001, .008) }, vol)
    }
  },

  /* bips: la voz del robot. Pitiditos de 50 a 90 ms con alturas al azar (con semilla). */
  bips: (buf, c) => {
    const r = ruido(Math.round(c.t * 1000) + 5)
    let t = 0
    const d = c.dur || .8
    while (t < d) {
      const largo = .05 + .04 * (r() * .5 + .5)
      const f = 700 + 450 * (r() * .5 + .5)
      sumar(buf, c.t + t, largo, (u) => {
        const e = Math.min(1, u / .006, (largo - u) / .012)
        return (seno(f, u) + .25 * seno(f * 3, u)) * e
      }, .16)
      t += largo + .025 + .04 * (r() * .5 + .5)
    }
  },
}

/** Arma el WAV (mono, 16 bits) de `dur` segundos con los efectos de la lista. */
export function sintetizar(cues, dur, destino) {
  const buf = new Float32Array(Math.round(dur * SR))
  for (const c of cues) {
    const fx = EFECTOS[c.tipo]
    if (!fx) throw new Error(`efecto de sonido desconocido: ${c.tipo}`)
    fx(buf, c)
  }
  /* normaliza a -2 dB y recorta suave, para que ningun golpe distorsione */
  let pico = 0
  for (const v of buf) pico = Math.max(pico, Math.abs(v))
  const g = pico > 0 ? .8 / pico : 1

  const datos = Buffer.alloc(buf.length * 2)
  for (let i = 0; i < buf.length; i++) {
    const v = Math.tanh(buf[i] * g * 1.1)
    datos.writeInt16LE(Math.round(v * 32767), i * 2)
  }
  const cab = Buffer.alloc(44)
  cab.write('RIFF', 0); cab.writeUInt32LE(36 + datos.length, 4); cab.write('WAVE', 8)
  cab.write('fmt ', 12); cab.writeUInt32LE(16, 16); cab.writeUInt16LE(1, 20); cab.writeUInt16LE(1, 22)
  cab.writeUInt32LE(SR, 24); cab.writeUInt32LE(SR * 2, 28); cab.writeUInt16LE(2, 32); cab.writeUInt16LE(16, 34)
  cab.write('data', 36); cab.writeUInt32LE(datos.length, 40)
  writeFileSync(destino, Buffer.concat([cab, datos]))
}
