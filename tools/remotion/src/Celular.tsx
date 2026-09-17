import type { CSSProperties, ReactNode } from 'react'

/* Un celular de estudio: marco de titanio, isla, vidrio con reflejo. Es CSS,
   asi la pantalla muestra HTML real (el widget) y no una textura. */
export const Celular = ({ children, reflejo, estilo }: { children: ReactNode; reflejo: number; estilo?: CSSProperties }) => (
  <div style={{ position: 'absolute', width: 520, height: 1070, transformStyle: 'preserve-3d', ...estilo }}>
    {/* canto: da espesor al girar */}
    <div style={{ position: 'absolute', inset: 0, borderRadius: 88, transform: 'translateZ(-18px)',
      background: 'linear-gradient(135deg,#3a3d44,#15171b 45%,#2b2e34)' }} />
    <div style={{ position: 'absolute', inset: 0, borderRadius: 88, padding: 14,
      background: 'linear-gradient(145deg,#8d9199 0%,#3b3f46 22%,#1b1d21 50%,#4a4e56 78%,#9ea2aa 100%)',
      boxShadow: '0 0 0 2px #0a0b0d, inset 0 0 0 1.5px rgba(255,255,255,.35)' }}>
      <div style={{ position: 'relative', width: '100%', height: '100%', borderRadius: 75, overflow: 'hidden', background: '#000' }}>
        {children}
        {/* la isla */}
        <div style={{ position: 'absolute', left: '50%', top: 22, width: 150, height: 44, marginLeft: -75,
          borderRadius: 30, background: '#000', zIndex: 5 }} />
        {/* reflejo del vidrio que barre */}
        <div style={{ position: 'absolute', inset: -200, zIndex: 6, pointerEvents: 'none',
          background: 'linear-gradient(115deg, transparent 40%, rgba(255,255,255,.13) 48%, rgba(255,255,255,.04) 53%, transparent 60%)',
          transform: `translateX(${-700 + reflejo * 1400}px)` }} />
      </div>
    </div>
  </div>
)
