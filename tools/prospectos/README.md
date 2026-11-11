# Prospectos

Arma un CSV de negocios de Córdoba desde Google Maps, para la salida en frío
por WhatsApp.

## Por qué la API y no scraping

Scrapear Google Maps es la peor de las dos opciones, y no principalmente por
los términos de servicio (que los viola):

- Maps es JavaScript puro: hace falta manejar un navegador de verdad.
- Google detecta y bloquea: captchas y datos a medias.
- El DOM cambia sin aviso y el scraper se rompe un martes cualquiera.
- Y encima devuelve **peores** datos que la API, que los da estructurados.

Más trabajo, más frágil, ilegal, y resultado inferior. No hay un solo ángulo
por donde convenga.

## Qué cuesta

Nada, para este volumen.

| | |
|---|---|
| Text Search Enterprise | USD 35 por cada 1.000 llamadas |
| **Gratis por mes** | **5.000 llamadas, por SKU** |
| Una corrida completa | ~80 a 240 llamadas |

El SKU lo decide la **máscara de campos**, no la cantidad de resultados.
`nationalPhoneNumber` y `websiteUri` son Enterprise; `displayName` y
`formattedAddress` serían Pro. Pedir `rating` o reseñas encarece todavía más y
no aporta nada para prospectar: por eso no están en la máscara.

## Cómo sacar la API key

1. `console.cloud.google.com`, con el **mismo proyecto que ya usa Vertex AI**
   (así no hay que pelear otra vez con la facturación).
2. APIs y servicios → Biblioteca → habilitar **Places API (New)**.
3. Credenciales → Crear credenciales → Clave de API.
4. **Restringí la clave** a la Places API. Sin restricción, si se filtra, la
   usa cualquiera y la factura llega igual.
5. Al `.env` de la raíz: `GOOGLE_PLACES_API_KEY=...`

## Los dos pasos

**Google Maps publica casi siempre el FIJO del local.** El WhatsApp está en la
web del negocio, en el botón flotante de la esquina. Por eso hay dos scripts:

```bash
node buscar-negocios.mjs     # 1. la lista desde Places
node buscar-whatsapp.mjs     # 2. entra a cada web y busca el WhatsApp
```

Medido el 2026-09-08 sobre 1.790 negocios de Córdoba: **237 tenían celular en
Maps y aparecieron 174 más en las webs.** El segundo paso casi duplica los
contactos útiles.

El segundo marca la confianza: `movil` y `web-alta` salen de un enlace de
WhatsApp real; **`web-media` sale de un número suelto cerca de la palabra
"WhatsApp" y hay que verificarlo a ojo.** Los que fallan quedan anotados con el
motivo (`web-HTTP 403`, `web-timeout`), como pasó a mano en la ronda 1.

Esto **no es scraping de Google**: es leer el botón de contacto que el propio
negocio publicó para que lo contacten.

## Uso

```bash
node buscar-negocios.mjs
node buscar-negocios.mjs --rubros="gimnasio,veterinaria" --zonas="Nueva Cordoba"
node buscar-negocios.mjs --max-paginas=1 --radio=15000
```

Salida en `salida/prospectos-AAAA-MM-DD.csv` (ignorado por git: son datos de
contacto, no código).

## Lo que hay que saber para usarlo bien

- **Cada consulta devuelve 60 resultados como techo** (20 por página, 3
  páginas). Por eso se parte por rubro y por barrio: multiplica la cobertura
  sin pagar más.
- **El teléfono no dice si hay WhatsApp.** El script marca `movil` o `fijo`
  mirando si el número internacional lleva el 9 después del +54. Los fijos
  casi nunca tienen WhatsApp: en la ronda 1 se perdió un mensaje así.
- La columna `whatsapp` ya viene como `wa.me/549...`, lista para abrir.
- Se deduplica por `place.id`, así que el mismo negocio no aparece dos veces
  aunque caiga en varias búsquedas.

## Y lo más importante, que no es técnico

**Tener 500 contactos no sirve si el mensaje no funciona.** El orden es
validar primero y escalar después: la ronda 1 fueron 7 mensajes y contestaron
2, y recién con ese dato tuvo sentido juntar más.

El umbral está fijado: **2 respuestas de 20 = hay negocio. 0 de 20 = la oferta
está mal, y no se arregla construyendo otra función.**

## La ronda diaria por mail

`ronda-diaria.mjs` hace sola la salida en frío por mail: **una ciudad por día,
10 negocios**, y vuelve a empezar. La rotación está en `ciudades.mjs` (Córdoba,
Buenos Aires, Tucumán, Rosario... y después Montevideo, Asunción, Santiago).

```bash
node ronda-diaria.mjs --simular     # busca y redacta, no toca Gmail ni el registro
node ronda-diaria.mjs               # deja 10 BORRADORES en Gmail
node ronda-diaria.mjs --enviar      # los manda directo
node ronda-diaria.mjs --ciudad="Rosario" --cantidad=5 --rubros="inmobiliaria"
node --test lib-ronda.test.mjs      # tests
```

Qué hace con cada negocio, en orden:

1. Lo busca con la Places API (unas 12 llamadas por ronda).
2. Lo descarta si no tiene web propia (Instagram no cuenta), si es una
   institución grande, o si ya se le escribió (por id, por nombre o por dominio).
3. Entra a su web. Si ya tiene **turnos online o un chatbot** (Calendly,
   Doctoralia, Cliengo, Tidio...), lo descarta: ya resolvió lo que vendemos.
4. Saca el mail de la web o de `/contacto`, y verifica que sea del negocio:
   algo del nombre tiene que aparecer en el dominio o en el mail.
5. Redacta el mail con la demo del rubro y lo deja en Gmail.

Medido el 2026-11-11 en Córdoba: de 183 negocios, 109 no tenían web y 47 tenían
solo una red social. Con 12 llamadas salieron las 10.

### Los datos viven fuera del repo

En `~/vexter-prospectos/`:

- `estado.json`: a quién se le escribió y qué ciudad toca. **No borrarlo**: es
  lo que evita escribirle dos veces a alguien.
- `bajas.txt`: un mail por línea (o `@dominio.com` para todo el dominio). Cuando alguien contesta "no", va acá y no se
  le escribe nunca más.
- `rondas/`: un informe por día con los mails y por qué se descartó al resto.
- `.gmail-token.json`: el permiso de Gmail.

Antes estaban en `salida/`, dentro del repo, y se perdieron al volver a clonar:
por eso hoy no se puede saber a quién se le escribió en septiembre.

### Gmail: se configura una sola vez

1. En `console.cloud.google.com`, mismo proyecto de siempre: habilitar la
   **Gmail API**.
2. Pantalla de consentimiento de OAuth: tipo externo, agregarte como usuario de
   prueba, y después **Publicar la app**. En modo "Prueba", Google vence el
   token a los 7 días y la ronda deja de andar sola.
3. Credenciales → ID de cliente de OAuth → tipo **App de escritorio**.
4. Al `.env` de la raíz: `GMAIL_CLIENT_ID=...` y `GMAIL_CLIENT_SECRET=...`
5. `node autorizar-gmail.mjs` y entrar con la cuenta que manda los mails.

El permiso pedido es `gmail.compose`: borradores y envíos, **sin poder leer la
casilla**.

### Antes de pasar a --enviar

Primero una o dos semanas en borradores, leyendo cada mail antes de mandarlo.
Si a Gmail le llegan reportes de spam, dejan de entregarse **todos** tus mails,
también los de clientes. 10 por día está bien; no subirlo de golpe.
