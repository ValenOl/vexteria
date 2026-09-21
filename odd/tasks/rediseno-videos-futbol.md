# Rediseño de los videos de fútbol

Reglas dadas por Valentín el 2026-09-21. **Valen para todos los videos de
todas las ligas**, no para uno.

## Las reglas

### R1 · Intro

- Fondo difuminado.
- Escudo de la liga, o la bandera del país.
- Debajo, el texto: `<LIGA> EN <X> SEGUNDOS` y qué va a decir el video.

### R2 · El orden de los bloques

1. **Resultados de la fecha**, con goles, goleadores y rojas.
2. **Posiciones**.
3. **Goleadores** de la liga.
4. **Próxima fecha**: LA FECHA COMPLETA, con día y mes (sólo día y mes) y el
   número de fecha.

### R3 · Sin sonido ni efectos (ESTRICTA)

El video sale mudo. El audio lo pone Valentín al subirlo.

### R4 · El gancho

Algo que haga que el tipo de TikTok se quede hasta el final. Hay que mostrarle
que al final hay algo que le interesa, **algo que no se ve** hasta que llega.

### R5 · El tono: es fútbol

Las frases dejan de ser formales y medidas. Se permite adjetivo, opinión,
cargada y lenguaje de cancha. Valentín se hace cargo de lo que se publique.

**Lo único que NO se afloja: los datos.** El robot puede decir que un equipo
jugó para el olvido, pero no puede decir "es el goleador histórico" si no lo
es. Eso no es tono, es un video equivocado. Todo lo que sea dato verificable
sigue saliendo de Promiedos.

### R6 · El robot, caracterizado por país

En cada video el robot va vestido de algo del país de esa liga. Hoy hay cuatro
y faltan dos.

## Qué de esto ya está, y qué no

| Regla | Estado | Dónde |
|---|---|---|
| R1 intro con escudo de liga | **falta** | el logo existe en Promiedos: `images/league/<id>/1` |
| R2.1 resultados con goles y rojas | **está** | `hacer-fecha.mjs` → `golesDe` y `rojasDe` |
| R2.2 posiciones | **está** | `tabla`, con su control de coherencia |
| R2.3 goleadores | **ROTO, ver abajo** | `hacer-fecha.mjs:140` |
| R2.4 próxima fecha completa | **a medias** | hoy corta en 5 y muestra la hora, no el día |
| R3 sin sonido | **se cumple** | ver abajo |
| R4 gancho | **falta** | no existe nada |
| R5 tono de cancha | **falta** | `lineas-futbol.mjs` tiene la regla vieja escrita |
| R6 robot por país | **a medias** | faltan Inglaterra y Francia |

### R2.3 · El panel de goleadores hoy es mentira

`hacer-fecha.mjs:140` dice:

    goleadores: proximos,

O sea que en el campo `goleadores` se guarda **la próxima fecha**. El video
nunca tuvo un panel de goleadores: el panel que se ve con ese nombre es "LO
QUE VIENE". Por eso `bajada` dice "Los goles, la tabla y lo que viene" y no
menciona goleadores.

Y Promiedos SÍ los tiene, en la misma página y parseables con el mismo
recorrido por bloque que usa `catalogo-escudos.mjs`: nombre del jugador,
escudo de su club y cantidad de goles. En LaLiga son 30 y el primero es
Raphinha con 12.

### R3 · El sonido ya no sale, pero por casualidad

`render.mjs` mete audio sólo si la pieza declara un
`<script id="sonidos" type="application/json">`. `futbol-fecha.html` **no lo
declara**, así que el mp4 sale mudo. Bien, pero hoy es un accidente feliz: el
comentario de `hacer-fecha.mjs:15` todavía dice "renderiza con sonido" y
`sonorizar.mjs` sigue en la carpeta. Hay que dejarlo trabado y escrito, para
que nadie lo reconecte sin querer.

### R2.4 · La próxima fecha

Hoy: `datos.proximos.slice(0, 5)` y en la última columna va `x.estado`, que es
la hora. Falta la fecha completa (10 partidos en Premier, LaLiga y Serie A),
el día y mes, y el número de fecha.

