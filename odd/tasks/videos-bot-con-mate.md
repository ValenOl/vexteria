# Dos videos: el bot en su escritorio, con mates

Idea de Valentín, 2026-09-21. Una story y un feed que comparten el mismo mundo:
el ayudante sentado a un escritorio, con anteojos y un mate, trabajando.

- **Story** (1080x1920, 25 s): el turno de 24 horas. Pasa el tiempo, él no para.
- **Feed** (1080x1350, 35 s): el mismo bot, pero explicando qué hacemos.

## Por qué esta idea no repite nada

| Pieza que ya existe | Qué hace | Por qué esto es distinto |
|---|---|---|
| `mientras-dormis.html` | el mismo ángulo de las 24 h, pero **la pantalla ES el celular**: bloqueo, notificaciones, chat. El robot no aparece | acá el protagonista es el personaje trabajando, no la interfaz |
| `el-turno.html` | el amanecer, tipográfica y atmosférica | acá hay un personaje y una rutina |
| `ayudante-en-accion.html` | el ayudante protagonista, con un gesto por capacidad. Tiene un momento de noche (malabares a las 02:40) | ahí la noche es UN gesto; acá es toda la escena |

Y cumple lo que Valentín pidió el 14/09, que era **variar el género**, no la
paleta: esto es un "día en la vida", que no tenemos.

## El mate es el ancla

El mate hace tres cosas a la vez y por eso vale la pena:

1. **Lo vuelve de acá.** Un robot con mate es de Río Tercero, no de un stock de
   Silicon Valley.
2. **Mide el tiempo sin explicarlo.** El mate se ceba, se toma, se vuelve a
   cebar. Es un reloj que no necesita cartel.
3. **Lo hace un laburante y no un producto.** Está en su puesto, con anteojos,
   tomando mate. Eso es lo que queremos que la gente sienta del asistente.

## Reglas que se respetan en los dos

- **El gancho va en el cuadro 0.** Nada de fundido desde negro: el primer
  cuadro es también la portada del reel.
- **El bot ANOTA el pedido y el negocio confirma.** Ninguna de las dos piezas
  dice ni sugiere que reserva. (`AGENTS.md` §5)
- **Sin precio.** Primero el valor.
- **Regla de lectura**: cada texto dura 1 s + 15 letras/s, mínimo 2,5 s, y nada
  le aparece encima antes de que se termine de leer.
- **Sin música y sin efectos.** El audio lo pone Valentín al subirlo, igual que
  en los videos de fútbol.
- Brazos: levantados más de ~145° los tapa la cabeza. Ver la nota técnica.

---

# STORY · 25 s · 1080x1920

**Título de trabajo:** "El turno de la noche"

**El argumento visual, en una línea:** el reloj cambia, la luz de la ventana
cambia, los mensajes cambian. **Él no.** Ese contraste es el mensaje, y no hace
falta escribirlo.

## La escena

Plano fijo, siempre el mismo, de tres cuartos. De izquierda a derecha:

- el **termo** y un cuaderno apoyados,
- el **ayudante** sentado (el escritorio le tapa de la cintura para abajo, así
  que no hace falta dibujarle piernas: no las tiene),
- **anteojos** sobre el visor, el **mate** en la mano,
- el **monitor** encendido, de espaldas a nosotros pero con el resplandor de la
  pantalla dándole en la cara,
- a la derecha, la **ventana**: es el reloj de verdad de la pieza.

Arriba, un **reloj digital** chico. Abajo a la derecha, un **contador** de
mensajes contestados.

## El guion

| Tiempo | Qué se ve | Texto en pantalla |
|---|---|---|
| **0,0 → 2,6** | Cuadro 0 = portada. Ventana NEGRA. Reloj `03:12`. El monitor pega un flash: entró un mensaje. Él ya está ahí, anteojos y mate en la mano. | `Las 3 de la mañana.` |
| **2,6 → 5,3** | La cabeza se inclina al monitor. En la pantalla, una burbuja entrando. | `Alguien quiere un turno.` |
| **5,3 → 8,0** | Toma un sorbo de mate, apoya, y la burbuja de respuesta sale. El contador pasa de `0` a `1`. | `Contestado en 4 segundos.` |
| **8,0 → 15,0** | **EL TIMELAPSE**, 7 segundos. El reloj corre. La ventana hace el ciclo completo: negro → celeste del amanecer → sol pleno → naranja del atardecer → negro otra vez → y otra vez amanece. Las burbujas entran y salen cada vez más rápido. El contador trepa `1 → 12 → 47 → 128`. El mate se ceba tres veces. **Él mantiene exactamente la misma postura.** | `08:00 · Y así todo el día.` y después `21:40 · Y toda la noche.` |
| **15,0 → 19,0** | Amanece de nuevo. Reloj `08:00`. Se enciende una SEGUNDA pantalla al lado: el panel, con la lista de pedidos anotados, uno abajo del otro. | `Cuando abrís, los pedidos ya están anotados.` |
| **19,0 → 22,2** | Por primera vez **mira a cámara**. Guiña (gesto que ya existe) y levanta el mate apenas, como brindando. | `El turno de la noche lo hace él.` |
| **22,2 → 25,0** | Placa de cierre sobre la escena, sin taparlo. | `vexter.com.ar` · `Probá la demo, 30 segundos` |

