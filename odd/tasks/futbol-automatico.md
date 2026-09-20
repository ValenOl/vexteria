# Fábrica de fútbol automática

**Objetivo:** que el video de resultados de una liga se arme solo, sin Claude y
sin Valentín, una hora después del último partido de esa fecha, y quede listo
en `Escritorio/Redes/TikTok` con su texto para publicar.

**Por qué:** hoy cada video son 20 a 40 minutos de ida y vuelta (buscar datos,
escribir líneas, previsualizar, renderizar, mezclar, entregar). Son 6 ligas y
casi todos los fines de semana. Automatizado, Valentín solo revisa y sube.

**Lo que NO se automatiza, decidido el 2026-09-20:** la publicación. La API de
TikTok exige registrar una app y pasar una auditoría, y publicar sin que nadie
mire significa que un dato mal sale igual. Valentín sube con el programador de
TikTok.

## Alcance

- Ligas: Premier (`premier-league/h`), LaLiga (`laliga/bb`), Serie A
  (`serie-a/bh`), Bundesliga (`bundesliga/cf`), Ligue 1 (`ligue-1/df`) y Liga
  Profesional (`liga-profesional/hc`).
- Fuente: **Promiedos** para resultados, goles, expulsiones, goleadores y
  tabla. ESPN queda como respaldo cuando falte algo.
- Disparo: una hora después del último partido de la fecha, calculado del
  fixture. No a hora fija.
- La pieza es `tools/video-factory/futbol-fecha.html`, que ya existe.

## Decisiones tomadas

- **El robot habla con un globo de texto.** Hoy mueve la boca sin decir nada y
  queda raro. El globo aparece arriba, sincronizado con la boca.
- **El dato del globo sale SIEMPRE de los datos reales** (racha, remontada,
  expulsión, minuto, posición). Nunca un dato de color inventado: eso rompe la
  credibilidad de toda la serie.
- **Tabla con validación.** La de la Liga Profesional marcaba 16 partidos
  jugados en la fecha 10 (2026-09-19). Si la tabla no es coherente con la
  fecha, el panel no se muestra.
- Vestuario por país; falta el de Francia (boina y bufanda).
- Cada liga tiene su música, elegida por Valentín.

## Modo TDD

Apagado: no hay suite en `tools/`. Verificación por corrida real contra
Promiedos, comparando contra lo que se publicó a mano el 19/09.

## Tareas

- [x] **T1** `datos-futbol.mjs`: lee una liga de Promiedos y devuelve JSON con
  la fecha jugada (partidos, goles por equipo, expulsiones), la tabla y los
  goleadores. Incluye el fixture con horarios para saber cuándo terminó.
- [x] **T2** Líneas automáticas: patrones (remontada, goleada, 0-0, expulsión,
  racha cortada, invicto, último que gana) que arman `stat` y `dato` desde los
  datos, y línea neutra cuando no hay patrón.
- [x] **T3** El globo de texto del robot en `futbol-fecha.html`, con la boca
  sincronizada.
- [x] **T4** `hacer-fecha.mjs --liga=<x>`: junta todo, renderiza, mezcla el
  audio y entrega el mp4 y el texto en `Redes/TikTok`.
- [x] **T5** Programación en Windows: una tarea que consulta el fixture y
  dispara T4 cuando corresponde.
- [x] **T6** Repaso humano: un archivo de texto por video donde Valentín puede
  cambiar una línea y re-renderizar.

## Progreso y evidencia

- **T1 hecho.** `tools/video-factory/datos-futbol.mjs`. Verificado contra
  partidos conocidos: Instituto 3-1 Talleres (incluye el gol en contra de
  Unsain y la roja a Álvarez), Everton 1-0 Ipswich (roja a Fatawu), Man City
  5-3 Sunderland (triplete de Brobbey) y Brighton 3-0 Arsenal.
  Corridas: premier 3/3, argentina 5/5 y bundesliga 1/1 partidos con los goles
  cuadrando contra el marcador, y tabla coherente en las tres.
  - Tipos de evento de Promiedos: 1 gol, 2 gol en contra, 4 amarilla,
    5 y 6 roja, 9 anulado, 15 cambio.
  - El equipo de cada evento sale de DOS señales: `row-reverse` en el estilo
    (goles y cambios) o el nombre antes del ícono (tarjetas).
  - Cada partido trae `coherente`: si los goles no dan el marcador, el video
    lo saltea en vez de publicar una placa con un gol de menos.
  - Pendiente menor: el número de fecha del torneo a veces sale corrido (la
    Bundesliga del 20/09 salió como fecha 4). El día siempre salió bien.

- **T2 hecho.** `tools/video-factory/lineas-futbol.mjs`. Nueve patrones, en
  orden de prioridad: goleada, remontada, gol sobre la hora, 0 a 0, expulsión,
  tuvo la pelota y perdió, gol en contra, gol anulado y doblete. Si no aplica
  ninguno, sale la línea neutra. Devuelve `stat`, `dato` y `globo`.
  Probado contra las fechas reales del 19 y 20/09 (argentina y premier):
  las 8 placas salieron con frases correctas.
  - Corregido en la prueba: el que hace un triplete y pierde no "se lo lleva
    de la mano" (Brobbey, 5-3); la remontada dice desde cuándo perdía y en
    cuántos minutos la dio vuelta; la expulsión nombra al equipo; y el 0 a 0
    gana sobre la roja, porque es lo que define el partido.