### R6 · Los dos vestuarios que faltan

`futbol-fecha.html` tiene `aleman`, `espanol`, `italiano` y `argentino`.
`premier` y `ligue1` van con `vestuario: null`, o sea el robot sin nada.
Faltan Inglaterra y Francia.

## R4 · El gancho: la propuesta

**La intro hace una pregunta que sale de los datos de la fecha, y la respuesta
es la última placa del video.**

La intro ya va a decir "LALIGA EN 40 SEGUNDOS". Debajo se le agrega el
anzuelo, por ejemplo:

    ¿Quién metió 3 goles y se fue sin nada?
    La respuesta, al final.

Y la última placa, después de la próxima fecha, la contesta: Brobbey, que le
hizo 3 a Man City y perdió 5-3.

Por qué esta y no otra:

- **Se arma sola con lo que ya calculamos.** `lineas-futbol.mjs` ya detecta
  los patrones raros de cada fecha (el que metió 3 y perdió, el que remató 25
  veces sin convertir, el gol en contra, la roja temprana, el que la dio
  vuelta). Sale de ahí, sin fuente nueva.
- **Cambia cada semana**, porque el patrón raro cambia. No es una plantilla
  que se gasta a la tercera.
- **Es información que el tipo quiere**, no una promesa vacía tipo "mirá hasta
  el final". Y no se puede adivinar del thumbnail.
- **Va después de la próxima fecha**, que es justo el bloque que más se salta.
  Si la respuesta está detrás, el bloque aburrido se mira.

Si en una fecha no hay ningún patrón raro, el gancho no se fuerza: se cae a
una pregunta sobre la tabla y listo.

## Lo que hay que construir

- [ ] **D1** — Goleadores de verdad: parser en `datos-futbol.mjs` y panel
      propio, dejando de pisar el campo con la próxima fecha.
- [ ] **D2** — Próxima fecha completa, con día/mes y número de fecha.
- [ ] **D3** — Intro nueva: fondo difuminado, escudo de la liga, y la línea
      `<LIGA> EN <X> SEGUNDOS` con el anzuelo.
- [ ] **D4** — El logo de cada liga al catálogo (`catalogo-escudos.mjs`).
- [ ] **D5** — El gancho: elegir el patrón de la fecha, anunciarlo en la intro
      y contestarlo en la placa final.
- [ ] **D6** — Vestuario inglés y francés para el robot.
- [ ] **D7** — Aflojar el tono en `lineas-futbol.mjs`, sin tocar los datos.
- [ ] **D8** — Dejar trabado el "sin sonido": que no dependa de que la pieza
      se olvide de declararlo.
- [ ] **D9** — El color real de cada club, que hoy es el neutro `#2A3340` para
      los 126. Es el círculo detrás del escudo.
- [ ] **D10** — Las iniciales del ticker, que hoy dan "MC" y "MU".
- [ ] **D11** — Rehacer los 4 videos del 20/09 con el diseño nuevo (era T6).

## La decisión que falta

Cuánto dura el video. La intro promete "EN X SEGUNDOS", así que X es una
decisión, no un resultado.

Hoy el de la Premier dura 36,6 s con 4 partidos y 1 panel. Con la fecha
completa son más partidos, más los 4 bloques, más la placa del gancho.

## Modo TDD

Apagado, igual que en `escudos-verificados.md`. Se verifica renderizando y
mirando cuadros del mp4.

---

# EL GUION (propuesta, 2026-09-21)

Maqueta para ver: `tools/video-factory/mockup-rediseno.html`. Cinco pantallas
con datos reales de la Premier del 20/09. No es la pieza, es para decidir.

## Lo que manda todo: la zona segura de TikTok

| Alto | Qué pasa ahí |
|---|---|
| 0 a 12% | la app pone el buscador |
| 12% a 72% | **acá vive TODO lo que hay que leer** |
| 72% a 78% | margen |
| 78% a 100% | usuario, descripción, música y botones |

