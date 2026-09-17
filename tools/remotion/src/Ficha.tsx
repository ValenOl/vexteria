import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion'
import { loadFont } from '@remotion/google-fonts/InterTight'
import { Robot } from './robot/Robot'

const { fontFamily } = loadFont('normal', { weights: ['400', '500', '600', '700'], subsets: ['latin'] })

/* FICHA TECNICA · feed 1080x1350 · 24,5 s · muda.
   Que hace el asistente, en cuatro lineas que se van apilando como la pagina
   de especificaciones de un producto. Cada dato es verificable:
   - "contesta en segundos": la latencia medida del modelo en uso es ~3,2 s
     (AGENTS.md §4). Por eso NO se promete un numero mas chico.
   - "se instala con una linea": el widget embebible, decision A4.
   - "sabe solo de tu negocio" y "si no sabe, no inventa": la guarda del
     system prompt, AGENTS.md §5, probada contra los tres tenants.
   Sin precio. */
export const DUR_FICHA = 24.5

const cl = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const suave = Easing.bezier(.22, 1, .36, 1)
const tramo = (t: number, a: number, b: number, e = suave) => interpolate(t, [a, b], [0, 1], { ...cl, easing: e })

const FILAS = [
  { n: '01', t: 3.4, titulo: 'Contesta en segundos.', sub: 'A toda hora, todos los días.' },
  { n: '02', t: 7.8, titulo: 'Se instala con una línea.', sub: 'En la web que ya tenés.' },
  { n: '03', t: 12.2, titulo: 'Sabe solo de tu negocio.', sub: 'Tus precios y horarios.' },
  { n: '04', t: 16.6, titulo: 'Si no sabe, no inventa.', sub: 'Te deriva la consulta.' },
]
const FIN_FILAS = 20.75
/* Regla de lectura: 1 s + 15 letras/s, minimo 2,5 s */
for (let i = 0; i < FILAS.length; i++) {
  const f = FILAS[i]
  const hasta = i + 1 < FILAS.length ? FILAS[i + 1].t : FIN_FILAS
  const pide = Math.max(2.5, 1 + (f.titulo + ' ' + f.sub).length / 15)
  if (hasta - f.t + 1e-6 < pide) console.warn('REGLA DE LECTURA:', f.titulo, 'pide', pide.toFixed(2))
}

export const Ficha = () => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const t = frame / fps

  const cierre = tramo(t, 21.45, 22.45)
  const listaFuera = tramo(t, 20.75, 21.55)
  const robotEntra = tramo(t, 21.4, 22.6)

  return (
    <AbsoluteFill style={{ background: '#040406', fontFamily, overflow: 'hidden' }}>
      <AbsoluteFill style={{ background: 'radial-gradient(70% 50% at 50% 18%, rgba(90,120,150,.22) 0%, rgba(4,4,6,0) 70%)' }} />
      <AbsoluteFill style={{ background: `radial-gradient(45% 35% at 50% 76%, rgba(111,233,255,${.10 + .16 * cierre}) 0%, rgba(4,4,6,0) 70%)` }} />

      {/* encabezado */}
      <div style={{ position: 'absolute', left: 90, right: 90, top: 118, opacity: 1 - listaFuera,
        transform: `translateY(${-30 * listaFuera}px)` }}>
        <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: '.18em', color: '#6FE9FF', textTransform: 'uppercase' }}>
          Vexter · Asistente con IA
        </div>
        <div style={{ marginTop: 22, fontSize: 82, fontWeight: 600, letterSpacing: '-0.045em', lineHeight: 1.02, color: '#F5F5F7' }}>
          Qué hace en tu web.
        </div>
      </div>

      {/* las cuatro filas, apiladas */}
      <div style={{ position: 'absolute', left: 90, right: 90, top: 430, opacity: 1 - listaFuera,
        transform: `translateY(${-40 * listaFuera}px)` }}>
        {FILAS.map((f, i) => {
          const e = tramo(t, f.t, f.t + .75)
          const siguiente = i + 1 < FILAS.length ? tramo(t, FILAS[i + 1].t, FILAS[i + 1].t + .6) : 0
          const foco = 1 - .55 * siguiente
          return (
            <div key={f.n} style={{ display: 'flex', gap: 34, alignItems: 'baseline', padding: '30px 0',
              borderTop: i === 0 ? 'none' : `1px solid rgba(245,245,247,${.10 * e})`,
              opacity: e, transform: `translateY(${(1 - e) * 28}px)`, filter: `blur(${(1 - e) * 10}px)` }}>
              <div style={{ fontSize: 30, fontWeight: 700, color: '#6FE9FF', opacity: .55 + .45 * foco, minWidth: 64 }}>{f.n}</div>
              <div>
                <div style={{ fontSize: 62, fontWeight: 600, letterSpacing: '-0.035em', lineHeight: 1.05,
                  color: `rgba(245,245,247,${.45 + .55 * foco})` }}>{f.titulo}</div>
                <div style={{ marginTop: 10, fontSize: 36, fontWeight: 400, letterSpacing: '-0.015em',
                  color: `rgba(245,245,247,${.30 + .28 * foco})` }}>{f.sub}</div>
              </div>
            </div>
          )
        })}
      </div>

      {/* cierre */}
      <div style={{ position: 'absolute', left: 540 - 190, top: 360, width: 380, opacity: robotEntra,
        transform: `translateY(${(1 - robotEntra) * 70}px)`,
        filter: `drop-shadow(0 0 ${44 + 18 * Math.sin(t * 2)}px rgba(111,233,255,.35))` }}>
        <Robot ancho={380} pose={{
          armR: interpolate(tramo(t, 22.4, 22.8) * (1 - tramo(t, 23.9, 24.2)), [0, 1], [0, -124 + 14 * Math.sin(t * 12)]),
          ojos: t > 23.4 ? 'guino' : 'feliz',
          habla: t > 22.5 && t < 23.4,
          mx: 6 * Math.sin(t * 1.3), my: 3 * Math.sin(t * .9),
        }} />
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 880, textAlign: 'center', opacity: cierre,
        transform: `translateY(${(1 - cierre) * 26}px)`, filter: `blur(${(1 - cierre) * 10}px)` }}>
        <div style={{ fontSize: 108, fontWeight: 700, letterSpacing: '-0.05em', color: '#F5F5F7' }}>Vexter</div>
        <div style={{ marginTop: 16, fontSize: 42, fontWeight: 500, letterSpacing: '-0.02em', color: 'rgba(245,245,247,.62)' }}>
          Probá una demo real, sin registrarte.
        </div>
        <div style={{ display: 'inline-block', marginTop: 48, padding: '22px 46px', borderRadius: 999, fontSize: 42, fontWeight: 600,
          color: '#040406', background: 'linear-gradient(180deg,#8FF0FF,#56D9F0)', boxShadow: '0 0 60px rgba(111,233,255,.35)' }}>
          vexter.com.ar
        </div>
      </div>
    </AbsoluteFill>
  )
}
