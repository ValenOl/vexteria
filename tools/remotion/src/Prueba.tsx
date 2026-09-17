import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from 'remotion'
import { TransitionSeries, springTiming } from '@remotion/transitions'
import { wipe } from '@remotion/transitions/wipe'
import { loadFont } from '@remotion/google-fonts/InterTight'

const { fontFamily } = loadFont('normal', { weights: ['900'], subsets: ['latin'] })

const Placa = ({ fondo, texto }: { fondo: string; texto: string }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const sube = spring({ frame: frame - 6, fps, config: { damping: 16 } })
  return (
    <AbsoluteFill style={{ background: fondo, justifyContent: 'center', padding: 90 }}>
      <h1 style={{ fontFamily, fontWeight: 900, fontSize: 128, lineHeight: 1, letterSpacing: '-0.035em',
        color: '#141414', margin: 0, transform: `translateY(${(1 - sube) * 90}px)`, opacity: sube }}>
        {texto}
      </h1>
    </AbsoluteFill>
  )
}

export const Prueba = () => (
  <TransitionSeries>
    <TransitionSeries.Sequence durationInFrames={70}>
      <Placa fondo="#FFD84D" texto="Capaz están ocupados." />
    </TransitionSeries.Sequence>
    <TransitionSeries.Transition presentation={wipe({ direction: 'from-bottom' })} timing={springTiming({ config: { damping: 200 } })} />
    <TransitionSeries.Sequence durationInFrames={70}>
      <Placa fondo="#FF8A3D" texto="Seguro cerraron." />
    </TransitionSeries.Sequence>
  </TransitionSeries>
)
