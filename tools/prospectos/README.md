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