- **T3 hecho.** El globo vive arriba del robot (`#globo` en
  `futbol-fecha.html`), con la colita apuntando a la cabeza, y aparece y se va
  con la boca: la voz y la boca usan la misma ventana de tiempo, así que ya no
  mueve la boca sin decir nada. El texto sale del `globo` de cada partido, y
  si falta usa el dato duro. Probado en argentina, premier y serie A.

- **T4 hecho.** `hacer-fecha.mjs --liga=<x>`. Corrida completa el 20/09 con la
  Premier: salió `premier-20-09-tiktok-1080x1920.mp4` (30,4 s, 912 cuadros) y
  su texto, sin tocar nada a mano. Baja los escudos que falten, descarta los
  partidos con datos incompletos y anota la fecha en `publicados.json`.
  - La pieza lee `datos-auto.js` con `?auto=1`; sin eso usa las ligas
    cargadas a mano.
  - Los videos automáticos salen SIN música (solo efectos): Valentín elige el
    audio en TikTok al subir, que es lo que empuja el algoritmo.
- **T5 hecho.** `programar-dia.mjs` (planificador, una vez por día) y
  `verificar-y-hacer.mjs` (revisión por liga). El planificador mira los
  partidos de hoy de las 6 ligas y agenda una revisión DOS HORAS después del
  inicio del último; la revisión confirma que estén todos en "Final" y, si
  falta alguno, reintenta cada 15 minutos hasta 8 veces.
  - Se eligió así, y no "una hora después del final", porque Valentín apaga la
    máquina al terminar la última fecha.
  - Simulación del 20/09: premier 13:48 (ya habían terminado), bundesliga
    16:30, seriea y ligue1 17:45, laliga 18:00, argentina 23:30.
  - Falta instalar la tarea diaria en Windows (el comando lo imprime el
    propio planificador).

- **Avisos.** `avisar.mjs`: cada paso deja línea en `automatico.log` y muestra
  el globito de Windows (NotifyIcon; en esta máquina no hay `msg.exe` ni
  BurntToast). Avisa cuando planifica, cuando empieza a armar el video,
  cuando queda listo y si falla. Si el aviso falla, no frena el render.
- **Instalado en Windows el 20/09:** tarea diaria "Vexter planificador" a las
  09:00, más las seis "Vexter fútbol <liga>" que crea el planificador.

- **Tablero.** `estado.mjs`: cada paso escribe en `estado.json` (agendado,
  esperando, armando, listo, falló) y se arma `estado.html`, que se refresca
  solo cada 30 segundos. `node estado.mjs` lo muestra también en la terminal,
  y con `--abrir` lo abre en el navegador.

- **Bug importante, encontrado por Valentín el 20/09 y arreglado.** El lector
  entendía solo dos estados, "Final" y "por jugar": un partido EN JUEGO no
  entraba en ninguno, así que el sistema creía que la fecha había terminado y
  armaba el video de menos. Pasó con la Premier, con Fulham-Man Utd jugando.
  - Ahora se detecta el estado "En juego" (minuto corriendo, entretiempo,
    suspendido, penales).
  - `hacer-fecha.mjs` NO arma el video si queda algún partido sin terminar,
    aunque lo llame otro programa. Con `--forzar` se saltea a propósito.
  - El planificador, si encuentra partidos en juego, vuelve a revisar en 45
    minutos en vez de dar la fecha por cerrada.
  - Al arreglarlo aparecieron partidos que antes no se veían: LaLiga pasó de
    3 a 5 partidos del día, Serie A de 4 a 5 y Bundesliga de 2 a 3.
  - El video de la Premier del 20/09 quedó incompleto; se sacó del registro
    para que se rehaga solo cuando termine la fecha.

- **T6 hecho.** Junto a cada video queda `lineas-<liga>.txt`, con las tres
  frases de cada partido en texto plano y las instrucciones arriba. Se edita,
  se guarda y se corre `node rehacer.mjs --liga=<x> --dia=<DD-MM>`: pisa solo
  las frases (los datos del partido siguen siendo los de Promiedos) y vuelve
  a renderizar. Lo que va entre *asteriscos* sale resaltado.
- **Entrega ordenada.** Cada día su carpeta: `Redes/TikTok/<DD-MM>/`.

- **Tablero con botones (20/09).** `tablero.mjs` levanta un servidor propio en
  `localhost:4545`: una página no puede ejecutar comandos, un servidor sí.
  Muestra cada liga como tarjeta con los cuatro pasos (agendado → esperando →
  armando → listo) y tiene tres botones: "Planificar el día", "Revisar ahora"
  y "Hacer igual" (forzado). Se refresca sola cada 10 segundos.
  - Arranca solo al iniciar sesión, con un `.bat` en la carpeta de Inicio de
    Windows: las tareas `onlogon` de schtasks piden permisos de
    administrador. Ese mismo `.bat` corre el planificador, así que si
    Valentín prende la máquina después de las 09:00 igual queda planificado.
  - El acceso directo del escritorio ahora apunta a `http://localhost:4545/`.