**Por qué el timelapse se lleva 7 de los 25 segundos:** es el único argumento
de la pieza. Si dura 3 no se lee como un día completo, se lee como un parpadeo.

**Por qué arranca a las 3 de la mañana y no a la mañana:** el gancho tiene que
estar en el cuadro 0. Un bot trabajando a las 8 no sorprende a nadie. A las
3:12 sí.

---

# FEED · 35 s · 1080x1350

**Título de trabajo:** "Qué hace un asistente de Vexter"

Mismo mundo, misma silla, mismo mate. Pero acá **gira hacia nosotros y
explica**. El feed es para eso.

La ventaja de compartir el mundo con la story: el que vio una reconoce la otra
al instante. Eso es marca.

## El guion

| Tiempo | Qué se ve | Texto en pantalla |
|---|---|---|
| **0,0 → 3,2** | Cuadro 0 = portada. Está girado hacia cámara, mate en la mano, anteojos. Atrás el monitor con mensajes sin leer. | `¿Qué hace un asistente de Vexter?` |
| **3,2 → 4,3** | Etiqueta grande que baja. | `1 · CONTESTA` |
| **4,3 → 9,0** | Tres burbujas de pregunta le caen encima y las **atrapa** (gesto que ya existe): `¿cuánto sale?`, `¿a qué hora abren?`, `¿atienden los sábados?` | `Las preguntas que tu negocio responde 40 veces por día.` |
| **9,0 → 10,0** | Etiqueta. | `2 · ANOTA EL PEDIDO` |
| **10,0 → 13,7** | Saca la **libretita y el lápiz** (gesto que ya existe), escribe, y **tira el sobre** (gesto que ya existe) que aterriza en la segunda pantalla: el panel. | `Anota el pedido y te lo deja en el panel.` |
| **13,7 → 16,5** | **Niega con el dedo y guiña** (gesto que ya existe). Esto no es un detalle legal, es el diferencial: no promete lo que no hace. | `El turno lo confirmás vos.` |
| **16,5 → 17,5** | Etiqueta. | `3 · NO INVENTA` |
| **17,5 → 21,2** | **Sorpresa y después negar** (gesto que ya existe). En el monitor aparece una pregunta que no sabe, y responde ofreciendo pasarla al dueño. | `Si no sabe, lo dice. No inventa precios.` |
| **21,2 → 26,6** | Guiño a la story: atrás, el reloj corre y la ventana pasa de día a noche mientras él sigue igual. Cuatro segundos, no siete: acá es una cita, no el argumento. | `Y lo hace a las 3 de la mañana igual que a las 3 de la tarde.` |
| **26,6 → 30,0** | **Señala** (gesto que ya existe) tres tarjetas que se abren en abanico: consultorio, gimnasio, inmobiliaria. | `Probalo vos, sin registrarte.` |
| **30,0 → 35,0** | Placa de cierre con las tres demos y el link. | `vexter.com.ar` · `🦷 Consultorio · 🏋️ Gimnasio · 🏠 Inmobiliaria` |

**Por qué el orden CONTESTA → ANOTA → NO INVENTA:** es el orden de lo que le
importa al dueño del negocio. Primero que no pierda al cliente, después que le
llegue el pedido, y al final la garantía de que no le va a hacer papelones.
"No inventa" va tercero porque recién ahí lo valora: cuando ya se imaginó el
bot contestando por él.

---

# Lo nuevo que hay que dibujar

| Cosa | Dónde va | Dificultad |
|---|---|---|
| **anteojos** | sobre el visor, sin tapar los ojos ni la boca de luz | baja, pero hay que probar que no ensucie la cara |
| **mate y bombilla** | en la punta del brazo, con la técnica de los carteles colgados | media, ver nota técnica |
| **termo** | apoyado en el escritorio, fijo | baja |
| **escritorio y monitor** | el escritorio le recorta el torso, así resuelve el "sentado" | baja |
| **reloj digital** | arriba, tipografía mono | baja |
| **ventana con ciclo de luz** | derecha, es el reloj real de la pieza | media, es un degradado interpolado por `t` |
| **segunda pantalla con el panel** | aparece al final de la story | baja |

## Nota técnica: el mate y el brazo

Los brazos del ayudante son rectángulos que van **detrás del cuerpo**, y
levantados más de ~145° los tapa la cabeza (por eso el saludo va entre 108° y
140°). Para llevarse el mate a la boca el brazo tiene que pasar justo por esa
zona: si se hace con el brazo de siempre, **el mate desaparece detrás de la
cabeza** en el momento del sorbo.

Se resuelve agregando un grupo `brazo-frente` que se dibuja DESPUÉS del cuerpo,
usado sólo en esta pieza. **No se toca el dibujo original**, igual que cuando se
agregaron `brazo-js`, `cabeza-js` y `mira-js` para los gestos: son envolturas,
no un rediseño del personaje.

