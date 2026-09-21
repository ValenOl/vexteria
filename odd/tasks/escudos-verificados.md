# Escudos verificados para los videos de fútbol

## Objetivo

Que ningún video vuelva a salir con el escudo de otro club. El catálogo de
escudos queda armado de una vez, con la asociación garantizada, y el proceso
de render deja de depender de una descarga en caliente.

## El problema

Los videos del 2026-09-20 salieron con escudos ajenos:

- `escudos/man-utd.png` era el escudo de **FC PUIMUR**, no de Manchester United.
- `escudos/deportivo.png` era **Deportivo Cali** (Colombia), no Deportivo de
  La Coruña.

En el video de la Premier el resultado (Fulham 1-1 Man Utd) sí estaba: lo que
no se reconocía era el escudo.

## Por qué pasó

`bajar-escudos.mjs` buscaba en TheSportsDB con el nombre CORTO que devuelve
Promiedos ("Man Utd", "Deportivo"), tomaba el primer resultado de fútbol
masculino y nunca verificaba país ni liga. "Man Utd" no matchea "Manchester
United", así que caía en cualquier club.

Agravante: el escudo se bajaba UNA sola vez y quedaba cacheado
(`if (existsSync(destino)) continue`). Un escudo equivocado se repetía en
todos los videos siguientes y no volvía a fallar nunca.

## Por qué la fuente nueva es Promiedos

Se descartaron tres fuentes antes:

- **TheSportsDB free**: el tier gratuito se degradó. `lookup_league.php` ya no
  devuelve nada y `search_all_teams.php?l=` corta en 10 equipos por liga.
- **Wikipedia `pageimages`**: falla en la mitad de los clubes (Manchester
  United, Deportivo, Málaga, Hull, Paris FC vuelven sin imagen) porque los
  escudos no libres son archivos locales que `pageimages` saltea.
- **Wikipedia `prop=images`**: anda, pero exige escribir a mano el título
  exacto de cada una de las ~126 páginas y sigue siendo una heurística de
  nombre de archivo (`/crest|logo|badge/`).

Promiedos gana porque **la asociación no se adivina**: en el mismo `<img>`
viene el `alt` con el nombre del equipo y el `src` con el id de su escudo.

    <img src="https://api.promiedos.com.ar/images/team/bdc/4" alt="Barcelona">

Es el mismo nombre que ya parseamos para los partidos y el mismo escudo que
la página muestra al lado del resultado. Cero búsqueda difusa, cero
posibilidad de traer un club de otro país.

El sufijo `/4` es la resolución máxima: PNG de 300x300 (`/1` 60px, `/2` 100px,
`/3` 200px, `/5` y `/6` repiten 200px).

## Alcance autorizado

Las 6 ligas que hacen video: premier, laliga, seriea, bundesliga, ligue1,
argentina.

## Lo que NO entra

Publicar solo en TikTok. Sigue siendo decisión manual.

## Modo TDD

**Apagado.** `tools/video-factory/` son scripts sueltos sin runner de tests
(no hay `package.json` con `test` en la carpeta). Se verifica corriendo cada
script y mirando su salida, más la hoja de contacto visual.

## Tareas

- [x] **T1** — `catalogo-escudos.mjs`: leer las 6 ligas de Promiedos y
      escribir `escudos.json` con la asociación. **Hecho.** 175 nombres
      (cortos de la tabla + largos de los próximos partidos) sobre 126
      escudos distintos. Las 6 ligas cruzaron los dos controles: 20 premier,
      20 laliga, 20 seriea, 18 bundesliga, 18 ligue1, 30 argentina. 0 avisos.
- [x] **T2** — Bajar los escudos a `escudos/<id>.png`. **Hecho.** 126
      descargas, 0 fallas. PNG de 300x300 desde `images/team/<id>/4`.
- [x] **T3** — Hoja de verificación. **Hecho:** `hoja-escudos.html`, los 126
      clubes agrupados por liga con su nombre y su archivo. Verificados a ojo:
      Manchester United, Real Club Deportivo de A Coruña, Fulham, River,
      Vélez, Boca, Bayern, Schalke 04, Elversberg, PSG, Inter. Todos
      correctos. Falta que Valentín le dé una pasada completa.
- [x] **T4** — Sacar la búsqueda difusa del flujo. **Hecho.** `equipos.mjs`
      resuelve el escudo contra `escudos.json` y devuelve `verificado`.
      `hacer-fecha.mjs` ya no baja nada. `bajar-escudos.mjs` BORRADO: era la
      única vía que podía contaminar el catálogo, y su caso de uso real
      (un club nuevo) lo cubre `catalogo-escudos.mjs`. Checks: los 30 equipos
      de los JSON guardados resuelven al catálogo con su PNG (30/30), y no
      queda ninguna referencia colgada a `bajar-escudos`.
