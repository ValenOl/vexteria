import { Composition } from 'remotion'
import { Prueba } from './Prueba'
import { DUR_FILM, Film } from './Film'
import { DUR_FICHA, Ficha } from './Ficha'
import { DUR_TRIO, Trio } from './Trio'
import { DUR_ELEGI, ElegiUno } from './ElegiUno'
import { DUR_24, Veinticuatro } from './Veinticuatro'

export const Root = () => (
  <>
    {/* Pieza minima para validar el circuito: fuente, resorte y transicion. */}
    <Composition id="prueba" component={Prueba} durationInFrames={120} fps={30} width={1080} height={1350} />
    <Composition id="film" component={Film} durationInFrames={DUR_FILM * 30} fps={30} width={1080} height={1350}
      defaultProps={{ conSonido: true }} />
    {/* La story va muda: se mira sin sonido. */}
    <Composition id="film-story" component={Film} durationInFrames={DUR_FILM * 30} fps={30} width={1080} height={1920}
      defaultProps={{ conSonido: false }} />
    {/* Ficha tecnica: que hace el asistente. Muda, para el feed. */}
    {/* Tres negocios, tres asistentes: las 3 demos reales. Muda. */}
    <Composition id="trio" component={Trio} durationInFrames={Math.round(DUR_TRIO * 30)} fps={30} width={1080} height={1350} />
    {/* TikTok, contenido general: el robot solo conduce. */}
    <Composition id="elegi-uno" component={ElegiUno} durationInFrames={DUR_ELEGI * 30} fps={30} width={1080} height={1920} />
    {/* "Vexter contesta las 24hs": el reloj del celular cuenta el paso del
        tiempo y el chat del gimnasio muestra la capacidad real. Las dos mudas. */}
    <Composition id="veinticuatro" component={Veinticuatro} durationInFrames={DUR_24 * 30} fps={30} width={1080} height={1350} />
    <Composition id="veinticuatro-story" component={Veinticuatro} durationInFrames={DUR_24 * 30} fps={30} width={1080} height={1920} />
    <Composition id="ficha" component={Ficha} durationInFrames={Math.round(DUR_FICHA * 30)} fps={30} width={1080} height={1350} />
  </>
)
