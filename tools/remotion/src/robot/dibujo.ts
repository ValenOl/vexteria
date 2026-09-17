/* GENERADO desde tools/video-factory/objetos-perdidos.html, que lo copio tal
   cual de ayudante-en-accion.html. No editar a mano: el ayudante no se
   rediseña. Reglas: boca mas ancha que los ojos, cuerpo angosto metido bajo
   el casco, mandibula que abre desde arriba. */
export const CSS_AYUDANTE = `/* ══ EL AYUDANTE ══ Copiado tal cual de ayudante-en-accion.html. ══ */
.ayu{
  --ayu-t: var(--t, 0s);
  --piel-a:#FFFFFF; --piel-b:#CFD9E6;
  --visor-a:#1A212B; --visor-b:#0A0F16;
  --luz:#6FE9FF;
  position:relative; display:block; width:260px; aspect-ratio:280/350;
}
.ayu svg{ position:absolute; inset:0; width:100%; height:100%; overflow:visible }
.ayu .todo{
  transform-origin:50% 78%;
  animation: ayuFlota 3.4s cubic-bezier(.45,0,.55,1) infinite paused,
             ayuLadea 5.7s cubic-bezier(.45,0,.55,1) infinite paused;
  animation-delay: calc(-1 * var(--ayu-t)), calc(-1 * var(--ayu-t));
}
@keyframes ayuFlota{ 0%,100%{ translate:0 0 } 50%{ translate:0 -12px } }
@keyframes ayuLadea{ 0%,100%{ rotate:-2.2deg } 50%{ rotate:2.2deg } }
.ayu .cabeza{
  transform-box:fill-box; transform-origin:50% 92%;
  animation: ayuCabeza 5.7s cubic-bezier(.45,0,.55,1) infinite paused;
  animation-delay: calc(-.28s - var(--ayu-t));
}
@keyframes ayuCabeza{ 0%,100%{ rotate:2deg } 50%{ rotate:-2deg } }
.ayu .brazo{
  transform-box:fill-box; transform-origin:50% 8%;
  animation: ayuBrazo 3.4s cubic-bezier(.45,0,.55,1) infinite paused;
  animation-delay: calc(-.34s - var(--ayu-t));
}
@keyframes ayuBrazo{ 0%,100%{ rotate:-4deg } 50%{ rotate:4deg } }
.ayu .brazo.der{ animation-name: ayuBrazoD }
@keyframes ayuBrazoD{ 0%,100%{ rotate:4deg } 50%{ rotate:-4deg } }
.ayu .sombra{
  transform-box:fill-box; transform-origin:50% 50%;
  animation: ayuSombra 3.4s cubic-bezier(.45,0,.55,1) infinite paused;
  animation-delay: calc(-1 * var(--ayu-t));
}
@keyframes ayuSombra{ 0%,100%{ scale:1 1; opacity:.45 } 50%{ scale:.84 1; opacity:.26 } }
.ayu .ojo{
  transform-box:fill-box; transform-origin:50% 50%;
  animation: ayuParpadea 4.1s linear infinite paused;
  animation-delay: calc(-1 * var(--ayu-t));
}
@keyframes ayuParpadea{
  0%,88%,100%{ scale:1 1 }
  90.5%      { scale:1 .10 }
  93%        { scale:1 1 }
  95%        { scale:1 .10 }
  97%        { scale:1 1 }
}
.ayu .mirada{
  animation: ayuMira 7.3s cubic-bezier(.5,0,.5,1) infinite paused;
  animation-delay: calc(-1 * var(--ayu-t));
}
@keyframes ayuMira{
  0%,100%{ translate:0 0 }
  22%    { translate:6px -2px }
  55%    { translate:-6px 2px }
  78%    { translate:2px 3px }
}
.ayu .boca-habla{ opacity:0; transform-box:fill-box; transform-origin:50% 6% }
.ayu.habla .boca-quieta{ opacity:0 }
.ayu.habla .boca-habla{
  opacity:1;
  animation: ayuHabla .27s cubic-bezier(.4,0,.6,1) infinite paused;
  animation-delay: calc(-1 * var(--ayu-t));
}
@keyframes ayuHabla{ 0%,100%{ scale:1 .16 } 45%{ scale:.96 1 } }
.ayu.habla .cabeza{
  animation: ayuCabeza 5.7s cubic-bezier(.45,0,.55,1) infinite paused,
             ayuCabecea .52s cubic-bezier(.4,0,.6,1) infinite paused;
  animation-delay: calc(-.28s - var(--ayu-t)), calc(-1 * var(--ayu-t));
}
@keyframes ayuCabecea{ 0%,100%{ translate:0 -1.5px } 50%{ translate:0 1.5px } }
.ayu.abierta .boca-quieta{ opacity:0 }
.ayu.abierta .boca-habla{ opacity:1 }`