- [x] **T5** — Guarda antes del render. **Hecho:** `revisar(fecha)`, exportada
      de `hacer-fecha.mjs`. Va en su propia función para poder probarla sin
      depender de que hoy se juegue. Dos políticas distintas a propósito: un
      escudo que falta avisa y sigue (la placa va con iniciales), un partido
      descartado FRENA y marca la liga como "Revisalo vos" en el tablero, con
      `--forzar` para publicar igual. Checks: 5 casos probados más el JSON
      real `datos-laliga-20-09.json`, que ahora frena en vez de publicar dos
      partidos de menos.
- [ ] **T6** — Rehacer los videos de las 4 ligas del 20/09 con los escudos
      corregidos. **Esperando el rediseño**, que Valentín pidió hacer antes.
      Los `id` de los JSON guardados ya eran correctos (`man-utd`,
      `deportivo`): lo que estaba mal era el contenido del PNG. Así que
      rerenderizar alcanza, no hay que volver a leer Promiedos. Ojo:
      `rehacer.mjs` corta si la hoja de líneas no tiene cambios, así que para
      rerenderizar sin editar frases falta un camino.
- [ ] **T7** — `node: command not found` en `automatico.log`. El planificador
      corre sin nvm en el PATH y ya falló en silencio el 20/09. Sin esto no
      hay automatización que se sostenga.

## Estrategia de entrega

`ask-on-risk` (la default). Pronóstico de líneas: T1+T2 ~180, T3 ~90,
T4 ~120, T5 ~60, T6 ~0 (solo correr). Total estimado bajo las 400, un solo
tramo.

## Progreso

**T1, T2 y T3 cerrados** (2026-09-21).

### El desvío que costó tres intentos

La primera versión emparejaba los nombres de la tabla con los escudos POR
ÍNDICE: el escudo número N era el del equipo de la fila N. Anduvo en las cinco
ligas europeas, que muestran una sola tabla, y **falló en la Liga Profesional,
que muestra cuatro**: le dio a River el escudo de Vélez, y a casi todos los
demás el de un vecino. Salieron 25 avisos de "cambió de escudo", que fue
justamente lo que lo hizo visible.

Se rehizo leyendo POR BLOQUE (`table_team_block`), donde el escudo y su `alt`
viven en el mismo nodo del DOM. Sin emparejamiento por posición no hay
desalineo posible, y el número de tablas de la página dejó de importar.

La lección para las tareas que siguen: **el emparejamiento por índice sobre
HTML raspado es exactamente el mismo error que la búsqueda difusa**. Las dos
producen una asociación que parece correcta y nadie verifica.

### Lo verificado

- `escudos.json`: 175 nombres, 126 escudos distintos, 0 avisos.
- Los dos que fallaron el 20/09, corregidos y vistos: `man-utd.png` es
  Manchester United y `deportivo.png` es el Real Club Deportivo de A Coruña.
- River (`igi`) y Vélez (`ihc`) apuntan a escudos distintos.

**T4 y T5 cerrados** (2026-09-21).

### La vía mala está cortada

`bajar-escudos.mjs` ya no existe. Era el único lugar del que podía entrar un
escudo sin verificar, y su caso de uso real, un club que asciende, lo cubre
`catalogo-escudos.mjs` corriendo de nuevo.

### La guarda se puede probar, y por eso se puede confiar

`revisar(fecha)` está exportada y no metida suelta dentro del comando. Hoy
las seis ligas ya rotaron de fecha y Promiedos no muestra más los resultados
del 20/09, así que contra datos vivos la guarda no se podía ejercitar. Con la
función aparte se probó con cinco casos y con el JSON real que salió corto:

    datos-laliga-20-09.json → _descartados: 2 → FRENA

Ese mismo archivo es el que el 20/09 publicó un video con dos partidos menos
sin avisarle a nadie.

### Las dos políticas, y por qué son distintas

Un escudo que falta AVISA y sigue: la placa sale con las iniciales del club,
que se banca. Un partido descartado FRENA y marca la liga como "Revisalo vos"
en el tablero, porque un video al que le falta un partido no es un video
incompleto, es un video equivocado. `--forzar` publica igual, para cuando ya
lo miraste.

### Lo que encontré de paso y hay que tener presente

**La página de la liga sólo muestra la fecha en curso.** Una vez que la
jornada rota, los resultados de la anterior desaparecen de esa vista y
`leerLiga` tira "no encontré partidos terminados". O sea que si un día el
video no sale, al día siguiente ya no se puede rearmar desde Promiedos: hay
que ir al `datos-<liga>-<dia>.json` guardado. Eso vuelve a los JSON guardados
la única copia de la fecha, y conviene tratarlos como tal.

**Ningún equipo tiene su color real.** Los 126 clubes salen con el neutro
`#2A3340`, porque las claves del mapa escrito a mano en `equipos.mjs` no
coinciden con los nombres que devuelve Promiedos. El color es el círculo
detrás del escudo, así que hoy todas las placas tienen el mismo fondo gris.
Va al rediseño, no acá.

**Las iniciales del ticker son pobres**: "MC" por Man City y "MU" por Man Utd,
porque se derivan del nombre corto. Se ven en la cinta de abajo de todos los
videos. También va al rediseño.

### Próximo paso

El rediseño de los videos, que Valentín pidió hacer antes de T6.
