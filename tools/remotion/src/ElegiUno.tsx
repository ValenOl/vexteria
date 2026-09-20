import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion'
import { loadFont } from '@remotion/google-fonts/InterTight'
import { Robot } from './robot/Robot'

const { fontFamily } = loadFont('normal', { weights: ['500', '600', '700', '900'], subsets: ['latin'] })

/* ELEGÍ UNO · tiktok 1080x1920 · 33 s · muda.
   Contenido GENERAL: no habla de Vexter ni del producto (fase 1 de TikTok).
   El robot solo conduce. Cinco dilemas, cada uno con su barra de 5 s para
   decidir, y cierre pidiendo el combo en los comentarios.
   Zona segura de TikTok: la interfaz tapa 334 px abajo y 140 a la derecha,
   asi que todo lo importante vive entre y 150 y 1586, y x 60 a 940. */
export const DUR_ELEGI = 33

const cl = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const suave = Easing.bezier(.22, 1, .36, 1)
const io = Easing.bezier(.65, 0, .35, 1)
const tramo = (t: number, a: number, b: number, e = suave) => interpolate(t, [a, b], [0, 1], { ...cl, easing: e })

const DILEMAS = [
  { a: 'Pizza para siempre', b: 'Asado para siempre' },
  { a: 'Leer la mente', b: 'Ser invisible' },
  { a: 'Verano eterno', b: 'Invierno eterno' },
  { a: 'Vivir sin música', b: 'Vivir sin redes' },
  { a: 'Volver al pasado', b: 'Ver el futuro' },
]
const INICIO = 3.2
const PASO = 5.2
/* Regla de lectura: 1 s + 15 letras/s, minimo 2,5 s */
DILEMAS.forEach((d, i) => {
  const pide = Math.max(2.5, 1 + (d.a + ' ' + d.b).length / 15)
  if (PASO + 1e-6 < pide) console.warn('REGLA DE LECTURA: dilema', i + 1, 'pide', pide.toFixed(2))
})

const Tarjeta = ({ texto, arriba, e, color }: { texto: string; arriba: boolean; e: number; color: string }) => (
  <div style={{
    position: 'absolute', left: 60, right: 140, height: 380, top: arriba ? 430 : 860,
    borderRadius: 42, background: color, display: 'grid', placeItems: 'center', padding: 46,
    boxShadow: '0 30px 60px rgba(0,0,0,.45)',
    opacity: e, transform: `translateX(${(1 - e) * (arriba ? -80 : 80)}px) scale(${.94 + .06 * e})`,
  }}>
    <div style={{ fontSize: 86, fontWeight: 900, letterSpacing: '-0.04em', lineHeight: 1, textAlign: 'center', color: '#0B0B0C' }}>
      {texto}
    </div>
  </div>
)

export const ElegiUno = () => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const t = frame / fps

  const i = Math.min(DILEMAS.length - 1, Math.max(0, Math.floor((t - INICIO) / PASO)))
  const d = DILEMAS[i]
  const o = t - (INICIO + i * PASO)
  const activo = t >= INICIO && t < INICIO + DILEMAS.length * PASO
  const barra = interpolate(o, [.5, PASO - .4], [0, 1], cl)
  const intro = tramo(t, 0, 2.6)
  const cierre = tramo(t, INICIO + DILEMAS.length * PASO + .2, INICIO + DILEMAS.length * PASO + 1.2)

  const e = tramo(o, 0, .55)
  const sale = tramo(o, PASO - .35, PASO, io)

  return (
    <AbsoluteFill style={{ background: 'linear-gradient(180deg,#120B2E 0%,#1E1147 55%,#0C0820 100%)', fontFamily, overflow: 'hidden' }}>
      <AbsoluteFill style={{ background: 'radial-gradient(60% 40% at 50% 28%, rgba(120,90,255,.34) 0%, rgba(12,8,32,0) 70%)' }} />

      {/* titulo de la serie */}
      <div style={{ position: 'absolute', left: 60, right: 140, top: 190, textAlign: 'center', opacity: intro }}>
        <div style={{ fontSize: 78, fontWeight: 900, letterSpacing: '-0.04em', color: '#FFFFFF' }}>
          ELEGÍ <span style={{ color: '#C6FF4A' }}>UNO</span>
        </div>
        {!activo && t < INICIO && (
          <div style={{ marginTop: 26, fontSize: 44, fontWeight: 500, color: 'rgba(255,255,255,.72)' }}>
            No se puede pensar mucho.
          </div>
        )}
        {activo && (
          <div style={{ marginTop: 22, fontSize: 34, fontWeight: 700, letterSpacing: '.14em', color: 'rgba(255,255,255,.6)' }}>
            {i + 1} DE {DILEMAS.length}
          </div>
        )}
      </div>

      {/* el dilema */}
      {activo && (
        <>
          <Tarjeta texto={d.a} arriba e={e * (1 - sale)} color="#C6FF4A" />
          <div style={{ position: 'absolute', left: 0, right: 80, top: 1240, textAlign: 'center',
            fontSize: 52, fontWeight: 900, color: 'rgba(255,255,255,.55)', opacity: e * (1 - sale) }}>O</div>
          <Tarjeta texto={d.b} arriba={false} e={e * (1 - sale)} color="#FFFFFF" />
          {/* la barra: tenés 5 segundos */}
          <div style={{ position: 'absolute', left: 60, right: 140, top: 1300, height: 16, borderRadius: 99,
            background: 'rgba(255,255,255,.16)', opacity: e * (1 - sale) }}>
            <div style={{ width: `${(1 - barra) * 100}%`, height: '100%', borderRadius: 99, background: '#C6FF4A' }} />
          </div>
        </>
      )}

      {/* el robot conduce, abajo a la izquierda de la zona segura */}
      <div style={{ position: 'absolute', left: 250, top: 1330, width: 300, opacity: intro,
        transform: `scale(${interpolate(cierre, [0, 1], [1, 1.25])}) translateY(${-90 * cierre}px)`,
        filter: 'drop-shadow(0 0 40px rgba(111,233,255,.30))' }}>
        <Robot ancho={300} pose={{
          ojos: activo && o > PASO - 1 ? 'sorpresa' : cierre > .5 ? 'guino' : 'feliz',
          habla: (t > 1 && t < 2.4) || (activo && o < .9),
          armR: interpolate(tramo(t, INICIO + DILEMAS.length * PASO + .6, INICIO + DILEMAS.length * PASO + 1), [0, 1], [0, -120]),
          mx: 6 * Math.sin(t * 1.4), my: 3 * Math.sin(t),
        }} />
      </div>

      {/* cierre */}
      <div style={{ position: 'absolute', left: 60, right: 140, top: 560, textAlign: 'center', opacity: cierre,
        transform: `translateY(${(1 - cierre) * 30}px)` }}>
        <div style={{ fontSize: 92, fontWeight: 900, letterSpacing: '-0.04em', lineHeight: 1.05, color: '#FFFFFF' }}>
          ¿Cuál fue tu combo?
        </div>
        <div style={{ marginTop: 28, fontSize: 48, fontWeight: 500, color: '#C6FF4A' }}>
          Dejalo en los comentarios.
        </div>
      </div>
    </AbsoluteFill>
  )
}
