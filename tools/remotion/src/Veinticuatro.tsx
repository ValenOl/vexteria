import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion'
import { loadFont } from '@remotion/google-fonts/InterTight'
import { Celular } from './Celular'
import { Chat } from './Chat'
import { Robot } from './robot/Robot'

const { fontFamily } = loadFont('normal', { weights: ['500', '600', '700'], subsets: ['latin'] })

/* VEINTICUATRO · "Vexter contesta las 24hs"
   story 1080x1920 y feed 1080x1350 · 22 s · muda.

   Idea y orden de Valentín (2026-09-21). Su guion original era una escena
   dibujada: el bot sentado a un escritorio con mate y termo. Se descartó
   ("es horrible", "es poco profesional", "no sale bien") y se rehizo acá, en
   el lenguaje del film de producto que sí aprobó el 2026-09-17: estudio
   oscuro, el celular de titanio girando con la cámara, el widget REAL
   adentro, titulares que entran desenfocados palabra por palabra, y el
   ayudante como firma.

   Lo que se conserva de su guion, porque era lo bueno:
     - arranca de madrugada, que es el gancho;
     - la conversación es de un GIMNASIO;
     - pasa el tiempo y él sigue ahí;
     - cierra con "Vexter contesta las 24hs".

   Lo que cambia: el paso del tiempo no se cuenta con un sol y una luna
   dibujados, se cuenta con EL RELOJ DEL CELULAR, que es el reloj de verdad de
   la pieza y encima es producto real en escena.

   DATOS: todos salen de `packages/db/src/seed.ts`, del tenant
   `demo-gym-forma`. Horarios reales (lunes a viernes 7 a 22, sábados 9 a 14,
   DOMINGOS CERRADO), clases reales y la capacidad real del bot, que es
   RECOMENDAR un plan y TOMAR el pedido de la clase de prueba. No reserva
   nada: `AGENTS.md` §5.

   SIN EMOJIS: el Chrome de Linux no los tiene y salen cuadraditos. El saludo
   del seed trae un 💪 y acá va recortado. */
export const DUR_24 = 22

const cl = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const suave = Easing.bezier(.22, 1, .36, 1)
const io = Easing.bezier(.65, 0, .35, 1)
const tramo = (t: number, a: number, b: number, e = suave) => interpolate(t, [a, b], [0, 1], { ...cl, easing: e })

/* ── El chat del gimnasio ───────────────────────────────────────────────────
   Muestra la capacidad REAL del bot del gimnasio: recomienda el plan según
   cuántas veces por semana puede ir, y después ofrece anotar la clase de
   prueba. No dice precios y no reserva. */
const ACCENT = '#e8552f'
/* El saludo del seed son dos frases largas y ocupaba cuatro renglones de la
   pantalla. Va recortado, igual que en el film: la primera frase y nada mas. */
const SALUDO = 'Hola! Soy el asistente de Gimnasio Forma. ¿En qué te ayudo?'
const BURBUJAS = [
  { rol: 'user' as const,      texto: 'Puedo venir 3 veces por semana',                     t: 5.6 },
  { rol: 'assistant' as const, texto: 'Te conviene el Plan 3 Días: tres accesos por semana, sala y clases incluidas.', t: 7.4 },
  { rol: 'assistant' as const, texto: '¿Te anoto la clase de prueba gratis?',               t: 9.0 },
  { rol: 'user' as const,      texto: 'Sí, dale',                                           t: 10.6 },
  { rol: 'assistant' as const, texto: 'Listo, tomé el pedido. Del gimnasio te escriben para confirmarte el día.', t: 11.6 },
]

/* ── El reloj, que es el que cuenta el paso del tiempo ──────────────────────
   Arranca a las 03:47 y va saltando por el día. Se muestra DENTRO de la barra
   de estado del celular, así que es producto real y no un cartel. */
const HORAS: [number, string][] = [
  [0, '03:47'], [14.2, '09:12'], [15.4, '14:30'], [16.6, '19:05'], [17.8, '23:58'], [19.0, '03:47'],
]
const horaEn = (t: number) => {
  let h = HORAS[0][1]
  for (const [ini, txt] of HORAS) if (t >= ini) h = txt
  return h
}

/* ── Los titulares ─────────────────────────────────────────────────────────
   Regla de lectura: 1 s + 15 letras/s, mínimo 2,5 s. Cada uno declara su
   ventana y el render avisa por consola si no alcanza. */
const TITULARES = [
  { ini: 0,    fin: 4.0,  arriba: '03:47.', abajo: 'Tu gimnasio está cerrado.' },
  { ini: 4.0,  fin: 7.2,  arriba: '',       abajo: 'Alguien quiere anotarse.' },
  { ini: 7.2,  fin: 13.4, arriba: '',       abajo: 'Y alguien le contesta.' },
  { ini: 13.4, fin: 18.6, arriba: '',       abajo: 'A cualquier hora del día.' },
]
for (const h of TITULARES) {
  const pide = Math.max(2.5, 1 + [h.arriba, h.abajo].filter(Boolean).join(' ').length / 15)
  if (h.fin - h.ini + 1e-6 < pide) console.warn('REGLA DE LECTURA:', h.abajo, 'pide', pide.toFixed(2), 'y tiene', (h.fin - h.ini).toFixed(2))
}