O sea: una banda de 1152 px de alto, del píxel 230 al 1382.

**Esto es lo que más rompía el diseño viejo.** La placa del partido iba del
47% al 78% y el ticker de resultados justo abajo del 78%, o sea tapado por la
interfaz. Y el robot se comía el 40% de la pantalla en todas las placas, con
un globo que repetía lo que el dato ya decía ("Man City está arriba", al lado
de una tabla donde Man City está primero).

## Los cinco bloques

### 1 · INTRO · 0,0 → 3,0 s

Fondo: el logo de la liga agrandado y borroso (R1). El blur sirve doble: da
identidad de liga y tapa que el logo de Promiedos es de sólo 136 px.

Adelante, el logo nítido sobre un disco OSCURO (sobre disco claro el logo
blanco de la Premier se lavaba), el nombre de la liga, `EN 60 SEGUNDOS` y qué
trae el video. El robot grande abajo, con la caracterización del país: acá es
donde se lee, porque no compite con ningún dato.

### 2 · RESULTADOS · 3,0 → 25,0 s

**El cambio más importante del rediseño.** Los 10 partidos están en pantalla
DESDE EL PRIMER SEGUNDO, apagados y con el marcador tapado. Se van revelando
de a uno, y arriba una barra dice `4 de 10 · faltan 6`.

Por qué: en el diseño viejo salía un partido por placa. El que miraba no tenía
idea de si faltaba uno o nueve, y el segundo 5 valía lo mismo que el 25. Con
la lista llena y la barra, **el avance se ve**, y eso retiene solo, sin
ninguna promesa.

El partido que tiene algo que contar se abre en el lugar: goleadores de los
dos lados, la roja en rojo, y la frase de cancha abajo. El que no tiene nada
sólo revela el marcador y listo.

Tiempos, respetando la regla de 1 s + 15 letras/s:

- revelar un marcador: 0,8 s × 10 = 8 s
- abrirse a contar: 3,5 s × 4 destacados = 14 s

No se abren los 10: si se abrieran, sólo los resultados se comerían 43 s.

### 3 · POSICIONES · 25,0 → 34,0 s

La tabla con encabezados `PJ · DIF · PTS`, que hoy no tiene: en el video viejo
salían dos números sin aclarar cuál era cuál. Los primeros con la franja azul
de copa, los últimos con la roja de descenso, y los cortes escritos
(`— CHAMPIONS —`, `— SE VAN A LA B —`). Flechas de quién subió y quién bajó
respecto de la fecha pasada.

### 4 · GOLEADORES · 34,0 → 41,0 s

Pantalla nueva: hoy NO existe. Puesto, escudo del club, jugador y goles. El
primero destacado en verde.

### 5 · LA QUE VIENE · 41,0 → 52,0 s

La fecha completa (R2.4), agrupada por día, con `SÁB 27/09` y `DOM 28/09`, el
número de fecha arriba a la derecha. Diez partidos entran cómodos.

Cierra con `seguime y te paso la próxima`.

**Total: 52 s.** Deja margen hasta los 60 que promete la intro, que es donde
después entra el gancho cuando lo definamos.

## El robot: cambia de rol

Grande en la intro y el cierre, donde no hay dato que mostrar. **Chico y en la
cabecera** en las cuatro pantallas de datos: está en todas, se le ve la
caracterización del país, y no tapa un solo número.

Primero lo probé abajo a la derecha y tapaba los puntos de los últimos de la
tabla. En la cabecera no molesta a nadie.

La caracterización es una gorra con la bandera, una clase de CSS por país:
`inglaterra` (cruz de San Jorge, NO la Union Jack: ese fue un error mío del
primer intento), `espana`, `italia`, `alemania`, `francia`, `argentina`.

## Lo que queda flojo y lo digo

- **Sobra negro** abajo del contenido en las pantallas 3, 4 y 5: terminan como
  en el 68% y la banda llega al 72%. Se arregla agrandando filas, pero
  tampoco molesta tener aire.
