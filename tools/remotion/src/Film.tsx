import { AbsoluteFill, Audio, Easing, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { loadFont } from '@remotion/google-fonts/InterTight'
import { Celular } from './Celular'
import { Widget } from './Widget'
import { Robot } from './robot/Robot'

const { fontFamily } = loadFont('normal', { weights: ['500', '600', '700'], subsets: ['latin'] })

/* FILM DE PRODUCTO · feed 1080x1350 · 21 s.
   Estudio oscuro, un celular de titanio que flota y gira con la camara, el
   widget REAL respondiendo a las 23:41, y el ayudante como firma de marca.
   Plano continuo: nada de placas ni cortes. */
export const DUR_FILM = 21

const cl = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const suave = Easing.bezier(.22, 1, .36, 1)
const io = Easing.bezier(.65, 0, .35, 1)
const tramo = (t: number, a: number, b: number, e = suave) => interpolate(t, [a, b], [0, 1], { ...cl, easing: e })

/* Regla de lectura: 1 s + 15 letras/s, minimo 2,5 s. Cada titular declara su
   ventana y el render avisa si no alcanza. */
const TITULARES = [
  { ini: 0, fin: 3.5, arriba: '23:41.', abajo: 'Tu negocio cerró hace horas.' },
  { ini: 3.5, fin: 7.3, arriba: '', abajo: 'Un cliente pregunta.', extra: '¿Trabajan con OSDE?' },
  { ini: 7.3, fin: 12.5, arriba: '', abajo: 'Y alguien le contesta.', extra: '¡Sí, trabajamos con OSDE!' },
  { ini: 12.5, fin: 16, arriba: '', abajo: 'En segundos. A cualquier hora.' },
]
for (const h of TITULARES) {
  const pide = Math.max(2.5, 1 + [h.arriba, h.abajo, h.extra].filter(Boolean).join(' ').length / 15)
  if (h.fin - h.ini + 1e-6 < pide) console.warn('REGLA DE LECTURA:', h.abajo, 'pide', pide.toFixed(2))
}

/* palabras que entran desenfocadas y se enfocan, una detras de otra */
const Titular = ({ t, ini, fin, texto, tam, peso, color, delay = 0 }: {
  t: number; ini: number; fin: number; texto: string; tam: number; peso: number; color: string; delay?: number
}) => {
  const palabras = texto.split(' ')
  const sale = ini === 0 && t < .01 ? 0 : tramo(t, fin - .45, fin, io)
  return (
    <div style={{ fontFamily, fontSize: tam, fontWeight: peso, letterSpacing: '-0.04em', lineHeight: 1.02, color }}>
      {palabras.map((p, i) => {
        const e = ini === 0 ? 1 : tramo(t, ini + delay + i * .06, ini + delay + i * .06 + .7)
        return (
          <span key={i} style={{ display: 'inline-block', marginRight: '.24em', opacity: e * (1 - sale),
            filter: `blur(${(1 - e) * 18 + sale * 14}px)`, transform: `translateY(${(1 - e) * 26 - sale * 16}px)` }}>{p}</span>
        )
      })}
    </div>
  )
}

/* El film sale en dos formatos. La story no es el feed recortado: se
   re-encuadra (mas aire arriba y abajo) y respeta la zona segura de
   Instagram, 200 px arriba y 250 abajo. Y va muda: las stories se miran
   sin sonido. */
export const Film = ({ conSonido = true }: { conSonido?: boolean }) => {
  const frame = useCurrentFrame()
  const { fps, height } = useVideoConfig()
  const t = frame / fps
  const story = height > 1500
  /* medidas que cambian entre formatos */
  const L = story
    ? { titular: 262, bordeIni: 760, bordeFin: 600, cierre: 1180, robotY: 1320, robotCierreY: 640, zoom: 1.3 }
    : { titular: 118, bordeIni: 470, bordeFin: 330, cierre: 790, robotY: 760, robotCierreY: 330, zoom: 1 }

  /* ── camara y celular ── */
  const enciende = tramo(t, 3.3, 4.6, io)
  const alFrente = tramo(t, 3.3, 5.2, io)
  const acerca = tramo(t, 7.2, 12.2, io)
  const seVa = tramo(t, 12.3, 14.8, io)
  const rotY = interpolate(alFrente, [0, 1], [-30, -5]) + interpolate(seVa, [0, 1], [0, 30]) + 1.5 * Math.sin(t * .9)
  const rotX = interpolate(alFrente, [0, 1], [12, 3]) + interpolate(seVa, [0, 1], [0, 4])
  /* encuadre: se fija el BORDE DE ARRIBA del celular y la escala; el resto se
     corta abajo del cuadro, como en un film de producto. La conversacion vive
     en el tercio de arriba de la pantalla, asi que eso es lo que se ve grande. */
  const escala = (interpolate(alFrente, [0, 1], [.95, 1.3]) + .32 * acerca - .2 * seVa) * L.zoom
  const borde = interpolate(alFrente, [0, 1], [L.bordeIni, L.bordeFin]) - 30 * acerca
  const posX = -1150 * seVa
  const posY = borde + 535 * escala - height / 2 + 60 * (1 - tramo(t, 0, 3.3)) + 8 * Math.sin(t * 1.3)
  const brillo = interpolate(enciende, [0, 1], [.28, 1])
  const reflejo = tramo(t, 4.2, 6.2, io) * .5 + tramo(t, 12.4, 14.2, io) * .5
  const pantalla = tramo(t, 3.6, 4.4)
  const salidaCel = seVa

  /* ── el cierre ── */
  const cierre = tramo(t, 15.8, 16.9)
  const robotEntra = tramo(t, 13.2, 14.6)
  const saludo = tramo(t, 14.7, 15.1) * (1 - tramo(t, 17.2, 17.6))

  const h = TITULARES.find((x) => t >= x.ini && t < x.fin)

  return (
    <AbsoluteFill style={{ background: '#040406', overflow: 'hidden' }}>
      {/* luz de estudio: un cono desde arriba y un piso que refleja */}
      <AbsoluteFill style={{ background: `radial-gradient(60% 45% at 50% 62%, rgba(90,110,140,${.10 + .22 * enciende}) 0%, rgba(4,4,6,0) 70%)` }} />
      <AbsoluteFill style={{ background: `radial-gradient(40% 30% at ${50 + posX / 25}% 70%, rgba(14,165,164,${.20 * enciende * (1 - salidaCel)}) 0%, rgba(4,4,6,0) 70%)` }} />
      <AbsoluteFill style={{ background: 'radial-gradient(120% 90% at 50% 50%, transparent 55%, rgba(0,0,0,.85) 100%)' }} />

      {/* el celular */}
      <AbsoluteFill style={{ perspective: 2200, perspectiveOrigin: '50% 45%' }}>
        <div style={{ position: 'absolute', left: 540 - 260, top: height / 2 - 535, width: 520, height: 1070, transformStyle: 'preserve-3d',
          transform: `translate3d(${posX}px, ${posY}px, 0) scale(${escala}) rotateX(${rotX}deg) rotateY(${rotY}deg)`,
          filter: `brightness(${brillo})` }}>
          <Celular reflejo={reflejo}>
            <div style={{ position: 'absolute', inset: 0, opacity: pantalla }}><Widget t={t} /></div>
          </Celular>
        </div>
      </AbsoluteFill>

      {/* el ayudante: aparece del lado libre cuando el celular se corre */}
      <div style={{ position: 'absolute', left: interpolate(cierre, [0, 1], [700, 540 - 170]), top: interpolate(cierre, [0, 1], [L.robotY, L.robotCierreY]),
        width: 340, opacity: robotEntra, transform: `scale(${interpolate(cierre, [0, 1], [.85, 1])}) translateY(${(1 - robotEntra) * 80}px)`,
        filter: `drop-shadow(0 0 ${40 + 20 * Math.sin(t * 2)}px rgba(111,233,255,.35))` }}>
        <Robot ancho={340} pose={{
          armR: interpolate(saludo, [0, 1], [0, -126 + 14 * Math.sin(t * 12)]),
          ojos: t > 18.6 ? 'guino' : robotEntra < .6 ? 'sorpresa' : 'feliz',
          habla: (t > 14.8 && t < 15.9) || (t > 17 && t < 18.2),
          mx: 6 * Math.sin(t * 1.3), my: 3 * Math.sin(t * .9),
        }} />
      </div>

      {/* titulares */}
      {h && (
        <div style={{ position: 'absolute', left: 90, right: 90, top: L.titular }}>
          {h.arriba && <Titular t={t} ini={h.ini} fin={h.fin} texto={h.arriba} tam={210} peso={600} color="#F5F5F7" />}
          <Titular t={t} ini={h.ini} fin={h.fin} texto={h.abajo} tam={h.arriba ? 64 : 86} peso={600}
            color={h.arriba ? 'rgba(245,245,247,.62)' : '#F5F5F7'} delay={h.arriba ? .15 : 0} />
        </div>
      )}

      {/* cierre de marca */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: L.cierre, textAlign: 'center', fontFamily, opacity: cierre,
        transform: `translateY(${(1 - cierre) * 30}px)`, filter: `blur(${(1 - cierre) * 12}px)` }}>
        <div style={{ fontSize: 118, fontWeight: 700, letterSpacing: '-0.05em', color: '#F5F5F7' }}>Vexter</div>
        <div style={{ marginTop: 18, fontSize: 46, fontWeight: 500, letterSpacing: '-0.02em', color: 'rgba(245,245,247,.62)' }}>
          Tu asistente con IA. Despierto 24/7.
        </div>
        <div style={{ display: 'inline-block', marginTop: 56, padding: '22px 46px', borderRadius: 999, fontSize: 42, fontWeight: 600,
          color: '#040406', background: 'linear-gradient(180deg,#8FF0FF,#56D9F0)', boxShadow: '0 0 60px rgba(111,233,255,.35)' }}>
          vexter.com.ar
        </div>
      </div>

      {conSonido && <Audio src={staticFile('film-sonido.wav')} />}
    </AbsoluteFill>
  )
}
