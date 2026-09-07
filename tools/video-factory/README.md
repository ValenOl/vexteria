# Fábrica de videos

Piezas de marketing en video, hechas con HTML y renderizadas cuadro por cuadro.

## Por qué existe

Los siete videos de septiembre de 2026 se hicieron con este método, pero los
HTML vivían en una carpeta temporal y se perdieron. Quedaron solo los `.mp4`.
Resultado: no se puede corregir un precio, cambiar una palabra ni sacar otro
formato sin rehacer todo desde cero.

**Por eso la fábrica vive acá, versionada.** El `.mp4` es descartable; el HTML
no.

## Cómo funciona

Cada pieza es un `.html` que **congela su propia animación** en el instante que
le pidas por query string:

    el-turno.html?t=4.5&f=story

Todas las animaciones están declaradas `paused` con un delay negativo:

```css
.an {
  animation: entra .72s ... both paused;
  animation-delay: calc(var(--start) - var(--t));
}
```

Con `--t: 4.5s`, el navegador dibuja exactamente ese momento. Entonces cada
cuadro es **determinista**: el mismo comando corrido dentro de un año da el
mismo video. No hay que grabar la pantalla ni sincronizar nada a mano.

`render.mjs` recorre los cuadros, saca un screenshot de cada uno con Chrome y
los pega con ffmpeg.

## Uso

```bash
node render.mjs --html=el-turno.html --f=story          # 1080x1920
node render.mjs --html=el-turno.html --f=feed           # 1080x1350
node render.mjs --html=el-turno.html --f=feed --dur=8 --jobs=6
```

**No bajes de 30 fps.** El default es 30 y es real: se capturan 30 cuadros por
segundo. La primera versión capturaba 15 y le pedía a ffmpeg `-r 30`, que
**duplica cuadros**: el archivo declara 30 y el movimiento sigue siendo de 15.
Los fundidos se ven a tirones y en las propiedades del archivo no se nota. Se
detecta mirando el video, no leyendo los metadatos.

A 30 fps son ~1,15 s por cuadro, o sea unos 12 minutos por formato para una
pieza de 20 segundos. Vale la pena.

Salida en `salida/`. Los cuadros intermedios quedan en `.frames/`, ambos
ignorados por git.

## Requisitos, y las trampas

- **Chrome de Windows**, no uno de WSL. En WSL solo hay DejaVu y Ubuntu: las
  piezas usan Instrument Serif e Inter Tight y salen con tipografía de
  reemplazo. Ruta fija en `render.mjs`.
- **ffmpeg en `~/.local/bin`**. Se instaló con el binario estático de
  johnvansickle.com porque `sudo apt install` no corre desde Claude Code
  (`sudo` pide una terminal real y no la tiene).
- `--virtual-time-budget=5000` en cada captura: sin eso el screenshot puede
  salir antes de que bajen las fuentes de Google.
- Las rutas que recibe Chrome son **de Windows** (`C:\...`), las de ffmpeg son
  de WSL. `render.mjs` traduce con `wslpath`.

## Los dos formatos

| | Medida | Para |
|---|---|---|
| `story` | 1080x1920 | Stories y reels |
| `feed`  | 1080x1350 | Publicación en el feed |

**No se recorta el story para hacer el feed.** Se re-renderiza: el contenido
queda del mismo tamaño y lo que se comprime es el aire. Recortar borra
contenido, y en la prueba del 2026-09-07 se comía el remate del video.

`story` además reserva **200px arriba y 250px abajo** (`--alto-arriba`,
`--alto-abajo`): son las zonas que tapa la interfaz de Instagram con el nombre
de usuario y el "Enviar mensaje". Sin ese margen, el `vexter.com.ar` del cierre
queda debajo de la barra y no lo lee nadie.

## Regla de contenido

**Ninguna pieza puede prometer algo que el producto no hace.** Hoy el
asistente responde consultas y **toma el pedido de turno con nombre y
teléfono, para que el negocio confirme**. No agenda ni reserva. Cualquier
pieza que diga "turno agendado" o "te reservo el turno" está mintiendo hasta
que exista la herramienta de agenda.

Es el mismo criterio que se aplicó al mensaje de WhatsApp, a la sección de
precios del sitio y al prompt de la demo de odontología.