- **El logo de la Premier y el de LaLiga son de 136 px.** En el disco de la
  intro, a 200 px, se nota un poco blando. Serie A, Bundesliga, Ligue 1 y Liga
  Profesional vienen de 400 px y salen nítidos.
- **Las flechas de subió/bajó** necesitan la tabla de la fecha anterior, que
  hoy no se guarda. Hay que empezar a guardarla.

---

# ESTADO AL PAUSAR · 2026-09-21

Se pausa acá para pasar a Instagram. Todo lo de abajo está commiteado y sin
push, en `main`.

## Commits de esta sesión

| Commit | Qué |
|---|---|
| `66e096a` | catálogo de escudos verificado contra Promiedos |
| `a1b0a8c` | los escudos salen del catálogo y una guarda corta antes de publicar |
| `f3b70ce` | guion y maqueta del rediseño |
| `88b2572` | el ayudante real en la maqueta, con sombrero por país |

## Aprobado por Valentín

El guion y la maqueta de las cinco pantallas: **"Me encantá! Ahí vi el
mockup"**. Del robot: le gusta el tamaño y la ubicación, y pidió el ayudante
original en vez del dibujado con divs, y que se mueva. Hecho.

## Lo que falta, en orden

1. **Que los datos vean la fecha completa.** Es lo próximo y es lo que
   destraba el gancho. Ver abajo.
2. Llevar la maqueta a `futbol-fecha.html` (D1 a D10 de la lista de arriba).
3. Rehacer los 4 videos del 20/09 (D11).

## POR QUÉ LOS DATOS SON ABURRIDOS (verificado)

`lineas(p)` en `lineas-futbol.mjs:179` recibe **un solo partido**, y se la
llama una vez por partido desde `hacer-fecha.mjs:87`. Cuando escribe la frase
de Fulham 1-1 Man Utd no sabe que existen los otros nueve partidos, no sabe
cómo está la tabla, y no sabe qué pasó la fecha pasada.

Con eso lo único que puede hacer es describir el partido. Y describir no es
interesar:

| Frase real del 20/09 | ¿Interesa? |
|---|---|
| "25 remates y ningún gol" | **Sí**, es raro |
| "Lo definió Isak a los 57'" | **No**, es el marcador otra vez |
| "Man Utd lo empató a los 89'" | **No**, ya se lee arriba |

**La regla**: un dato se gana el lugar sólo si es raro, comparativo o
consecuente. Si no, el robot se calla.

### Las cuatro familias de dato que sí interesan

1. **Rareza dentro de la fecha**: el que más remató sin convertir, el gol más
   tardío, la remontada más grande. Necesita ver los 10 partidos juntos.
2. **Comparación cruzada**: "Brobbey metió 5; el Coventry entero metió 3".
   Necesita la fecha completa más los acumulados.
3. **Consecuencia en la tabla**: "saca 3 de ventaja", "queda a 2 del que se
   salva". Necesita la tabla y los cortes de cada liga.
4. **Racha e historia**: "lleva 5 de 5", "no gana desde la fecha 1".
   **Necesita guardar la foto de cada fecha, que hoy no se guarda.**

### El gancho depende de esto

Valentín rechazó el primer gancho que propuse, una pregunta de la fecha
contestada al final: *"A la gente no le interesa, necesitamos otra cosa."*

No fue que la pregunta estaba mal elegida: una curiosidad sobre un jugador era
lo único que el sistema podía generar viendo un partido aislado. Los datos y
el gancho son el mismo problema. Cuando `lineas` vea la fecha completa, la
tabla y la historia, el gancho sale de ahí y cambia cada semana.

**Cuando se retome, NO volver con una variante de trivia.**

## Próximo paso concreto

- [ ] **D12** — `lineas()` recibe la fecha entera (los 10 partidos) y la tabla,
      en lugar de un partido. Checks: correr contra
      `datos-premier-20-09.json` y `datos-laliga-20-09.json` y ver si sale
      algún dato de las familias 1, 2 o 3.
- [ ] **D13** — Guardar la foto de cada fecha, para rachas e historia y para
      las flechas ▲▼ de la tabla. Es un solo dato que destraba las dos cosas.
