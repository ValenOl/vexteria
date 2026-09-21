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
- [ ] **T4** — Sacar la búsqueda difusa del flujo: `hacer-fecha.mjs` y
      `equipos.mjs` resuelven el escudo contra `escudos.json`, no contra
      TheSportsDB. Checks: `node hacer-fecha.mjs --liga=premier --sin-render`
      no baja nada.
- [ ] **T5** — Guarda antes del render: si falta un escudo en el catálogo o si
      se descartó un partido, avisar en el tablero. Checks: `_descartados > 0`
      deja aviso visible.
- [ ] **T6** — Rehacer los videos de las 4 ligas del 20/09 con los escudos
      corregidos. Checks: cuadro extraído de cada mp4 con el escudo correcto.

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

### Próximo paso

**T4**: sacar la búsqueda difusa del flujo. `hacer-fecha.mjs` todavía llama a
`bajar-escudos.mjs` cuando falta un escudo, así que la vía que trajo a
Deportivo Cali sigue conectada. Mientras no se corte, el catálogo puede
volver a contaminarse solo.