## Cómo se construyen

Las dos en un solo HTML con `?f=story|feed`, como `ayudante-en-accion.html`, y
los gestos con `frame(t)` en JS (determinista), porque los gestos encadenados
no salen con keyframes CSS.

```bash
node render.mjs --html=bot-con-mate.html --f=story --dur=25
node render.mjs --html=bot-con-mate.html --f=feed  --dur=35
```

Método que ya funcionó en `ayudante-en-accion.html` y conviene repetir: hoja de
contacto de cuadros clave con `ffmpeg tile` → arreglar → `render --fps=1` de los
dos formatos (~3 min) → render final en serie con `--jobs=3`.

## Modo TDD

Apagado, igual que el resto de la fábrica. Se verifica con la hoja de contacto
y mirando cuadros.

## Tareas

- [x] **M1** — Los objetos nuevos. **Hecho** en `tools/video-factory/bot-con-mate.html`:
      anteojos, mate con bombilla, termo, escritorio, monitor, teclado, reloj,
      contador y ventana. Los anteojos no ensucian la cara: armazón fino y
      cristal al 10% de opacidad, porque los ojos de luz son todo el personaje.
- [x] **M2** — `brazo-frente` y el gesto del mate. **Hecho y verificado en un
      cuadro a tamaño real**: en el sorbo el mate queda sobre la boca, con la
      bombilla a la vista, y no lo tapa la cabeza. El brazo sube hasta 128° y
      el mate se contragira para no quedar boca abajo.
- [x] **M3** — El ciclo de luz. **Hecho:** `luzDe(hora)` interpola cielo, sol,
      ambiente y estrellas sobre 11 tramos de un día de Córdoba en septiembre.
      Verificado con la hoja de contacto: noche, amanecer violeta, mañana,
      mediodía, tarde, atardecer naranja y noche otra vez.
- [ ] **M4** — La story completa, 25 s. Check: render --fps=1 y hoja de contacto.
- [ ] **M5** — El feed completo, 35 s, reusando los gestos que ya existen.
- [ ] **M6** — Render final de los dos y entrega en `Escritorio/Redes/`.

---

# LO APRENDIDO AL CONSTRUIR (2026-09-21)

## El `brazo-frente` hacía falta de verdad

No era una precaución teórica: con el brazo original el mate desaparece detrás
de la cabeza en el sorbo. El grupo nuevo se dibuja después del cuerpo y de la
cabeza, y el brazo derecho de atrás queda sin usar en esta pieza. El dibujo
original no se tocó.

Y hubo que sacarle al brazo derecho su animación de reposo en CSS: si la
conserva, le pelea al ángulo que calcula `frame(t)` y el mate tiembla.

## Backticks dentro de un template literal

Costó una pasada entera. En un comentario DENTRO del SVG escribí el nombre de
una clase entre backticks, y eso corta el template literal en la mitad. El
síntoma fue el que ya estaba anotado de `ayudante-en-accion.html`: excepción en
el arranque, el robot vacío y todo sin posicionar.

**Los comentarios que van dentro del template usan comillas, nunca backticks.**

## La hoja de contacto necesita escala

Un `<iframe>` de 270x480 apuntando a una pieza de 1080x1920 **no la encoge**:
muestra la esquina de arriba a la izquierda y nada más. Hay que dibujarla a
tamaño real y encogerla con `transform: scale()` dentro de una caja con
`overflow: hidden`. Otra pasada perdida.

## El monitor de espaldas no funcionaba

La idea original era el monitor de espaldas, contando que estaba prendido sólo
con el resplandor. Se leía como un rectángulo negro, y encima obligaba a poner
los mensajes en burbujas flotando, que terminaban **sobre la cara del
personaje**.

Girado hacia nosotros se arreglaron tres cosas de una: el monitor se entiende,
los mensajes se ven donde de verdad pasan, y la cara queda libre.

## La luz tiñe, no pinta

Aplicar el ambiente a full deja el cuarto gris lechoso al mediodía, como con
niebla. Va al 60%. Y de día hay que empujarlo a cálido a mano: el azul del
cielo entrando por la ventana daba una pared de oficina pública, no una tarde.

## El encuadre, con la banda segura como regla

         230  arranca la banda segura de TikTok
     240-390  el reloj y el contador, apilados a la izquierda
     250-562  la ventana, a la derecha
    500-1052  el ayudante
    672-1052  el monitor, apoyado en el escritorio
        1052  la tabla del escritorio
   1100-1330  el subtítulo, sobre la madera
       1382+  zona muerta: se la come el escritorio, y eso es a propósito

El contador primero fue abajo a la derecha y quedaba perdido en el medio de la
madera vacía. Al lado del reloj se lee como lo que es: los dos números que
van subiendo.

## Próximo paso

**M4**: la línea de tiempo de la story. Hoy la hora avanza lineal de punta a
punta, sólo para poder ver la luz. Falta el guion real: los tres beats a las
03:12, el timelapse de 7 segundos, el amanecer con el panel, el guiño a cámara
y el cierre. Y los subtítulos, que todavía no se pintan.
