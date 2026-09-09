# Registro de decisiones — Vexter IA

> **Crece con cada decisión nueva.** Salió de la sección «9. Registro de
> decisiones» de `AGENTS.md`, donde ya pesaba el 15% del archivo.
> El código referencia decisiones **por letra** (`decisión G`, `decisión A1`,
> `decisión D`…): las letras **no se renombran ni se reordenan**.
> Los `§N` que aparecen abajo son secciones de `AGENTS.md`, que no se renumeran.
> El estado del código está en `docs/estado.md`; las reglas permanentes, en
> `AGENTS.md`.

---

## 9. Registro de decisiones

| Fecha | Decisión | Motivo |
|---|---|---|
| 2026-09-08 | **T — El bot ANOTA el pedido, no reserva el turno** | Desambiguar "agendar" era clave: anotar el pedido no le exige nada al cliente y se instala en un día; reservar en el calendario exige conectar la agenda de cada negocio y resolver choques y rechazos. Y el argumento que decidió: **un odontólogo no te da acceso a su agenda el primer día**, te dice "mandame el pedido que yo confirmo". La versión con calendario queda como upgrade vendible para el cliente que ya confía, no para el primero. |
| 2026-09-08 | **S — Tabla `pedidos` propia, no reusar `leads`** | `leads` tiene `rubro`, `volumen_consultas`, `tiene_web` y `scoring`, los cuatro NOT NULL, que son las preguntas del bot calificador de Vexter. Un paciente que pide una limpieza no tiene volumen de consultas: meterlo ahí obligaba a inventar relleno o a aflojar cuatro validaciones que protegen datos reales. Compartir tabla era compartir la forma equivocada para ahorrarse una migración aditiva. |
| 2026-09-08 | **R — Cada conversación registra su origen (`conversations.origen`)** | Sin esto, una charla llegada de un anuncio pagado y una espontánea son la misma fila, y pagar publicidad es gastar a ciegas. El widget lo calcula una vez al cargar (`utm_source` → dominio del referrer → `directo`) y el core lo graba **solo en el INSERT**: interesa el origen que la trajo, no por dónde volvió. El campo es opcional y con `.catch(undefined)`: **un dato de medición nunca puede tumbar una charla con un cliente**. |
| 2026-09-08 | **Q — La lista de prospectos sale de la Places API, no de scrapear Maps** | Scrapear es peor por los cuatro lados: Maps es JS puro y necesita navegador, Google detecta y bloquea, el DOM cambia sin aviso, y encima devuelve datos peores que la API. Con 5.000 llamadas gratis por mes y ~190 por corrida, sale cero. **Segundo paso obligatorio: entrar a la web de cada negocio a buscar el WhatsApp**, porque Maps publica casi siempre el fijo (medido: 237 celulares sobre 1.790 negocios, y aparecieron 174 más en las webs). |
| 2026-09-07 | **P — El registro de video captura a 30 fps REALES** | La primera versión capturaba 15 y le pedía a ffmpeg `-r 30`, que **duplica cuadros**: el archivo declaraba 30 y el movimiento iba a 15. Lo detectó Valentín mirando el video, porque en los metadatos no se nota. Duplica el tiempo de render y vale la pena. **Corolario: para juzgar fluidez hay que mirar el video, no las propiedades del archivo.** |
| 2026-09-07 | **O — La fábrica de videos vive versionada en el repo** | Los HTML de los 7 primeros videos se perdieron por vivir en una carpeta temporal: quedaron los mp4 y no se podía corregir ni un precio. Cada pieza congela su animación en `?t=`, así cada cuadro es determinista y el mismo comando da el mismo video dentro de un año. **El mp4 es descartable; el HTML no.** |
| 2026-09-03 | **J — La agenda del sitio propio va con Cal.com, no con Google Calendar API** | Cal.com resuelve disponibilidad, zona horaria, recordatorios y reprogramación sin una línea de código nuestra. El OAuth de Google son días de plomería para el mismo resultado visible. La tool `agendar_llamada` igual captura el lead y devuelve el link, así que la interfaz ya está lista para que Calendar entre en la v2 sin tocar los sitios. |
| 2026-09-03 | **K — Tools por tenant (`tenants.enabledTools`), gateadas por lista vacía** | Es la forma de estrenar el nivel 3 sin tocar a los 3 demos: con la lista vacía el core toma exactamente el camino de siempre. Riesgo cero para lo que ya está en producción. |
| 2026-09-03 | **L — El camino con tools NO usa `streamWithFallback` ni streaming** | `streamWithFallback` detecta un modelo caído leyendo el primer fragmento de TEXTO, y con tools el primero puede ser una llamada a función. Forzarlo ahí regresionaría a los 3 tenants que hoy dependen de esa lógica. Se usa `generateText` + `stopWhen`: el calificador responde 2 a 4 oraciones, esperar ~1s no se nota. Streaming con tools queda para la v2. |
| 2026-09-03 | **M — `tenants.model`: override de modelo por tenant** | Medido en el banco de pruebas: `gemini-2.5-flash-lite` NO llama las tools de forma confiable (alucinaba el link de reserva y devolvía texto incoherente). Y la cadena de respaldo no lo salva, porque el lite no falla: contesta igual, solo que mal. Es el primer caso concreto que justifica modelo-por-tenant, que la decisión E había descartado por no tenerlo. Cuesta USD 3,34 cada mil conversaciones contra 0,74, y para el bot que consigue clientes eso es nada. |
| 2026-09-03 | **N — El sitio propio se construye sobre una idea, no sobre una plantilla** | "EL TURNO DE LA NOCHE": la página arranca de noche con las consultas sin responder y amanece con el scroll. La transición ES el argumento de venta, no decoración. Se hace con `@property` (registrar los colores como `<color>` es lo que permite que interpolen) + `animation-timeline: scroll(root)`, sin una línea de JavaScript. Nada de tarjetas con iconito, pasos numerados ni testimonios: eso se huele a plantilla de IA y mata la credibilidad del producto que estamos vendiendo. |
| 2026-09-02 | La IA es el producto, la web el vehículo | MRR > proyecto. Margen >95%, valor medible, barrera de salida. |
| 2026-09-02 | Astro sobre React para sitios de cliente | Contenido estático → SEO y citabilidad en buscadores de IA. |
| 2026-09-02 | Backend único multi-tenant | Escalabilidad de mantenimiento (A1). |
| 2026-09-02 | Gemini 2.5 Flash como default, detrás de interfaz propia | Mejor relación costo/calidad; los precios cambian (§4). |
| 2026-09-02 | **F — Core desplegado en Vercel como servidor Node nativo**, no como función con adaptador | `src/server.ts` ya estaba escrito para esto (lee PORT, tolera que no haya .env). Se probó primero con `api/index.ts` + `hono/vercel` + rewrites y fue peor: más piezas, más superficie de error. `vercel.json` quedó en una línea. |
| 2026-09-02 | **H — Cada demo prueba una CAPACIDAD distinta del producto**, no tres skins de lo mismo | Si las tres contestan preguntas frecuentes, el prospecto ve tres veces la misma función. Así el argumento se acumula: el consultorio contesta con datos y agenda, el gimnasio razona sobre opciones y recomienda, la inmobiliaria filtra sobre inventario sin alucinar. El que ve las tres entiende que es un sistema, no un contestador. |
| 2026-09-02 | **I — Escribir y MEDIR el prompt antes de diseñar el sitio** | La capacidad del bot define el concepto de la demo. Si el modelo no puede hacerlo, el diseño entero cambia. Con `pnpm probar:prompt` eso se sabe en dos minutos en vez de después de construir la web. Se usó en las demos 2 y 3, y por eso salieron mucho más rápido que la 1. |
| 2026-09-02 | **G — El mapa va con Maps Embed API, no con Maps JavaScript API** | La Embed es **gratis e ilimitada**; la JS sale ~$7 cada 1.000 cargas y no aporta nada acá. La dirección sale del tenant, así que un cliente nuevo no requiere copiar un iframe a mano (misma lógica que A1). La key de Maps SÍ va en el HTML: se protege con **restricción por referrer HTTP**, no es el caso de A5. |
| 2026-09-03 | **G (impl) — El componente `MapEmbed` arranca sin key** | El embed clásico (`maps.google.com/maps?q=…&output=embed`) muestra el pin sin API key ni billing. `PUBLIC_MAPS_KEY` lo sube a la Embed API oficial sin tocar los sitios. Así quedó live sin bloquear en la creación de la key. |
| 2026-09-02 | **E — `gemini-2.5-flash-lite` como modelo PRIMARIO** (flash pasa a respaldo) | Medido con las preguntas reales del consultorio: **1.4s vs 3.2s** y **3x más barato**. Y la calidad no bajó — al contrario: el lite fue más conciso y cerró ofreciendo **agendar un turno** en vez de un "¿algo más?" tibio. El turno es la métrica que le vendés al cliente. Mejor producto Y mejor negocio. |
| 2026-09-02 | **D — Migrar de la Gemini API (AI Studio) a Vertex AI** (`@ai-sdk/google-vertex`) | AI Studio en Argentina exige prepago con tarjeta antes de tocar los $10/mes de crédito gratis. Vertex consume ese crédito directo (probado: $0.88 bonificados). Bonus: recupera `gemini-2.5-flash`/`lite`, 5x más barato que 3.x. Costo: auth por service account. Tocó 1 archivo (A6 se pagó sola). |
| 2026-09-02 | 3 rubros: salud/estética, fitness/academias, inmobiliaria/hogar | Cumplen las 4 condiciones (§6). |
| 2026-09-02 | Demos etiquetadas como demos, sin testimonios falsos | La honestidad convierte mejor y no es frágil (§7). |
| 2026-09-02 | SDD selectivo, no para todo | Ver §10. |
| 2026-09-02 | Stack confirmado (Hono, AI SDK, Neon+pgvector, Drizzle, Upstash, Vercel) | Ver §3, cada pieza con su motivo. |
| 2026-09-02 | Vercel AI SDK como implementación de A6 | La abstracción de proveedor ya existe y está mantenida; no reinventarla. |
| 2026-09-02 | Neon sobre Supabase | Menos superficie ahora. Auth se decide en Fase 3, cuando exista el panel. |
| 2026-09-02 | Rate limiting es obligatorio, con Upstash (free tier alcanza) | Protege el gasto Y la disponibilidad de la demo durante la campaña. |
| 2026-09-02 | Linkear billing de Google Cloud para las demos | Activa el crédito del Developer Program. Ver decisión D: el crédito solo sirve vía Vertex, no vía AI Studio en prepago. |
| 2026-09-02 | Embeddings con `text-embedding-005` a 768 dims (Vertex) | Modelo nativo de Vertex, 768 por defecto → coincide con el schema. RAG aún no en producción, sin deuda de reindexado. |
| 2026-09-02 | Core construido: 3 paquetes, typecheck en verde, endpoints probados | Fase 1 en marcha. Ver `docs/estado.md`. |
| 2026-09-02 | Modelo `gemini-3.6-flash` (revertido) → ver decisión D: al pasar a Vertex se volvió a `gemini-2.5-flash`, 5x más barato | El cierre de 2.5 era de AI Studio, no de Vertex. |
| 2026-09-02 | `thinkingBudget: 0` en `providerOptions.vertex` | Apaga el razonamiento. Medido: –68% de costo por mensaje, misma calidad. Un bot de FAQ no lo necesita. (Antes era `thinkingLevel: 'minimal'` en la key `google`.) |
| 2026-09-02 | **Core verificado de punta a punta contra servicios reales** | Neon, Upstash y Gemini funcionando. Ver `docs/estado.md`. |
| 2026-09-02 | Widget en vanilla + Shadow DOM, build IIFE | 14.4 KB / 5.0 KB gzip. Aislamiento total del CSS del sitio anfitrión. Ver `docs/estado.md`. |
| 2026-09-02 | **F — El chat tiene que tener protagonismo en la web del cliente**, no ser una burbuja en la esquina | La demo existe para vender el asistente (§1). Se agregaron al widget: `data-teaser`, `data-open`, y una API (`window.VexterChat` + `[data-vexter-ask]`) para poner preguntas clickeables dentro del contenido. Opt-in, no cambia el comportamiento por defecto. |
| 2026-09-02 | **Demo odonto: nada del ángulo "miedo al dentista"** | Feedback del usuario: quedaba raro para un negocio, y "enumeración + 3 cards" es patrón de IA. Se reescribió en tono profesional (transparencia de precios, mismos profesionales) y layout editorial sin pasos numerados. |
| 2026-09-02 | Demo odonto sin barra de "Demostración" arriba | Feedback del usuario. El aviso de demo queda en el pie, más visible que antes (§7 se cumple: sigue declarado). |
| 2026-09-02 | Cadena de modelos con respaldo automático | Google devuelve 503 por saturación. Sin respaldo, la demo queda muerta durante la campaña paga. |
| 2026-09-02 | Camino crítico paralelizado: 6 round trips → 2 tandas | El core pasó de ~3s a ~600ms antes de llamar al modelo. |
| 2026-09-02 | `maxRetries: 0` + cadena de 3 modelos | Reintentar el mismo modelo no sirve ante cuota agotada. En Vertex la cadena usa ids versionados/GA (estables), no alias `-latest`. |
| 2026-09-02 | Herramienta `pnpm check:gemini` | Ahora prueba Vertex: valida el auth del service account, el crédito y qué modelos responden. Vive en `apps/core/scripts/` (necesita el SDK). |

### Pendientes de decidir
- [x] ~~Stack de backend, base de datos y hosting~~ → resuelto, ver §3
- [ ] Dominio definitivo (vexteria.com vs. alternativa)
- [x] ~~Proveedor de embeddings~~ → `text-embedding-005` (Vertex), 768 dims por defecto.
- [ ] Auth del panel de métricas (se decide en Fase 3)
- [x] Verificar términos de privacidad de datos de **Vertex AI** (2026-09-03) — no entrena con los prompts; guarda hasta 30 días para abuse monitoring en `us-central1`; hay opt-out por formulario. No cambia nada para las demos ni el arranque. Detalle y qué hacer antes del cliente 1 en §3.
- [ ] **Rotar la clave del service account `vexteria-core`** antes del cliente 1 — la private key actual pasó por un chat durante el setup. Consola → Cuentas de servicio → Claves → borrar la vieja, crear una nueva sin sacarla de la máquina.
