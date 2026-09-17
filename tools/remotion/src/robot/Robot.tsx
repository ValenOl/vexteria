import { useLayoutEffect, useMemo, useRef } from 'react'
import { useCurrentFrame, useVideoConfig } from 'remotion'
import { CSS_AYUDANTE, dibujoAyudante } from './dibujo'

export type Pose = {
  armL?: number
  armR?: number
  cab?: number
  mx?: number
  my?: number
  ojos?: 'n' | 'feliz' | 'sorpresa' | 'guino'
  habla?: boolean
}

let contador = 0

/* El ayudante oficial. El dibujo sale de dibujo.ts (generado, no se edita);
   aca solo se aplican los gestos, igual que aplicarRobot() en la fabrica. */
export const Robot = ({ ancho, pose = {} }: { ancho: number; pose?: Pose }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const id = useMemo(() => 'r' + ++contador, [])
  const ref = useRef<HTMLDivElement>(null)
  const html = useMemo(() => dibujoAyudante(id), [id])

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const q = (s: string) => el.querySelector(s)
    const { armL = 0, armR = 0, cab = 0, mx = 0, my = 0, ojos = 'n', habla = false } = pose
    q('.brazo-js.izq')?.setAttribute('transform', `rotate(${armL} 74.5 202)`)
    q('.brazo-js.der')?.setAttribute('transform', `rotate(${armR} 205.5 202)`)
    q('.cabeza-js')?.setAttribute('transform', `rotate(${cab} 140 176)`)
    q('.mira-js')?.setAttribute('transform', `translate(${mx} ${my})`)
    q('.ojos-n')?.setAttribute('opacity', ojos === 'n' ? '1' : '0')
    q('.ojos-feliz')?.setAttribute('opacity', ojos === 'feliz' ? '1' : '0')
    q('.ojos-sorpresa')?.setAttribute('opacity', ojos === 'sorpresa' ? '1' : '0')
    q('.ojos-guino')?.setAttribute('opacity', ojos === 'guino' ? '1' : '0')
    q('.puntos')?.setAttribute('opacity', '0')
    el.classList.toggle('habla', habla)
  })

  return (
    <>
      <style>{CSS_AYUDANTE}</style>
      <div
        ref={ref}
        className="ayu"
        style={{ width: ancho, ['--t' as string]: `${frame / fps}s` }}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </>
  )
}
