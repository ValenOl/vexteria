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
import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import os from 'node:os'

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

  /* ── De cine (2026-09-14, para gran-premio.html) ─────────────────────────
     Musica de tension y efectos grandes, sintetizados igual que el resto:
     sin licencias. Los volumenes estan pensados para convivir con el golpe,
     que es el pico que manda en la normalizacion. */

  /* tension: la musica de fondo. Zumbido grave + bajo que pulsa en corcheas y
     acelera + cuerdas en tremolo que suben. `nivel` [desde, hasta] la
     intensidad; `bpm` el pulso de partida. */
  tension: (buf, c) => {
    const d = c.dur || 8, bpm = c.bpm || 100
    const [n0, n1] = c.nivel || [.4, 1]
    const nivel = (t) => n0 + (n1 - n0) * Math.min(1, t / d)
    const fade = (t) => Math.min(1, t / .6, (d - t) / .3)
    /* zumbido: dos sierras de 8 armonicos, apenas desafinadas, oscuras */
    sumar(buf, c.t, d, (t) => (sierra(55, t, 6) + sierra(55.35, t, 6)) * .5 * fade(t) * (.5 + .5 * nivel(t)), .16)
    /* bajo en corcheas: la, la, la, do. Acelera hasta un 30 % */
    const notas = [55, 55, 55, 65.41]
    let tt = 0, k = 0
    while (tt < d - .05) {
      const p = tt / d
      const paso = 30 / bpm / (1 + .3 * p * p)
      const f = notas[k % 4], ini = tt, vol = .22 + .3 * nivel(ini)
      sumar(buf, c.t + ini, .22, (u) => (seno(f, u) + .45 * seno(f * 2, u) + .2 * seno(f * 3, u)) * env(u, .004, .07) * fade(ini), vol)
      if (k % 2 === 0) {
        const n = ruido(700 + k)
        let hp = 0, prev = 0
        sumar(buf, c.t + ini, .04, (u) => { const x = n(); hp = .8 * (hp + x - prev); prev = x; return hp * env(u, .001, .01) }, .05 * nivel(ini))
      }
      tt += paso
      k++
    }
    /* cuerdas: la menor en tremolo, suben con la intensidad al cuadrado */
    sumar(buf, c.t, d, (t) => {
      const q = Math.max(0, nivel(t) - .3) / .7
      const trem = .6 + .4 * Math.sin(2 * Math.PI * 11 * t)
      return (seno(220, t) + seno(261.63, t) * .8 + seno(329.63, t) * .7 + seno(440.4, t) * .4) * trem * q * q * fade(t)
    }, .05)
  },

  /* motor: un F1 que pasa, modelado y no dibujado. La primera version eran
     armonicos limpios con la curva de tono a mano y sonaba a organo.
       - Explosiones: un V6 a ~11.500 rpm dispara 3 veces por vuelta, unas 575
         por segundo. Cada una es un pulso que decae, con amplitud apenas
         distinta de la anterior: esa irregularidad es lo que suena vivo.
       - Doppler fisico: el auto pasa a `vel` m/s a `dist` metros. La
         frecuencia sale de la velocidad radial y el volumen de 1/distancia,
         asi el "neeeeooww" y la subida y caida de volumen salen solos.
       - Escape y aire: filtros resonantes (420, 1100 y 2600 Hz) le dan el
         timbre metalico; ruido filtrado es el aire. Y un cambio de marcha al
         pasar. Pasa por la mitad de `dur`. */
  motor: (buf, c) => {
    const d = c.dur || 1.6, C = 343, v = c.vel || 82, dist = c.dist || 7, tc = d / 2
    const rpmBase = c.rpm || 11500
    const n = ruido(401 + Math.round(c.t * 100))
    const f1 = pasabanda(1100, 2.2), f2 = pasabanda(2600, 3), f3 = pasabanda(420, 1.5), aireF = pasabanda(3500, .8)
    let fase = 0, amp = 1
    sumar(buf, c.t, d, (t) => {
      const x = v * (t - tc), r = Math.sqrt(x * x + dist * dist)
      const doppler = 1 / (1 + (v * x / r) / C)
      const o = t - tc
      const cambio = o > .12 && o < .22 ? .85 + .15 * ((o - .12) / .1) : 1
      const rpm = rpmBase * (.96 + .06 * (t / d)) * cambio
      const antes = fase
      fase += (rpm / 60 * 3 * doppler) / SR
      if (Math.floor(fase) !== Math.floor(antes)) amp = .75 + .5 * (n() * .5 + .5)
      const pulso = Math.exp(-(fase % 1) * 9) * amp - .11
      const raw = pulso + .1 * Math.sin(2 * Math.PI * fase / 3) + .08 * n()
      const tono = f1(raw) * 1.4 + f2(raw) * .9 + f3(raw) * .8
      return (tono + .35 * aireF(n())) * Math.min(1, 2.5 / r) * Math.min(1, t / .05, (d - t) / .1)
    }, 2.2)
  },

  /* riser: ruido que se abre y un seno que sube de 180 a 1400 Hz */
  riser: (buf, c) => {
    const d = c.dur || 2
    const n = ruido(77)
    let lp = 0, fase = 0
    sumar(buf, c.t, d, (t) => {
      const p = t / d
      lp += (.01 + .4 * p * p) * (n() - lp)
      fase += (180 * Math.pow(1400 / 180, p)) / SR
      return (lp * .8 + .35 * Math.sin(2 * Math.PI * fase)) * p * p
    }, .5)
  },

  /* golpe: el impacto de trailer. Sub que cae de 70 a 32 Hz, ruido grave y cola */
  golpe: (buf, c) => {
    sumar(buf, c.t, 2.2, (t) => seno(32 + 38 * Math.exp(-t / .08), t) * env(t, .003, .55), 1)
    const n = ruido(123)
    let lp = 0
    sumar(buf, c.t, .5, (t) => { lp += .12 * (n() - lp); return lp * env(t, .002, .12) }, 1.1)
  },

  /* latido: lub-dub a `bpm` durante `dur` */
  latido: (buf, c) => {
    const d = c.dur || 4, per = 60 / (c.bpm || 72)
    for (let tt = 0; tt < d - .3; tt += per) {
      sumar(buf, c.t + tt, .25, (u) => seno(52 + 30 * Math.exp(-u / .02), u) * env(u, .004, .06), .55)
      sumar(buf, c.t + tt + .24, .25, (u) => seno(46 + 24 * Math.exp(-u / .02), u) * env(u, .004, .05), .38)
    }
  },

  /* acorde: la resolucion, la mayor abierto que entra lento y se va apagando */
  acorde: (buf, c) => {
    const d = c.dur || 8
    const voces = [55, 110, 138.59, 164.81, 220, 277.18, 329.63]
    sumar(buf, c.t, d, (t) => {
      const e = Math.min(1, t / 1.2) * Math.min(1, (d - t) / 2.5)
      let s = 0
      voces.forEach((f, i) => { s += (sierra(f, t, 5) + sierra(f * 1.003, t, 5)) * (i === 0 ? .9 : .5) / (1 + i * .15) })
      const brillo = .15 * seno(659.25, t) * (.5 + .5 * Math.sin(2 * Math.PI * .5 * t))
      return (s * .18 + brillo) * e
    }, .45)
  },
}