export const dibujoAyudante = (u: string) =>
  `
<svg viewBox="0 0 280 350" aria-hidden="true">
  <defs>
    <linearGradient id="ayu-piel" x1="0" y1="0" x2=".22" y2="1">
      <stop offset="0%"   stop-color="var(--piel-a)"/>
      <stop offset="58%"  stop-color="var(--piel-a)"/>
      <stop offset="100%" stop-color="var(--piel-b)"/>
    </linearGradient>
    <linearGradient id="ayu-visor" x1="0" y1="0" x2=".3" y2="1">
      <stop offset="0%"   stop-color="var(--visor-a)"/>
      <stop offset="100%" stop-color="var(--visor-b)"/>
    </linearGradient>
    <radialGradient id="ayu-sombra">
      <stop offset="0%"   stop-color="#000000" stop-opacity=".85"/>
      <stop offset="58%"  stop-color="#000000" stop-opacity=".40"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>
    <filter id="ayu-glow" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="4.5" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <filter id="ayu-blur" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="8"/>
    </filter>
  </defs>

  <ellipse class="sombra" cx="140" cy="318" rx="74" ry="13"
           fill="url(#ayu-sombra)" filter="url(#ayu-blur)"/>

  <g class="todo">
    <g class="libreta" opacity="0">
      <g class="hoja">
        <rect x="238" y="178" width="96" height="118" rx="10" fill="#FFF8DA" stroke="#0E1030" stroke-width="4"/>
        <rect x="238" y="178" width="96" height="20" rx="9" fill="#FF6B57" stroke="#0E1030" stroke-width="4"/>
        <path class="lin" d="M252 222 h66" stroke="#0E1030" stroke-width="5" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>
        <path class="lin" d="M252 242 h66" stroke="#0E1030" stroke-width="5" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>
        <path class="lin" d="M252 262 h66" stroke="#0E1030" stroke-width="5" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>
        <path class="lin" d="M252 282 h40" stroke="#0E1030" stroke-width="5" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>
      </g>
      <g class="sobre-svg" opacity="0">
        <rect x="240" y="205" width="92" height="64" rx="8" fill="#FFFFFF" stroke="#0E1030" stroke-width="4"/>
        <path d="M244 211 l42 30 l42 -30" fill="none" stroke="#0E1030" stroke-width="4" stroke-linejoin="round"/>
      </g>
    </g>

    <g class="brazo-js izq">
      <rect class="brazo izq" x="62"  y="196" width="25" height="64" rx="12.5" fill="url(#ayu-piel)"/>
    </g>
    <g class="brazo-js der">
      <rect class="brazo der" x="193" y="196" width="25" height="64" rx="12.5" fill="url(#ayu-piel)"/>
      <g class="lapiz" opacity="0">
        <rect x="200" y="238" width="11" height="50" rx="3" fill="#FFC53D" stroke="#0E1030" stroke-width="2.5"/>
        <path d="M200 288 h11 l-5.5 12 z" fill="#F2D2A9" stroke="#0E1030" stroke-width="2.5" stroke-linejoin="round"/>
      </g>
    </g>

    <path d="M140 166
             c 30 0 47 11 49 34
             l 5 58
             c 3 25 -21 38 -54 38
             s -57 -13 -54 -38
             l 5 -58
             c 2 -23 19 -34 49 -34 z"
          fill="url(#ayu-piel)"/>
    <rect x="123" y="226" width="34" height="7" rx="3.5" fill="var(--luz)" fill-opacity=".6"/>

    <g class="cabeza-js">
    <g class="cabeza">
      <rect x="44" y="8" width="192" height="176" rx="58" fill="url(#ayu-piel)"/>
      <path d="M102 10 h 76" fill="none" stroke="#FFFFFF" stroke-opacity=".95" stroke-width="3"/>
      <rect x="62" y="30" width="156" height="128" rx="46" fill="url(#ayu-visor)"/>

      <g class="mirada"><g class="mira-js"><g filter="url(#ayu-glow)">
        <g class="ojos-n">
          <g class="ojo"><circle cx="112" cy="86" r="21" fill="var(--luz)"/>
            <circle cx="105" cy="79" r="6.5" fill="#FFFFFF" fill-opacity=".92"/></g>
          <g class="ojo"><circle cx="168" cy="86" r="21" fill="var(--luz)"/>
            <circle cx="161" cy="79" r="6.5" fill="#FFFFFF" fill-opacity=".92"/></g>
        </g>
        <g class="ojos-feliz" opacity="0" fill="none" stroke="var(--luz)" stroke-width="11" stroke-linecap="round">
          <path d="M92 94 q20 -26 40 0"/><path d="M148 94 q20 -26 40 0"/>
        </g>
        <g class="ojos-sorpresa" opacity="0">
          <g class="ojo"><circle cx="112" cy="84" r="25" fill="var(--luz)"/>
            <circle cx="104" cy="76" r="7.5" fill="#FFFFFF" fill-opacity=".92"/></g>
          <g class="ojo"><circle cx="168" cy="84" r="25" fill="var(--luz)"/>
            <circle cx="160" cy="76" r="7.5" fill="#FFFFFF" fill-opacity=".92"/></g>
        </g>
        <g class="ojos-guino" opacity="0">
          <circle cx="112" cy="86" r="21" fill="var(--luz)"/>
          <circle cx="105" cy="79" r="6.5" fill="#FFFFFF" fill-opacity=".92"/>
          <path d="M148 90 q20 -22 40 0" fill="none" stroke="var(--luz)" stroke-width="11" stroke-linecap="round"/>
        </g>

        <path class="boca-quieta" d="M103 124 q 37 26 74 0" fill="none"
              stroke="var(--luz)" stroke-width="11" stroke-linecap="round"/>
        <path class="boca-habla" d="M103 118 h74 a37 34 0 0 1 -74 0 z" fill="var(--luz)"/>
        <g class="puntos" opacity="0" fill="var(--luz)">
          <circle cx="113" cy="126" r="8"/><circle cx="140" cy="126" r="8"/><circle cx="167" cy="126" r="8"/>
        </g>
      </g></g></g>

      <path d="M76 50 q 14 -14 38 -16 l 0 9 q -20 2 -31 14 z"
            fill="#FFFFFF" fill-opacity=".06"/>
    </g>
    </g>
  </g>
</svg>`.replace(/ayu-(piel|visor|sombra|glow|blur)/g, (m) => m + '-' + u)
