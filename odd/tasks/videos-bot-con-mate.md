# Story: el bot con mate · GUION V2

Reordenado por Valentín el 2026-09-21, después de rechazar la primera versión
("es horrible... la computadora sale de espalda, el mate está raro... necesito
algo profesional").

**Story, 1080x1920, 20 s, tres planos con corte.**

## Por qué este orden arregla lo que estaba roto

En la V1 el robot miraba a cámara Y el monitor tenía la pantalla hacia cámara.
Eso es geométricamente imposible: si nosotros leemos el chat, él lo está
mirando de atrás. Se leía como dos stickers pegados, y nada decía que
estuviera trabajando en esa computadora.

**La V2 lo resuelve separando las dos cosas en planos distintos:**

- en los planos de frente el monitor mira AL BOT, o sea que nosotros vemos su
  espalda, que es como se ve un escritorio en la vida real;
- el chat se muestra en un plano propio, cortando a la pantalla.

Y de paso deja de ser un plano fijo de 25 segundos: son tres planos con corte,
que es lo que hace que se sienta un video y no una ilustración quieta.

---

# PLANO 1 · de frente · 0,0 → 6,0 s

**Lo que se ve**

Vista frontal del puesto de trabajo, de noche.

- En primer plano sobre el escritorio: el **mate**, con el **humito** subiendo,
  y el **termo** apoyado al lado.
- Detrás del escritorio, a la izquierda del centro: el **ayudante**, con
  anteojos, **la cabeza girada hacia el monitor**. No mira a cámara en ningún
  momento de este plano.
- A la derecha: el **monitor**, de espaldas a nosotros y girado hacia él. No se
  ve lo que dice: se ve el **resplandor** escapándose por los costados,
  cayendo sobre el escritorio y sobre la cara del bot.
- Atrás: la pared en penumbra y la **ventana** con la noche y la **luna**.
- El **reloj**: `03:47`.

**La luz**: una sola fuente, la pantalla. Le pega en el costado derecho de la
cara y del torso; el otro lado queda en penumbra. El mate y el termo proyectan
su sombra hacia la izquierda, lejos de la pantalla.

**Lo que se mueve**: el humito del mate, el parpadeo tenue del resplandor, y la
respiración de reposo del personaje. Nada más. El plano tiene que sentirse
quieto y tranquilo: son las 4 de la mañana.

**Texto**: ninguno. El gancho de este plano es visual: un mate humeando a las
3:47 con una pantalla prendida.

---

# PLANO 2 · la pantalla · 6,0 → 13,5 s

**Lo que se ve**

Corte a la pantalla del monitor, de frente y llenando el cuadro. Un chat de
**gimnasio**, con los mensajes entrando y el bot contestando.

Los mensajes, en orden:

| Quién | Qué dice |
|---|---|
| cliente | Hola, ¿tienen clases de spinning? |
| bot | Sí: lunes, miércoles y viernes a las 19. |
| cliente | ¿Y abren los domingos? |
| bot | Domingos de 9 a 14. |
| cliente | Quiero probar una clase |
| bot | Te la anoto. ¿Cómo te llamo? |

**Regla de `AGENTS.md` §5 respetada**: el bot dice "te la anoto", no "te la
reservo". Y no inventa ningún precio.

**El detalle que sostiene el plano**: el **visor del ayudante reflejado en el
vidrio** de la pantalla, tenue. Así el personaje sigue presente aunque no esté
en cuadro, y se entiende que el que contesta es él.

**Lo que se mueve**: los mensajes entrando de a uno, los tres puntitos de "está
escribiendo" antes de cada respuesta, y el reflejo del visor moviéndose apenas.

**Texto**: ninguno. Lo que se lee son los mensajes.

---

# PLANO 3 · de frente, otra vez · 13,5 → 20,0 s

**Lo que se ve**

Exactamente el mismo encuadre del Plano 1. Ese es el punto: que se vea que
**no se movió de ahí**.

Lo único que cambió es el cielo de la ventana:

- la **luna bajando** por un lado,
- el **sol saliendo** por el otro,
- y el cuarto pasando de la penumbra azul al primer naranja del amanecer.

El bot sigue con la cabeza girada al monitor, trabajando.

**Los detalles de continuidad**, que son los que dicen "pasaron horas" sin
cartel:

- **el mate ya no larga humo**;
- el reloj marca `07:12`;
- el resplandor de la pantalla pesa menos, porque ahora hay luz de día.

**Texto** (aparece cuando el sol ya entró, sobre el escritorio en penumbra):

    Vexter contesta las 24hs.

25 letras → 1 + 25/15 = **2,67 s**, redondeado a 3,0 s. Entra cómodo en el
cierre.

---

# El arco, en una línea

Noche cerrada → el trabajo → amanece y sigue ahí. No hace falta explicarlo.

Y el amanecer con la luna bajando y el sol subiendo es **más fuerte que el
timelapse de 24 horas** de la V1: un solo cambio, claro y bonito, en vez de
siete transiciones apuradas que obligaban a que el reloj corriera a los
saltos.

---

# Lo que hay que rehacer, y por qué

La V1 tenía el decorado armado con primitivas de CSS: rectángulos con esquinas
redondeadas y degradados de dos paradas. El personaje es una ilustración
vectorial hecha con criterio y el decorado no estaba a su altura. **Ese
contraste es lo que se veía amateur.**

Todo el decorado se redibuja en SVG, en el mismo lenguaje que el personaje.

| Objeto | Qué estaba mal | Qué lleva ahora |
|---|---|---|
| **mate** | parecía una bellota: gota marrón, hojita verde y un palito recto al medio | panza ancha, base plata, boca ancha, bombilla EN ÁNGULO desde el borde, y **una mano que lo agarra** |
| **humito** | no existía | tres volutas que suben, se ensanchan y se desvanecen |
| **monitor** | un rect con la pantalla a cámara | visto de ESPALDAS: panel trasero, espesor del marco, pie y base con su geometría, y el resplandor escapando por los cuatro bordes |
| **termo** | un rect con degradado, parecía una pila | forma de termo con su tapa, y a escala: ~1,6 veces el mate, no medio torso |
| **teclado** | tres rayas dentro de un rect | teclas de verdad en perspectiva, ~0,8 del ancho del monitor |
| **escritorio** | un plano frontal plano | canto delantero con su espesor, veta, y **sombra de contacto de cada objeto** |
| **pared** | un degradado plano y vacío | caída a oscuro, el haz de la ventana, y el derrame del monitor |

## Las escalas, medidas contra el personaje

Con el ayudante a 560 px de ancho, **1 unidad de su viewBox = 2 px de
pantalla**, así que su cabeza mide 384 px de ancho. Contra eso:

| Objeto | V1 | V2 |
|---|---|---|
| monitor | 452 px de ancho, **más chico que su cabeza** | 520 px, más ancho que la cabeza |
| termo | 160 px de alto | ~120 px, 1,6 veces el mate |
| teclado | 470 px, casi como el monitor | ~420 px |

## La luz, que es lo que faltaba

Una sola fuente: **la pantalla**. De ahí salen, y no se negocian:

1. el borde de luz en el costado derecho de la cara y el torso del bot;
2. la sombra de contacto de cada objeto sobre el escritorio, tirada hacia la
   izquierda;
3. el derrame del monitor sobre la tabla y sobre la pared de atrás;
4. la caída a oscuro de todo lo que está lejos de la pantalla.

Sin esas cuatro cosas los objetos flotan, que es lo que pasaba en la V1.

---

# El método, que es lo que falló de verdad

En la V1 rendericé 18 minutos de video **antes de que el look estuviera
aprobado**. Al revés.

**Ahora: un cuadro fijo del Plano 1, a tamaño real y con el nivel de
terminación final. Se muestra. Y recién con el visto bueno se anima y se
renderiza.** Un cuadro tarda segundos; un render, 18 minutos.

---

# Tareas

- [x] **V1** — El mate de cero. **Hecho** en `tools/video-factory/objetos-prueba.html`.
      Sin mano: va apoyado en el escritorio, como pidió Valentín, así que no
      hace falta ni la mano ni el gesto del sorbo. Anatomía: calabaza con la
      panza ancha abajo y sus vetas, virola de metal en el borde, la boca como
      hueco oscuro, la yerba en montañita con su pozo y granitos, y la
      bombilla entrando EN ÁNGULO desde el borde con la punta hundida.
- [x] **V2** — El humito. **Hecho:** tres volutas desfasadas, con ciclos de
      3,4 / 4,1 / 3,7 s para que no se sincronicen, que suben serpenteando, se
      ensanchan y se desvanecen. Desenfocadas, que es lo que las hace vapor y
      no humo de dibujito. Salen de la boca del mate.
- [ ] **V3** — El monitor de espaldas, con su pie, su espesor y el resplandor
      por los bordes.
- [x] **V4a** — El termo. **Hecho:** cuerpo de acero con el degradado en
      bandas verticales (el acero cepillado refleja en franjas, no parejo),
      tapa chata, collar de hombro con el pico integrado, manija lateral y
      base de goma. Sin la manija se leía como una botella.
- [x] **V4b** — La madera del escritorio. **Hecho:** apagada y tirando a frío,
      con veta y el derrame azul de la pantalla. Antes era un marrón naranja
      de día que desentonaba con una escena nocturna.
- [ ] **V4c** — El teclado, redibujado con teclas de verdad y a escala (~0,8
      del ancho del monitor).
- [ ] **V5** — La luz: borde en el personaje, sombras de contacto, derrame y
      caída a oscuro.
- [ ] **V6** — **EL CUADRO DEL PLANO 1 PARA APROBAR.** No se sigue sin esto.
- [ ] **V7** — Plano 2: la pantalla del gimnasio, con los mensajes entrando y
      el reflejo del visor.
- [ ] **V8** — Plano 3: la luna bajando, el sol subiendo, y los detalles de
      continuidad (sin humo, reloj en 07:12).
- [ ] **V9** — El corte entre planos y los tiempos.
- [ ] **V10** — Render, sólo con el look aprobado.

## Lo único que me quedó una duda

**No hay texto hasta el segundo 17.** La regla de la fábrica dice que el gancho
va en el cuadro 0, y acá el cuadro 0 es puro visual: un mate humeando a las
3:47 con una pantalla prendida.

Para mí aguanta, y de hecho es mejor que un cartel. Pero si querés una línea
corta arriba en el Plano 1, entra sin tocar nada del resto.

## Modo TDD

Apagado, igual que el resto de la fábrica. Se verifica con cuadros a tamaño
real.

## Sin sonido

El mp4 sale mudo, igual que la V1. Verificado con `ffprobe`: la pieza no
declara `<script id="sonidos">`, así que `render.mjs` no le mete audio.

---

# LOS OBJETOS · aprobados por mí, esperando el visto bueno (2026-09-21)

Hoja de prueba: `tools/video-factory/objetos-prueba.html`. Se congela con
`?t=<segundos>` y con `?play` se ve el humito moverse.

**Es el punto de control del método nuevo**: los objetos se aprueban ANTES de
tocar la escena, y la escena ANTES de animar y renderizar.

## Lo que costó dos pasadas

1. **El mate era una bellota.** Una gota marrón con una hojita verde arriba y
   un palito recto al medio. Lo que le faltaba, en orden de importancia: la
   panza ancha ABAJO (era una esfera), la virola de metal del borde, la yerba
   en montañita con un pozo en vez de un anillo verde pintado, y la bombilla
   entrando en ángulo desde el borde con la punta hundida en vez de derecha
   desde el centro.

2. **La sombra del termo estaba 75 px por debajo del objeto.** El cuerpo
   termina en y=+14 y la sombra la puse en y=+88, así que el termo flotaba
   sobre una mancha negra. Es el tipo de error que no se ve en una miniatura.

3. **El pico del termo parecía un gancho roto** colgado del hombro. Un termo
   de los de acá tiene el pico integrado AL COLLAR del hombro, no suelto. Y
   sin manija lateral se lee como una botella.

4. **La madera era un marrón naranja de día.** En una escena nocturna
   iluminada por una pantalla azul tiene que ir apagada y fría.

## La regla de luz, que es la que hace que no floten

Una sola fuente: la pantalla, a la derecha. De ahí salen cuatro cosas que no
se negocian, y que en la V1 no existían:

1. el brillo especular en el lado derecho de cada objeto;
2. la penumbra en el lado izquierdo;
3. **dos** sombras de contacto: una blanda y corrida a la izquierda, y una
   dura justo abajo, que es la que lo apoya de verdad;
4. el rebote cálido del escritorio en el borde inferior del objeto.

## Lo que falta antes del cuadro del Plano 1

El monitor de espaldas, el teclado y la ventana.