/* archivo: un mp3 o wav de tools/video-factory/sonidos/, ubicado en `t`.
   `desde` salta los primeros segundos del archivo, `dur` corta, `vol` el
   volumen, `entra`/`sale` fundidos en segundos, y `curva` [[t, vol], ...] una
   automatizacion de volumen en tiempo del VIDEO (para bajar la musica debajo
   de la radio, por ejemplo). Solo archivos anotados en sonidos/FUENTES.md. */
EFECTOS.archivo = (buf, c) => {
  const pcm = decodificar(c.archivo)
  const desde = Math.round((c.desde || 0) * SR)
  const largo = Math.min(pcm.length - desde, Math.round((c.dur ?? (pcm.length / SR)) * SR))
  const entra = (c.entra || 0) * SR, sale = (c.sale || 0) * SR
  const a = Math.round(c.t * SR)
  for (let i = 0; i < largo; i++) {
    const k = a + i
    if (k < 0 || k >= buf.length) continue
    let g = c.vol ?? 1
    if (entra && i < entra) g *= i / entra
    if (sale && i > largo - sale) g *= (largo - i) / sale
    if (c.curva) g *= curvaEn(c.curva, k / SR)
    buf[k] += pcm[desde + i] * g
  }
}
const cacheAudio = new Map()
function decodificar(archivo) {
  if (cacheAudio.has(archivo)) return cacheAudio.get(archivo)
  const ruta = join(dirname(fileURLToPath(import.meta.url)), archivo)
  const raw = execFileSync(join(os.homedir(), '.local/bin/ffmpeg'), ['-v', 'error', '-i', ruta, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 })
  const pcm = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4)
  cacheAudio.set(archivo, pcm)
  return pcm
}
function curvaEn(puntos, t) {
  if (t <= puntos[0][0]) return puntos[0][1]
  for (let i = 1; i < puntos.length; i++) {
    const [t1, v1] = puntos[i], [t0, v0] = puntos[i - 1]
    if (t <= t1) return v0 + (v1 - v0) * (t - t0) / (t1 - t0 || 1)
  }
  return puntos[puntos.length - 1][1]
}

/* filtro pasabanda (biquad, RBJ): devuelve una funcion con estado, muestra a muestra */
function pasabanda(fc, q) {
  const w = 2 * Math.PI * fc / SR, al = Math.sin(w) / (2 * q)
  const a0 = 1 + al, a1 = -2 * Math.cos(w), a2 = 1 - al
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  return (x) => {
    const y = (al * x - al * x2 - a1 * y1 - a2 * y2) / a0
    x2 = x1; x1 = x; y2 = y1; y1 = y
    return y
  }
}

/* sierra con `n` armonicos: sin aliasing y con un timbre mas calido que la cruda */
function sierra(f, t, n = 8) {
  let s = 0
  for (let k = 1; k <= n; k++) s += Math.sin(2 * Math.PI * k * f * t) / k
  return s * .55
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
