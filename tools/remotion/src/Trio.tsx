import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion'
import { loadFont } from '@remotion/google-fonts/InterTight'
import { Celular } from './Celular'
import { Chat, type Burbuja } from './Chat'
import { Robot } from './robot/Robot'

const { fontFamily } = loadFont('normal', { weights: ['400', '500', '600', '700'], subsets: ['latin'] })

/* TRES NEGOCIOS, TRES ASISTENTES · feed 1080x1350 · 34,5 s · muda.
   Tres celulares en el estudio; la camara viaja de uno al otro. Cada pantalla
   es el widget REAL de su tenant, con su color y su conversacion, y cada demo
   prueba una capacidad distinta (AGENTS.md §6, decision H).
   Todo sale de packages/db/src/seed.ts: colores, nombres, saludos, las
   sugerencias reales como pregunta, y respuestas fieles al systemPrompt
   (planes del gimnasio, inventario de la inmobiliaria). Sin precio de Vexter. */
export const DUR_TRIO = 36

const cl = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const suave = Easing.bezier(.22, 1, .36, 1)
const io = Easing.bezier(.65, 0, .35, 1)
const tramo = (t: number, a: number, b: number, e = suave) => interpolate(t, [a, b], [0, 1], { ...cl, easing: e })

type Demo = {
  n: string; kicker: string; capacidad: string; accent: string; titulo: string; saludo: string
  ini: number; fin: number; burbujas: (base: number) => Burbuja[]
}

const DEMOS: Demo[] = [
  {
    n: '01', kicker: 'Consultorio', capacidad: 'Contesta con sus datos reales.',
    accent: '#0ea5a4', titulo: 'Consultorio Del Valle',
    saludo: '¡Hola! Soy el asistente del Consultorio Del Valle.',
    ini: 3.5, fin: 11.5,
    burbujas: (b) => [
      { rol: 'user', texto: '¿Trabajan con OSDE?', t: b + 1.2 },
      { rol: 'assistant', texto: '¡Sí! También con Swiss Medical y Galeno.', t: b + 3.1 },
    ],
  },
  {
    n: '02', kicker: 'Gimnasio', capacidad: 'Recomienda, no lista.',
    accent: '#e8552f', titulo: 'Gimnasio Forma',
    saludo: '¡Hola! Soy el asistente de Gimnasio Forma.',
    ini: 11.5, fin: 19.5,
    burbujas: (b) => [
      { rol: 'user', texto: 'Puedo ir 3 veces por semana', t: b + 1.2 },
      { rol: 'assistant', texto: 'Te conviene el Plan 3 Días, no el Libre.', t: b + 3.1 },
    ],
  },
  {
    n: '03', kicker: 'Inmobiliaria', capacidad: 'Filtra y no inventa.',
    accent: '#2a4b7c', titulo: 'Inmobiliaria Norte',
    saludo: '¡Hola! Soy el asistente de Inmobiliaria Norte.',
    ini: 19.5, fin: 27.5,
    burbujas: (b) => [
      { rol: 'user', texto: 'Alquiler de 2 ambientes en Olivos', t: b + 1.2 },
      { rol: 'assistant', texto: 'Tengo uno: 48 m2 con balcón.', t: b + 3.1 },
    ],
  },
]

/* Regla de lectura: 1 s + 15 letras/s, minimo 2,5 s. Se cuenta TODO lo que hay
   para leer en esa parada: el rotulo y las dos burbujas. */
for (const d of DEMOS) {
  const texto = [d.kicker, d.capacidad, ...d.burbujas(d.ini).map((b) => b.texto)].join(' ')
  const pide = Math.max(2.5, 1 + texto.length / 15)
  if (d.fin - d.ini + 1e-6 < pide) console.warn('REGLA DE LECTURA:', d.kicker, 'pide', pide.toFixed(2))
}
const CIERRE_TXT = 'Tres negocios distintos. El mismo sistema.'
if (31.5 - 27.5 + 1e-6 < Math.max(2.5, 1 + CIERRE_TXT.length / 15)) console.warn('REGLA DE LECTURA: cierre')

const SEPARACION = 1500