/** palabras que entran desenfocadas y se enfocan, una detrás de otra */
const Titular = ({ t, ini, fin, texto, tam, peso, color, delay = 0 }: {
  t: number; ini: number; fin: number; texto: string; tam: number; peso: number; color: string; delay?: number
}) => {
  const sale = ini === 0 && t < .01 ? 0 : tramo(t, fin - .45, fin, io)
  return (
    <div style={{ fontFamily, fontSize: tam, fontWeight: peso, letterSpacing: '-0.04em', lineHeight: 1.02, color }}>
      {texto.split(' ').map((p, i) => {
        const e = ini === 0 ? 1 : tramo(t, ini + delay + i * .06, ini + delay + i * .06 + .7)
        return (
          <span key={i} style={{ display: 'inline-block', marginRight: '.24em', opacity: e * (1 - sale),
            filter: `blur(${(1 - e) * 18 + sale * 14}px)`, transform: `translateY(${(1 - e) * 26 - sale * 16}px)` }}>{p}</span>
        )
      })}
    </div>
  )
}

export const Veinticuatro = () => {
  const frame = useCurrentFrame()
  const { fps, height } = useVideoConfig()
  const t = frame / fps
  const story = height > 1500

  /* La story NO es el feed recortado: se re-encuadra. Zona segura de
     Instagram: 200 px arriba y 250 abajo. */
  const L = story
    /* `topeArriba` es hasta dónde puede subir el borde de arriba del celular.
       Sin él, la subida por mensaje lo mete en la zona del titular y el texto
       queda escrito ENCIMA del celular. Pasa sólo en el feed, que es 570 px
       más bajo que la story y tiene el titular mucho más arriba. */
    ? { titular: 300, bordeIni: 820, bordeFin: 640, cierre: 1200, robotY: 1340, robotCierreY: 660, zoom: 1.28, topeArriba: 470 }
    : { titular: 130, bordeIni: 500, bordeFin: 350, cierre: 800, robotY: 780, robotCierreY: 340, zoom: 1, topeArriba: 262 }

  /* ── la cámara y el celular ──
     Se enciende, viene al frente, la cámara se acerca mientras conversa, y al
     final se va para el costado a dejarle lugar al ayudante. */
  const enciende = tramo(t, 3.2, 4.5, io)
  const alFrente = tramo(t, 3.2, 5.1, io)
  const acerca = tramo(t, 6.8, 13.0, io)
  /* el latido de las horas: cada salto del reloj da un empujoncito de escala,
     así se SIENTE que pasó el tiempo y no solo se lee */
  const latido = HORAS.slice(1, 5).reduce((a, [ini]) => a + tramo(t, ini, ini + .18, io) * (1 - tramo(t, ini + .18, ini + .7, io)), 0)
  const seVa = tramo(t, 18.4, 20.0, io)

  const rotY = interpolate(alFrente, [0, 1], [-32, -6]) + interpolate(seVa, [0, 1], [0, 28]) + 1.5 * Math.sin(t * .9)
  const rotX = interpolate(alFrente, [0, 1], [13, 3]) + interpolate(seVa, [0, 1], [0, 4])
  const escala = (interpolate(alFrente, [0, 1], [.94, 1.3]) + .3 * acerca + .035 * latido - .2 * seVa) * L.zoom
  const borde = interpolate(alFrente, [0, 1], [L.bordeIni, L.bordeFin]) - 28 * acerca
  const posX = -1150 * seVa
  /* EL CELULAR SE LEVANTA a medida que crece la conversación.
     El encuadre fija el borde de ARRIBA del celular y deja que se corte
     abajo, que es lo que hace un film de producto. Pero entonces los mensajes
     nuevos, que se apilan hacia abajo, se van del cuadro: en la primera
     pasada "Listo, tomé el pedido" NO SE VEÍA, y es justo el mensaje que
     muestra el diferencial. Así que el celular sube un renglón por mensaje. */
  const sube = BURBUJAS.reduce((a, b) => a + tramo(t, b.t, b.t + .5, io) * 74, 0)
  /* el borde de arriba, ya con la subida, recortado por el tope */
  const bordeFinal = Math.max(L.topeArriba, borde - sube)
  const posY = bordeFinal + 535 * escala - height / 2 + 60 * (1 - tramo(t, 0, 3.2)) + 8 * Math.sin(t * 1.3)
  const brillo = interpolate(enciende, [0, 1], [.26, 1])
  const reflejo = tramo(t, 4.1, 6.1, io) * .5 + tramo(t, 18.5, 20.2, io) * .5
  const pantalla = tramo(t, 3.5, 4.3)

  /* ── el cierre ── */
  const cierre = tramo(t, 19.2, 20.3)
  const robotEntra = tramo(t, 17.6, 19.0)
  const saluda = tramo(t, 19.1, 19.5) * (1 - tramo(t, 21.3, 21.7))

  const h = TITULARES.find((x) => t >= x.ini && t < x.fin)

  return (
    <AbsoluteFill style={{ background: '#040406', overflow: 'hidden' }}>
      {/* luz de estudio: un cono desde arriba, que se abre cuando la pantalla prende */}
      <AbsoluteFill style={{ background: `radial-gradient(60% 45% at 50% 62%, rgba(90,110,140,${.09 + .22 * enciende}) 0%, rgba(4,4,6,0) 70%)` }} />
      {/* el derrame del celular, del color del gimnasio: es SU asistente */}
      <AbsoluteFill style={{ background: `radial-gradient(42% 32% at ${50 + posX / 25}% 68%, rgba(232,85,47,${.22 * enciende * (1 - seVa)}) 0%, rgba(4,4,6,0) 70%)` }} />
      <AbsoluteFill style={{ background: 'radial-gradient(120% 90% at 50% 50%, transparent 55%, rgba(0,0,0,.85) 100%)' }} />

      {/* el celular, con el widget real adentro */}
      <AbsoluteFill style={{ perspective: 2200, perspectiveOrigin: '50% 45%' }}>
        <div style={{ position: 'absolute', left: 540 - 260, top: height / 2 - 535, width: 520, height: 1070, transformStyle: 'preserve-3d',
          transform: `translate3d(${posX}px, ${posY}px, 0) scale(${escala}) rotateX(${rotX}deg) rotateY(${rotY}deg)`,
          filter: `brightness(${brillo})` }}>
          <Celular reflejo={reflejo}>
            <div style={{ position: 'absolute', inset: 0, opacity: pantalla }}>
              <Chat t={t} accent={ACCENT} titulo="Gimnasio Forma" hora={horaEn(t)} saludo={SALUDO} burbujas={BURBUJAS} />
            </div>
          </Celular>
        </div>
      </AbsoluteFill>

      {/* el ayudante: entra del lado que deja libre el celular al irse */}
      <div style={{ position: 'absolute', left: interpolate(cierre, [0, 1], [700, 540 - 170]), top: interpolate(cierre, [0, 1], [L.robotY, L.robotCierreY]),
        width: 340, opacity: robotEntra, transform: `scale(${interpolate(cierre, [0, 1], [.85, 1])}) translateY(${(1 - robotEntra) * 80}px)`,
        filter: `drop-shadow(0 0 ${40 + 20 * Math.sin(t * 2)}px rgba(111,233,255,.35))` }}>
        <Robot ancho={340} pose={{
          armR: interpolate(saluda, [0, 1], [0, -124 + 14 * Math.sin(t * 12)]),
          ojos: t > 21.0 ? 'guino' : robotEntra < .6 ? 'sorpresa' : 'feliz',
          habla: t > 19.3 && t < 20.4,
          mx: 6 * Math.sin(t * 1.3), my: 3 * Math.sin(t * .9),
        }} />
      </div>

      {/* titulares */}
      {h && (
        <div style={{ position: 'absolute', left: 90, right: 90, top: L.titular }}>
          {h.arriba && <Titular t={t} ini={h.ini} fin={h.fin} texto={h.arriba} tam={story ? 236 : 200} peso={600} color="#F5F5F7" />}
          <Titular t={t} ini={h.ini} fin={h.fin} texto={h.abajo} tam={h.arriba ? 64 : 86} peso={600}
            color={h.arriba ? 'rgba(245,245,247,.62)' : '#F5F5F7'} delay={h.arriba ? .15 : 0} />
        </div>
      )}

      {/* cierre de marca */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: L.cierre, textAlign: 'center', fontFamily, opacity: cierre,
        transform: `translateY(${(1 - cierre) * 30}px)`, filter: `blur(${(1 - cierre) * 12}px)` }}>
        <div style={{ fontSize: 118, fontWeight: 700, letterSpacing: '-0.05em', color: '#F5F5F7' }}>Vexter</div>
        <div style={{ marginTop: 18, fontSize: 46, fontWeight: 500, letterSpacing: '-0.02em', color: 'rgba(245,245,247,.62)' }}>
          Contesta las 24 horas.
        </div>
        <div style={{ display: 'inline-block', marginTop: 56, padding: '22px 46px', borderRadius: 999, fontSize: 42, fontWeight: 600,
          color: '#040406', background: 'linear-gradient(180deg,#8FF0FF,#56D9F0)', boxShadow: '0 0 60px rgba(111,233,255,.35)' }}>
          vexter.com.ar
        </div>
      </div>
    </AbsoluteFill>
  )
}
