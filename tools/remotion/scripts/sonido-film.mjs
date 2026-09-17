/* Sonido del film, mezclado con el motor de la fabrica
   (tools/video-factory/sonido.mjs) a partir de los archivos REALES de
   tools/video-factory/sonidos/ (todos anotados en su FUENTES.md).
   Uso: node scripts/sonido-film.mjs

   Los tiempos salen de medir donde pica cada archivo, no a ojo:
   el barrido pica a 1,5 s, la notificacion arranca en 0 y el cierre pica
   a 1,0 s. Por eso cada cue entra ANTES del momento del video. */
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { sintetizar } from '../../video-factory/sonido.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
const destino = join(AQUI, '..', 'public', 'film-sonido.wav')
mkdirSync(dirname(destino), { recursive: true })

const DRONE = 'sonidos/soundreality-deep-drone-588746.mp3'
const WHOOSH = 'sonidos/lordsonny-cinematic-whoosh-reverse-161307.mp3'
const NOTI = 'sonidos/soundreality-notification-good-427346.mp3'
const CIERRE = 'sonidos/breakzstudios-epic-trailer-logo-reveal-333642.mp3'

const cues = [
  /* base: suena bajo todo el video y se corre debajo de los golpes */
  { tipo: 'archivo', archivo: DRONE, t: 0, desde: 3, dur: 21, vol: .5, entra: 1.2, sale: 3,
    curva: [[0, .5], [3, .55], [5, .38], [7.2, .38], [9, .5], [14.5, .42], [16, .5], [21, .45]] },
  /* el celular se enciende y gira de frente (pico del video: 4,6 s) */
  { tipo: 'archivo', archivo: WHOOSH, t: 3.1, dur: 3.2, vol: .5, sale: .6 },
  /* el mensaje del cliente y la respuesta del asistente */
  { tipo: 'archivo', archivo: NOTI, t: 5.0, dur: 1.6, vol: .45, sale: .4 },
  { tipo: 'archivo', archivo: NOTI, t: 7.4, dur: 1.8, vol: .7, sale: .5 },
  /* el celular sale de cuadro (pico del video: 13,0 s) */
  { tipo: 'archivo', archivo: WHOOSH, t: 11.5, dur: 2.6, vol: .42, sale: .6 },
  /* la marca (pico del video: 15,8 s) */
  { tipo: 'archivo', archivo: CIERRE, t: 14.8, dur: 6.2, vol: .85, sale: 1.6 },
]
sintetizar(cues, 21, destino)
console.log('Listo:', destino)
