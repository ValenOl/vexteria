import { interpolate } from 'remotion'
import { loadFont } from '@remotion/google-fonts/Inter'

const { fontFamily } = loadFont('normal', { weights: ['400', '500', '600', '700'], subsets: ['latin'] })

/* La interfaz REAL del widget (apps/widget/src/styles.ts) con los datos
   reales del tenant demo-odonto-delvalle (packages/db/src/seed.ts): color
   #0ea5a4, badge de demo, saludo, y la sugerencia "¿Trabajan con OSDE?". La
   respuesta sale del prompt: "Trabajamos con OSDE, Swiss Medical, Galeno y
   Medife". Escalado x1.3 para leerse en el video. El saludo va recortado a su primera y ultima frase. */
const ACCENT = '#0ea5a4'
const S = 1.3

const Burbuja = ({ rol, children, aparece }: { rol: 'user' | 'assistant'; children: React.ReactNode; aparece: number }) => (
  <div style={{
    alignSelf: rol === 'user' ? 'flex-end' : 'flex-start', maxWidth: '82%',
    padding: `${10 * S}px ${13 * S}px`, borderRadius: 14 * S, fontSize: 14 * S, lineHeight: 1.5,
    background: rol === 'user' ? ACCENT : 'rgba(26,26,26,.07)', color: rol === 'user' ? '#fff' : '#1a1a1a',
    [rol === 'user' ? 'borderBottomRightRadius' : 'borderBottomLeftRadius']: 4 * S,
    opacity: aparece, transform: `translateY(${(1 - aparece) * 18}px) scale(${.96 + .04 * aparece})`,
    transformOrigin: rol === 'user' ? '100% 100%' : '0 100%',
  }}>{children}</div>
)

export const Widget = ({ t }: { t: number }) => {
  const usuario = interpolate(t, [5.0, 5.35], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  const piensa = t >= 5.9 && t < 7.4
  const respuesta = '¡Sí, trabajamos con OSDE!'
  /* por grafemas y no por .length: cortar el emoji a la mitad dibuja basura */
  const grafemas = [...respuesta]
  const letras = Math.floor(interpolate(t, [7.4, 8.3], [0, grafemas.length], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }))
  const aparece = interpolate(t, [7.4, 7.6], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  const hora = '23:41'

  return (
    <div style={{ position: 'absolute', inset: 0, background: '#fff', fontFamily, display: 'flex', flexDirection: 'column' }}>
      {/* barra de estado */}
      <div style={{ height: 88, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '18px 44px 0', fontWeight: 600, fontSize: 24, color: '#fff', background: ACCENT }}>
        <span>{hora}</span><span style={{ letterSpacing: 2 }}>●●●</span>
      </div>
      {/* header del widget */}
      <div style={{ padding: `${14 * S}px ${16 * S}px`, background: ACCENT, color: '#fff', display: 'flex', alignItems: 'center', gap: 10 * S }}>
        <div style={{ fontSize: 15 * S, fontWeight: 600, lineHeight: 1.3 }}>Consultorio Del Valle</div>
        <div style={{ fontSize: 10 * S, fontWeight: 700, letterSpacing: '.04em', padding: `${3 * S}px ${7 * S}px`,
          borderRadius: 5 * S, background: 'rgba(255,255,255,.22)', textTransform: 'uppercase' }}>Demo</div>
      </div>
      {/* conversacion */}
      <div style={{ flex: 1, padding: 16 * S, display: 'flex', flexDirection: 'column', gap: 10 * S }}>
        <Burbuja rol="assistant" aparece={1}>¡Hola! Soy el asistente del Consultorio Del Valle. ¿En qué te ayudo?</Burbuja>
        <Burbuja rol="user" aparece={usuario}>¿Trabajan con OSDE?</Burbuja>
        {piensa && (
          <Burbuja rol="assistant" aparece={1}>
            <span style={{ display: 'inline-flex', gap: 4 * S, alignItems: 'center', height: 18 * S }}>
              {[0, 1, 2].map((i) => (
                <i key={i} style={{ width: 6 * S, height: 6 * S, borderRadius: '50%', background: '#6b7280',
                  opacity: .25 + .75 * Math.max(0, Math.sin((t * 2 * Math.PI) / 1.3 - i * .87)) }} />
              ))}
            </span>
          </Burbuja>
        )}
        {t >= 7.4 && <Burbuja rol="assistant" aparece={aparece}>{grafemas.slice(0, Math.max(1, letras)).join('')}</Burbuja>}
      </div>
      {/* input */}
      <div style={{ display: 'flex', gap: 8 * S, padding: 12 * S, borderTop: '1px solid #e5e7eb' }}>
        <div style={{ flex: 1, border: '1px solid #e5e7eb', borderRadius: 10 * S, padding: `${9 * S}px ${12 * S}px`,
          fontSize: 14 * S, color: '#9ca3af' }}>Escribí tu consulta...</div>
        <div style={{ width: 40 * S, borderRadius: 10 * S, background: ACCENT }} />
      </div>
    </div>
  )
}
