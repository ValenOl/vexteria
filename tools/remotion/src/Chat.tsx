import { interpolate } from 'remotion'
import { loadFont } from '@remotion/google-fonts/Inter'

const { fontFamily } = loadFont('normal', { weights: ['400', '500', '600', '700'], subsets: ['latin'] })

/* El widget REAL (apps/widget/src/styles.ts) con los datos de cada tenant
   (packages/db/src/seed.ts). Escalado x1.3 para que se lea en video. */
const S = 1.3

export type Burbuja = { rol: 'user' | 'assistant'; texto: string; t: number }

const Globo = ({ rol, texto, aparece, accent }: { rol: 'user' | 'assistant'; texto: string; aparece: number; accent: string }) => (
  <div style={{
    alignSelf: rol === 'user' ? 'flex-end' : 'flex-start', maxWidth: '84%',
    padding: `${10 * S}px ${13 * S}px`, borderRadius: 14 * S, fontSize: 14 * S, lineHeight: 1.5,
    background: rol === 'user' ? accent : 'rgba(26,26,26,.07)', color: rol === 'user' ? '#fff' : '#1a1a1a',
    [rol === 'user' ? 'borderBottomRightRadius' : 'borderBottomLeftRadius']: 4 * S,
    opacity: aparece, transform: `translateY(${(1 - aparece) * 18}px) scale(${.96 + .04 * aparece})`,
    transformOrigin: rol === 'user' ? '100% 100%' : '0 100%',
  }}>{texto}</div>
)

export const Chat = ({ t, accent, titulo, hora, saludo, burbujas }: {
  t: number; accent: string; titulo: string; hora: string; saludo: string; burbujas: Burbuja[]
}) => {
  /* mientras el bot "escribe": entre la pregunta y su respuesta */
  const preg = burbujas.find((b) => b.rol === 'user')
  const resp = burbujas.find((b) => b.rol === 'assistant')
  const piensa = preg && resp ? t > preg.t + .55 && t < resp.t : false

  return (
    <div style={{ position: 'absolute', inset: 0, background: '#fff', fontFamily, display: 'flex', flexDirection: 'column' }}>
      <div style={{ height: 88, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '18px 44px 0', fontWeight: 600, fontSize: 24, color: '#fff', background: accent }}>
        <span>{hora}</span><span style={{ letterSpacing: 2 }}>●●●</span>
      </div>
      <div style={{ padding: `${14 * S}px ${16 * S}px`, background: accent, color: '#fff', display: 'flex', alignItems: 'center', gap: 10 * S }}>
        <div style={{ fontSize: 15 * S, fontWeight: 600, lineHeight: 1.3 }}>{titulo}</div>
        <div style={{ fontSize: 10 * S, fontWeight: 700, letterSpacing: '.04em', padding: `${3 * S}px ${7 * S}px`,
          borderRadius: 5 * S, background: 'rgba(255,255,255,.22)', textTransform: 'uppercase' }}>Demo</div>
      </div>
      <div style={{ flex: 1, padding: 16 * S, display: 'flex', flexDirection: 'column', gap: 10 * S }}>
        <Globo rol="assistant" texto={saludo} aparece={1} accent={accent} />
        {burbujas.map((b) => (
          t >= b.t ? <Globo key={b.texto} rol={b.rol} texto={b.texto} accent={accent}
            aparece={interpolate(t, [b.t, b.t + .35], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })} /> : null
        ))}
        {piensa && (
          <div style={{ alignSelf: 'flex-start', padding: `${10 * S}px ${13 * S}px`, borderRadius: 14 * S,
            background: 'rgba(26,26,26,.07)', borderBottomLeftRadius: 4 * S }}>
            <span style={{ display: 'inline-flex', gap: 4 * S, alignItems: 'center', height: 18 * S }}>
              {[0, 1, 2].map((i) => (
                <i key={i} style={{ width: 6 * S, height: 6 * S, borderRadius: '50%', background: '#6b7280',
                  opacity: .25 + .75 * Math.max(0, Math.sin((t * 2 * Math.PI) / 1.3 - i * .87)) }} />
              ))}
            </span>
          </div>
        )}
      </div>
      <div style={{ display: 'flex', gap: 8 * S, padding: 12 * S, borderTop: '1px solid #e5e7eb' }}>
        <div style={{ flex: 1, border: '1px solid #e5e7eb', borderRadius: 10 * S, padding: `${9 * S}px ${12 * S}px`,
          fontSize: 14 * S, color: '#9ca3af' }}>Escribí tu consulta...</div>
        <div style={{ width: 40 * S, borderRadius: 10 * S, background: accent }} />
      </div>
    </div>
  )
}