export const Trio = () => {
  const frame = useCurrentFrame()
  const { fps, height } = useVideoConfig()
  const t = frame / fps

  /* la camara: viaja de un celular al siguiente y al final se aleja */
  const paso1 = tramo(t, 10.9, 12.1, io)
  const paso2 = tramo(t, 18.9, 20.1, io)
  const aleja = tramo(t, 26.9, 28.5, io)
  const salen = tramo(t, 31.1, 32.3, io)
  /* al alejarse la camara vuelve al celular del medio, para que los tres
     entren en cuadro centrados y no queden corridos a un costado */
  const camX = -(paso1 + paso2 - aleja) * SEPARACION
  const zoom = interpolate(aleja, [0, 1], [1, .34]) * (1 - .1 * salen)
  const subeCam = interpolate(aleja, [0, 1], [0, 40])
  /* el borde de arriba del celular: fijo, asi el rotulo nunca queda tapado y
     el aparato se corta abajo del cuadro */
  const ESCALA_CEL = 1.34
  const bordeCel = 430
  const yCel = bordeCel + 535 * ESCALA_CEL - height / 2

  const activo = DEMOS.findIndex((d) => t >= d.ini && t < d.fin)
  const d = DEMOS[Math.max(0, activo)]

  const cierre = tramo(t, 31.9, 32.9)
  const robotEntra = tramo(t, 31.7, 32.9)
  const intro = tramo(t, 0, 3.2)

  return (
    <AbsoluteFill style={{ background: '#040406', fontFamily, overflow: 'hidden' }}>
      <AbsoluteFill style={{ background: 'radial-gradient(65% 45% at 50% 60%, rgba(90,110,140,.26) 0%, rgba(4,4,6,0) 70%)' }} />
      <AbsoluteFill style={{ background: `radial-gradient(45% 35% at 50% 78%, rgba(111,233,255,${.08 + .16 * cierre}) 0%, rgba(4,4,6,0) 70%)` }} />

      {/* los tres celulares, en fila, con la camara viajando */}
      <AbsoluteFill style={{ perspective: 2400, perspectiveOrigin: '50% 45%' }}>
        <div style={{ position: 'absolute', inset: 0, transformStyle: 'preserve-3d',
          transform: `translate3d(${camX * zoom}px, ${subeCam}px, 0) scale(${zoom})` }}>
          {DEMOS.map((demo, i) => {
            const centro = i === activo || (activo < 0 && i === 2)
            const rot = interpolate(aleja, [0, 1], [centro ? -4 : -14, i === 0 ? 16 : i === 2 ? -16 : 0])
            const base = 1 - .35 * (centro ? 0 : 1) * (1 - aleja)
            return (
              <div key={demo.n} style={{ position: 'absolute', left: 540 - 260 + i * SEPARACION, top: height / 2 - 535,
                width: 520, height: 1070, transformStyle: 'preserve-3d',
                transform: `translate3d(${-(i - 1) * 300 * aleja}px, ${yCel + (1 - intro) * 90 + 150 * salen}px, 0) scale(${ESCALA_CEL}) rotateY(${rot}deg) rotateX(3deg)`,
                filter: `brightness(${base})`, opacity: intro * (1 - salen) }}>
                <Celular reflejo={tramo(t, demo.ini - .6, demo.ini + 1.4, io)}>
                  <Chat t={t} accent={demo.accent} titulo={demo.titulo} hora="23:41" saludo={demo.saludo}
                    burbujas={demo.burbujas(demo.ini)} />
                </Celular>
              </div>
            )
          })}
        </div>
      </AbsoluteFill>

      {/* rotulo de la parada */}
      {t < 27.5 && (
        <div style={{ position: 'absolute', left: 90, right: 90, top: 118, opacity: intro }}>
          {t < 3.5 ? (
            <>
              <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: '.18em', color: '#6FE9FF', textTransform: 'uppercase' }}>
                Vexter · Asistente con IA
              </div>
              <div style={{ marginTop: 20, fontSize: 84, fontWeight: 600, letterSpacing: '-0.045em', lineHeight: 1.02, color: '#F5F5F7' }}>
                Tres negocios.<br />Tres asistentes.
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: '.18em', color: '#6FE9FF', textTransform: 'uppercase',
                opacity: tramo(t, d.ini, d.ini + .5) }}>
                {d.n} · {d.kicker}
              </div>
              <div style={{ marginTop: 16, fontSize: 64, fontWeight: 600, letterSpacing: '-0.04em', lineHeight: 1.05, color: '#F5F5F7',
                opacity: tramo(t, d.ini + .1, d.ini + .6), filter: `blur(${(1 - tramo(t, d.ini + .1, d.ini + .6)) * 12}px)` }}>
                {d.capacidad}
              </div>
            </>
          )}
        </div>
      )}

      {/* remate con los tres juntos */}
      {t >= 27.5 && t < 32.1 && (
        <div style={{ position: 'absolute', left: 90, right: 90, top: 150, textAlign: 'center',
          opacity: tramo(t, 27.7, 28.4) * (1 - tramo(t, 31.6, 32)) }}>
          <div style={{ fontSize: 72, fontWeight: 600, letterSpacing: '-0.04em', lineHeight: 1.08, color: '#F5F5F7' }}>
            Tres negocios distintos.<br /><span style={{ color: '#6FE9FF' }}>El mismo sistema.</span>
          </div>
        </div>
      )}

      {/* cierre */}
      <div style={{ position: 'absolute', left: 540 - 190, top: 380, width: 380, opacity: robotEntra,
        transform: `translateY(${(1 - robotEntra) * 70}px)`,
        filter: `drop-shadow(0 0 ${44 + 18 * Math.sin(t * 2)}px rgba(111,233,255,.35))` }}>
        <Robot ancho={380} pose={{
          armR: interpolate(tramo(t, 32.7, 33.1) * (1 - tramo(t, 35.4, 35.7)), [0, 1], [0, -124 + 14 * Math.sin(t * 12)]),
          ojos: t > 34.7 ? 'guino' : 'feliz',
          habla: t > 32.8 && t < 34.1,
          mx: 6 * Math.sin(t * 1.3), my: 3 * Math.sin(t * .9),
        }} />
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 900, textAlign: 'center', opacity: cierre,
        transform: `translateY(${(1 - cierre) * 26}px)`, filter: `blur(${(1 - cierre) * 10}px)` }}>
        <div style={{ fontSize: 108, fontWeight: 700, letterSpacing: '-0.05em', color: '#F5F5F7' }}>Vexter</div>
        <div style={{ marginTop: 16, fontSize: 42, fontWeight: 500, letterSpacing: '-0.02em', color: 'rgba(245,245,247,.62)' }}>
          Probá las tres demos, sin registrarte.
        </div>
        <div style={{ display: 'inline-block', marginTop: 48, padding: '22px 46px', borderRadius: 999, fontSize: 42, fontWeight: 600,
          color: '#040406', background: 'linear-gradient(180deg,#8FF0FF,#56D9F0)', boxShadow: '0 0 60px rgba(111,233,255,.35)' }}>
          vexter.com.ar
        </div>
      </div>
    </AbsoluteFill>
  )
}
