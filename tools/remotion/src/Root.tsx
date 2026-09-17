import { Composition } from 'remotion'
import { Prueba } from './Prueba'
import { DUR_FILM, Film } from './Film'

export const Root = () => (
  <>
    {/* Pieza minima para validar el circuito: fuente, resorte y transicion. */}
    <Composition id="prueba" component={Prueba} durationInFrames={120} fps={30} width={1080} height={1350} />
    <Composition id="film" component={Film} durationInFrames={DUR_FILM * 30} fps={30} width={1080} height={1350} />
  </>
)
