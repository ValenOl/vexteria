# AGENTS.md — Vexter IA

> **Fuente de verdad viva del proyecto.** Todo agente (y humano) que trabaje acá lee este archivo primero y lo actualiza al terminar.
> Última actualización: **2026-09-17** · Estado: **TODO EN PRODUCCIÓN**: core con tool calling, 3 demos y vexter.com.ar. Sin bloqueantes técnicos y sin pendientes de sitio: lo que queda es comercial.
> https://vexter.com.ar · https://vexteria-core.vercel.app · Los 4 tenants corren `gemini-2.5-flash`. El default del env (`VEXTER_MODEL`) sigue siendo `gemini-2.5-flash-lite`, con `gemini-2.5-flash` de respaldo. Detalle en `docs/estado.md`.

## Quién lleva esto

**Valentín** — mail `valenolivero94@gmail.com`, GitHub `ValenOl`, cuenta de Vercel
`valenolivero94-gmailcom's projects` (team `team_8KM8xHqvwYeQ6rgrTkA7OLed`, Hobby).
Arranca solo.

---

## 🌅 ARRANCÁ ACÁ — próxima sesión

> Se mudó a `docs/estado.md`, al principio del archivo: cambia en cada sesión y
> no tiene por qué cargarse acá. Ahí está qué hay en producción, la trampa del
> deploy, lo que sigue en orden, cómo levantar todo en local y qué mirar cuando
> algo falla.

---

## 1. Qué es esto

**Vexter IA** vende **asistentes de IA para negocios chicos y medianos**: chatbots que responden consultas, cotizan y toman el pedido de turno 24/7 (ver §3b: el bot toma el pedido, el negocio lo confirma).

### La regla que define todo el negocio

> **La página web NO es el producto. Es el caballo de Troya.**
> El producto es el asistente de IA, y se cobra por **suscripción mensual (MRR)**.

**Por qué:** vender webs es negocio de proyecto — cobrás una vez y volvés a cero. El asistente es recurrente, su valor es medible en números (consultas resueltas, turnos agendados), tiene barrera de salida alta y margen >95% sobre costo de API.

**Corolario operativo:** el widget de chat debe poder venderse **solo**, a negocios que ya tienen web. Ese es el mercado más grande.

---

## 2. Decisiones de arquitectura (INNEGOCIABLES)

Estas no se discuten sin una decisión explícita registrada en la sección 9.

| # | Decisión | Por qué |
|---|---|---|
| **A1** | **Un solo backend multi-tenant.** Nunca un repo/deploy por cliente. | Cliente nuevo = una fila en la tabla `tenants`. Con un repo por cliente, al cliente 8 el mantenimiento te mata. |
| **A2** | **Astro para los sitios de cliente.** No React. | Son contenido estático. Astro manda HTML puro, 0 JS por defecto → Lighthouse 100, SEO, y citabilidad en buscadores de IA (la gente ya no googlea, le pregunta a la IA). |
| **A3** | **El widget de chat es una isla interactiva** (`client:visible`), no parte del bundle. | El sitio carga instantáneo; el chat se hidrata solo cuando hace falta. |
| **A4** | **El widget también se distribuye como script embebible.** | `<script src=".../chat.js" data-tenant="slug">` — permite vender a quien ya tiene web. |
| **A5** | **La API key de Gemini vive SOLO en el servidor.** Jamás en el frontend. | Si va al cliente, en 48hs te la están usando para quemar tokens. |
| **A6** | **La capa de LLM va detrás de una interfaz propia.** No acoplar el código a Gemini. | Los precios cambian (ver §4) y los modelos también. Cambiar de proveedor debe ser cambiar una implementación. |
| **A7** | **Las 3 demos públicas son tenants reales del sistema**, no maquetas descartables. | Marketing y producto con el mismo esfuerzo. El primer cliente que paga es la 4ta fila de la tabla. |

### Diagrama del sistema

```
┌─────────────────────────────────────────┐
│  Sitio del cliente (Astro, estático)    │
│  + widget <vexter-chat> (isla)          │
│  ó script embebible en web ajena        │
└──────────────────┬──────────────────────┘
                   │ POST /chat { tenantId, msg, sessionId }
                   ▼
┌─────────────────────────────────────────┐
│  CORE VEXTER — UNO SOLO PARA TODOS      │
│  ─────────────────────────────────────  │
│  1. Auth por tenant + rate limiting     │
│  2. Circuit breaker de presupuesto      │
│  3. Carga config del tenant (BD)        │
│  4. RAG sobre base de conocimiento      │
│  5. Llamada a LLM + tool calling        │
│  6. Log de conversación + métricas      │
└──────────────────┬──────────────────────┘
                   ▼
        Gemini Flash (vía interfaz A6)
```

---

## 3. Stack

**Confirmado 2026-09-02.** TypeScript en toda la pila.

| Capa | Elección | Por qué |
|---|---|---|
| API del core | **Hono** | ~14KB, usa `Request`/`Response` estándar de la web → el mismo código corre en Vercel, Cloudflare, Node o Bun. SSE nativo para streaming. Sin lock-in de hosting. |
| Capa de LLM | **Vercel AI SDK** + `@ai-sdk/google-vertex` | **Es la implementación de A6.** Vertex y no AI Studio: en Argentina AI Studio exige prepago con tarjeta antes de tocar los créditos gratis; Vertex no (decisión D, `docs/decisiones.md`). Auth por service account, no API key. El cambio de provider tocó **1 archivo**: `apps/core/src/lib/llm.ts`. |
| Base de datos | **Neon Postgres + pgvector** | Una sola base para tenants, conversaciones, métricas Y embeddings. Escala a cero. Sin sumar un vector DB aparte. |
| ORM | **Drizzle** | Tipos que fluyen de la BD al widget. Migraciones versionadas. `tenant_id` chequeado en compilación (ver riesgo abajo). No es Prisma: se lee como SQL y se puede bajar a SQL puro. |
| Rate limit | **Upstash Redis** + `@upstash/ratelimit` | Free tier: 500K comandos/mes, sin tarjeta. A ~2 comandos por mensaje = 250K mensajes/mes gratis. Plan B: contadores en Postgres. |
| Sitios | **Astro** | Ver A2. |
| Widget | **TS vanilla + Shadow DOM**, Vite en modo librería | Shadow DOM aísla el CSS: se inyecta en webs ajenas sin romperlas ni romperse. Vanilla para quedar bajo 15KB. **Build real al 2026-09-17: 17,6 KB, arriba del presupuesto** (`apps/widget/dist/chat.js`). |
| Hosting | **Vercel** | Astro nativo, Hono como función, Neon + Upstash desde el Marketplace. |
| Monorepo | **pnpm workspaces + Turborepo** | |

> ⚠️ **Vercel Hobby es solo para proyectos NO comerciales.** Este proyecto factura → hace falta **Vercel Pro (~$20 USD/mes)**. Costo fijo, cubierto con 2 clientes de «El asistente».

> 🔐 **Riesgo crítico multi-tenant:** toda query lleva `tenant_id`. Olvidarlo no es un bug — es filtrar datos de un cliente a otro. Los tipos de Drizzle lo convierten en error de compilación.

### Estructura del repo

```
vexteria/
├─ apps/
│  ├─ core/          # API Hono — el cerebro multi-tenant
│  ├─ widget/        # embebible, Vite lib mode → chat.js
│  ├─ site/          # vexter.com.ar (Astro) + bot calificador
│  ├─ demo-gym/      # demo 2: Gimnasio Forma (Astro)
│  ├─ demo-inmo/     # demo 3: Inmobiliaria Norte (Astro)
│  └─ demo-odonto/   # demo 1: Consultorio Del Valle (Astro)
├─ packages/
│  ├─ site-kit/      # lo que comparten TODOS los sitios (4 componentes)
│  ├─ db/            # schema Drizzle + migraciones
│  └─ shared/        # tipos del contrato de chat
├─ docs/
│  ├─ estado.md     # §11 + roadmap + "arrancá acá" — lo que cambia siempre
│  ├─ decisiones.md # §9, el registro de decisiones
│  └─ marketing.md  # el playbook de §7: perfil, publicaciones, pauta
├─ AGENTS.md        # negocio, producto y reglas permanentes (§1–§7, §10)
└─ CLAUDE.md        # cómo se trabaja en este repo: entorno, verificación, commits
```

**Una sola demo al principio, no tres.** El template a `packages/site-kit` se extrae recién al construir la segunda. Abstraer antes de tener dos casos reales es adivinar.

### Esquema de datos (borrador)

```
tenants          → slug, nombre, plan, dominios permitidos,
                   system_prompt, config de tools, estado
knowledge_docs   → tenant_id, contenido, embedding vector(768)
conversations    → tenant_id, session_id, canal, inicio
messages         → conversation_id, rol, contenido, tokens_in/out, costo
usage_daily      → tenant_id, fecha, conversaciones, tokens, costo
```

`usage_daily` cumple dos funciones críticas con una sola tabla: **es el circuit breaker de §5** y **es el panel de métricas del plan Pro**.

### Cuentas y límites — por qué Vertex AI y no la Gemini API (AI Studio)

Las dos APIs sirven los mismos modelos Gemini pero con **facturación distinta**:

| | Gemini API (AI Studio) | **Vertex AI** ← se usa esta |
|---|---|---|
| Endpoint | `generativelanguage.googleapis.com` | `aiplatform.googleapis.com` |
| Auth | API key | Service account / ADC |
| En Argentina | **Exige comprar prepago con tarjeta** antes de usar NADA, incluso los créditos gratis | Los créditos del Developer Program se consumen directo, sin tarjeta |
| Free tier | ~15 RPM, se agota a los ~20 requests si el billing no propagó | Cuotas de Vertex, más holgadas; crédito real disponible |

**Qué pasó (2026-09-02):** con la Gemini API el bot tiraba `free_tier` aunque
la cuenta de facturación estaba "pagada". Crear una key en `proyecto-vexteria`
(con billing) cambió el error a `prepayment credits are depleted`: AI Studio en
prepago **no toca los $10/mes de crédito hasta que cargues saldo con tarjeta**.
El informe de facturación mostró que el mismo crédito **sí** cubría Vertex AI
($0.88 gastados, $0.88 bonificados). De ahí la migración.

**Créditos disponibles:** $10/mes (Google Developer Program / AI Pro) + un
remanente de ~$9. A ~$0.0044/conversación con `gemini-2.5-flash`, cubren miles
de conversaciones de demo. En Vertex se consumen sin fricción.

> **Privacidad de Vertex AI — verificado 2026-09-03.**
>
> Lo que dicen los términos vigentes de Google Cloud:
> - **Entrenamiento:** Google no usa los prompts ni las respuestas de Vertex AI
>   para entrenar ni afinar sus modelos. Es una cláusula contractual. (Distinto
>   del tier gratuito de la Gemini API de AI Studio.)
> - **Monitoreo de abuso:** por defecto Google guarda prompts y respuestas hasta
>   30 días, solo para detectar abuso, en la misma región del proyecto
>   (`us-central1`). No se usan para entrenar. Se puede pedir el opt-out con un
>   formulario y entonces no guarda nada.
>
> **Qué significa para el negocio, sin dramatizar:**
> - El bot NO tiene que decir nada de esto en la conversación. Ningún chatbot lo
>   hace y no hace falta.
> - La web del cliente ya está en Vercel (servidores en EE.UU.), así que el dato
>   ya salía del país antes del bot. El consultorio que usa Gmail, WhatsApp y
>   Mercado Pago ya tiene los datos de sus pacientes en el exterior. El chatbot
>   no agrega una categoría nueva de riesgo.
> - Lo estándar: la política de privacidad de la web (link en el pie) dice en
>   genérico "tratamos datos con proveedores tecnológicos, algunos fuera de la
>   Argentina". Es el mismo texto que ya necesita cualquier web con formulario
>   de contacto o analytics.
> - Ley 25.326: la transferencia a EE.UU. se cubre con consentimiento (aceptar
>   la política) más las cláusulas contractuales tipo de la AAIP. Google Cloud
>   ya entrega el DPA que cubre el lado del proveedor.
>
> **Antes del cliente 1 que paga:**
> - Que un abogado de datos arme UNA plantilla de política de privacidad. Sirve
>   para todos los clientes. No bloquea las demos ni el arranque.
> - Definir cuánto tiempo se retienen los mensajes en la base propia (Neon,
>   tabla `messages`) y ponerlo en esa plantilla.
> - Opcional, para blindar: presentar el opt-out de abuse logging de Google.
> - Como argumento de venta: "el proveedor de IA no usa los datos para entrenar
>   nada y te firmamos el anexo de datos". Es mejor que lo que ofrece el 90% de
>   las herramientas que el cliente ya usa.

## 3b. El pedido de turno

**Lo que el asistente hace, y lo que NO.** Es la regla que ordena el producto
entero y ya costó cuatro correcciones cuando se rompió:

> **El bot TOMA el pedido. El negocio lo confirma. El bot NO reserva ni agenda.**

No existe un calendario conectado, no hay disponibilidad real y no hay estado
"confirmado". Por eso `pedidos.preferencia` es **texto libre** (`"el martes a la
mañana"`) y no una fecha: **no hay turno, hay un pedido.**

Cualquier texto que diga "turno agendado", "te reservo el turno" o similar es
falso, en el sitio, en el bot, en un video o en una placa.

### Cómo funciona

| Pieza | Dónde |
|---|---|
| El tool que expone el modelo | `apps/core/src/lib/tools/tomar-pedido.ts` |
| La lógica de guardado | `apps/core/src/lib/pedidos.ts` |
| El aviso al dueño | `sendPedidoAlert` en `apps/core/src/lib/alert.ts` |
| La tabla | `pedidos` (migración `0004`) |
| A quién se avisa | `tenants.alert_email` (`null` = casilla interna) |

Captura **nombre, contacto, servicio y preferencia horaria**, más notas. Upsert
idempotente por `(tenant_id, session_id)` con el truco `xmax = 0`, igual que
`saveLead`. Si el guardado falla, el tool devuelve `pedido_registrado: false` y
le pide a la persona que llame al negocio: **nunca finge que salió bien.**

El aviso va envuelto en su propio try/catch: **que Resend esté caído no puede
romper una conversación con un cliente.** Un dato de medición o un mail jamás
tumban el chat.

### Por qué `pedidos` y no `leads`

`leads` tiene `rubro`, `volumen_consultas`, `tiene_web` y `scoring`, **los cuatro
NOT NULL**, y son las preguntas del bot calificador de Vexter. Un paciente que
pide una limpieza no tiene volumen de consultas: meterlo ahí obligaba a inventar
relleno o a aflojar cuatro validaciones que hoy protegen datos reales. Y al
revés, un pedido necesita `servicio` y `preferencia`, que `leads` no tiene.

### El costo de habilitar tools en un tenant

Dos efectos que hay que aceptar a conciencia:

1. **Se pierde el streaming.** El camino con tools de `chat.ts` usa
   `generateText`, no `streamText`. La persona ve "escribiendo" 1 a 3 segundos
   en vez de texto apareciendo. Se aceptó porque el bot de `vexteria` ya
   funcionaba así y nadie lo había notado. Arreglarlo toca la lógica de fallback
   entre modelos que está en producción.
2. **No sirve `flash-lite`**: no llama tools de forma confiable. Los tenants con
   tools van a `gemini-2.5-flash`, que cuesta ~3x, y por eso su
   `dailyCostCapUsd` está en 3,00. **Es un techo de seguridad, no un gasto**:
   cada charla cuesta ~USD 0,0013.

## 3c. Herramientas del repo (`tools/`)

Ninguna es parte del producto: son para operar el negocio. Cada una tiene su
propio README con las trampas.

| Carpeta | Para qué |
|---|---|
| `tools/video-factory/` | Piezas de video desde HTML. Congela la animación en `?t=` y renderiza cuadro por cuadro con Chrome + ffmpeg. **Existe porque los HTML de los primeros 7 videos se perdieron** al vivir en una carpeta temporal. |
| `tools/prospectos/` | Arma la lista de contactos desde **Google Places** (no scraping). Un segundo script entra a la web de cada negocio a buscar el WhatsApp, porque **Maps publica casi siempre el fijo**. |

Las dos necesitan el **Chrome de Windows** y **ffmpeg en `~/.local/bin`** (el
binario estático: `sudo apt install` no corre desde acá, pide tty).

## 4. Economía unitaria ⚠️

### Modelo en uso: `gemini-2.5-flash-lite` (default) → `gemini-2.5-flash` (fallback)

Al pasar a **Vertex AI** se recuperó `gemini-2.5-flash` y su lite: el
`"no longer available to new users"` era una restricción de **AI Studio**, no de
Vertex. Resultado: mismos modelos, **5x más baratos** que la familia 3.x.

### Precios de API (Vertex AI, tier estándar, verificados 2026-09-02)

| Modelo | Input /1M | Output /1M | Latencia medida | Rol |
|---|---|---|---|---|
| **Gemini 2.5 Flash-Lite** | **$0.10** | **$0.40** | **~1.4s** | **default** (`VEXTER_MODEL`) |
| Gemini 2.5 Flash | $0.30 | $2.50 | ~3.2s | fallback |

Son los únicos dos disponibles en `proyecto-vexteria` / `us-central1` (ver el
gotcha de disponibilidad en `docs/estado.md`).

### 💡 Thinking tokens — el hallazgo que cambió los números

Gemini 2.5 Flash razona antes de responder, y **esos tokens se cobran como
salida** ($2.50/1M, el lado caro). Un bot de FAQ no los necesita: la respuesta
ya está en el system prompt. Se apaga con `thinkingConfig: { thinkingBudget: 0 }`
en `providerOptions.vertex` (ver `apps/core/src/routes/chat.ts`). El lite ya
viene con el razonamiento apagado de fábrica.

**Medido en producción, misma pregunta y misma calidad de respuesta:**

| | tokens_in | tokens_out | costo |
|---|---|---|---|
| Sin configurar | 794 | **568** | $0.005451 |
| `thinkingLevel: 'minimal'` | 794 | **72** | **$0.001731** |

**–68% de costo por mensaje.** Aplicado en `apps/core/src/routes/chat.ts` vía `providerOptions`.

### Costo real por conversación (calculado con precios de lista, no medido)

Una conversación de ~6 turnos, con los precios de la tabla de arriba:

```
6 × (≈1.000 in × $0,30/1M  +  ≈80 out × $2,50/1M) ≈ USD 0,003
```

| | Costo mensual |
|---|---|
| 400 conversaciones | **≈ USD 1,20** |
| «El asistente» ($39/mes) | margen **≈ 97%** |

Los **USD 10 de crédito de Google alcanzan para ≈3.300 conversaciones** de demo.

### 🔜 Palancas de costo pendientes

**Medición (2026-09-03, `logTokenBreakdown` en `apps/core/src/lib/token-report.ts`,
tenant `demo-odonto-delvalle`, contra prod):**

| Turno | Input — antes del recorte | Input — después (commit `2fd2dc3`) | cacheRead |
|---|---|---|---|
| 1 (sin historial) | 794 | **702** (–12%) | 0 |
| 3 | 841 | 774 | 0 |
| 4 | ~900 | 825 | 0 |

1. **Context caching — NO está disponible hoy.** El system prompt de la demo son
   ~786 tokens y el mínimo para cachear en 2.5 es ~1.024 (Flash) o 2.048 según qué
   doc; para `flash-lite` Google ni lo documenta. El `cacheRead` fue **0 en las 5
   requests**: el cache implícito no engancha porque el prefijo no llega al piso.
   - Se **habilita solo con el upgrade a RAG** (plan Pro): ahí el prompt cruza el
     piso. Y es justo cuando hace falta (Pro = 2.000 conv/mes). El caching y el
     plan Pro van juntos, no antes.
   - Falta: mirar `implicitHitPct` sobre tráfico real (no requests seguidas como
     el test) una semana, y recién ahí decidir explícito vs implícito.
2. ~~Recortar el system prompt + el wrapper~~ ✅ **hecho 2026-09-03** (commit
   `2fd2dc3`). La guarda de `prompt.ts` pasó de ~242 a ~205 tok y absorbió la
   regla "de a uno" que estaba repetida en los 3 tenants. Los prompts de tenant:
   odonto ~544→~476, gym ~896→~740, inmo ~1.378→~1.171 tok. Ahorro del prompt
   fijo + guarda por mensaje: odonto –13%, gym –17%, inmo –15%. Verificado con
   `pnpm probar:prompt` (los 5 casos, con la guarda vía la opción `wrapAs` nueva):
   el guard aguanta, inmo no alucina, gym recomienda con números. Re-seed
   aplicado. **Efecto lateral**: inmo trimeado (~1.376 tok con guarda) sigue
   arriba del piso de caching, así que ese tenant sí podría cachear.
3. **Evaluar el modelo** cuando toque migrar (ver el aviso de retiro de `-lite` en
   §"Modelo en uso"): para FAQs de un consultorio no hace falta el grande.

### Precios de venta (LATAM, punto de partida)

Solo se vende lo que está construido y en producción. Revisado el 2026-09-05.

| Oferta | Setup | Mensual | Incluye | Estado |
|---|---|---|---|---|
| **El asistente** | $150 USD | $39/mes | Widget en la web existente, responde y deriva, 500 conv/mes | ✅ en prod |
| **¿No tenés web?** | s/precio | s/precio | Web Astro nueva con el widget adentro | ✅ en prod |
| **A medida** | s/precio | s/precio | Agenda conectada, WhatsApp, integraciones | 🔲 por proyecto |

**Un solo precio a la vista, y es el del asistente.** Es lo que se vende. Ya lo decía el prompt
desde el principio: *"lo que se vende es el asistente, no la web"*.

> ⚠️ **La web tenía precio de lista ($500) y se lo sacamos el 2026-09-05.** Motivo, palabras de
> Valentín: *"con la crisis que hay en Argentina, es imposible que la gente común o el que tenga
> un emprendimiento pague 500usd por una web"*. Tiene razón y el dato es suyo. Pero el problema
> no era solo el monto: **darle columna propia convertía en producto principal algo que siempre
> fue secundario**. Sin número de lista se puede cobrar según quién sea, que es lo que
> corresponde, y desaparece la cifra que asusta antes de que empiece la conversación.

**Las dos filas sin números no son un descuido:** anclan la comparación, capturan al que quiere
más (el mejor lead) y no comprometen a nada.

**Sobre el mensual, la cuenta que decidió dejarlo en $39** (se evaluó bajarlo a $29): la
diferencia son ~$15.400 ARS para el cliente, que no le mueve el amperímetro, contra el **26% de
la facturación** de Vexter. El que dice que no a 39 dice que no a 29: su objeción no es el
precio. Y el argumento de venta es mejor que cualquier descuento: **$60.000 ARS son dos consultas
de las que ese consultorio cobra ~$32.000. Se paga solo con dos pacientes al mes.**
Si en algún momento hay que ceder, se cede el setup, nunca el mensual: *"arrancás sin poner un
peso"* convierte mucho más que *"te hago 10 dólares"*, y en el año 1 deja casi la misma plata
($468 vs $498) pero del año 2 en adelante gana $120 por cliente por año.

**Oferta de lanzamiento:** 3 "clientes fundadores". Setup bonificado + los 3 primeros meses
por adelantado ($117), a cambio de poder publicar el caso, un testimonio a los 60 días y una
referencia. **El precio de lista no se toca:** se regala lo que es por única vez, nunca lo
recurrente, para no tener que subirle el precio al cliente más valioso dentro de un año.
El bot menciona que quedan lugares, pero **nunca da el número ni un porcentaje**: eso se
juega en la llamada.

> ⚠️ **Los planes Pro ($400 + $89) y Business ($900 + $199) se retiraron el 2026-09-05.**
> Se vendían capacidades que no existen: del RAG están la tabla `knowledge_docs`, el índice
> HNSW y `embeddingModel()`, pero **nada enchufado a `chat.ts`** (sin ingesta ni recuperación);
> y `agendar_llamada` es la herramienta de Vexter para capturar leads, no una agenda para el
> cliente. El bot los cotizaba desde su propio prompt, así que la regla "NUNCA inventes otro
> precio" no lo frenaba: no los inventaba, se los habíamos dado nosotros.
> Cuando el RAG llegue a producción, volver a mirar el margen antes de ponerle precio:
> 2.000 conv × $0,003 ≈ USD 6 de costo, y el context caching recién engancha con el prompt
> grande de RAG. Detalle en `docs/estado.md`.

### Los 3 niveles de producto

1. **Informativo** — FAQs, horarios, precios. Contexto en el prompt.
2. **Con RAG** — catálogo, PDFs, políticas. Embeddings + búsqueda vectorial.
3. **Con acciones (tool calling)** — toma el pedido de turno, consulta stock, deriva a WhatsApp con contexto.
   → **Un bot que TOMA EL PEDIDO o DERIVA vale 5x uno que solo responde.** Empezar por el 1, diseñar el core para el 3.

## 5. 🔒 Guardas de seguridad — BLOQUEANTE

> **No se prende un solo peso de publicidad hasta que TODO esto esté implementado y probado.**

Las 3 demos son públicas, sin login, y con tráfico pago apuntándoles. Es decir: un endpoint anónimo que gasta plata tuya en cada request.

- [x] **Rate limiting por IP** — `apps/core/src/lib/ratelimit.ts`, Upstash sliding window, 15 mensajes / 10 min por `tenant:ip`. Verificado en producción 2026-09-03: el pedido 16 devuelve 429.
- [x] **Límite de largo de mensaje** — `chatRequestSchema` corta en 500 (`MAX_MESSAGE_LENGTH`). Verificado: 501 caracteres → 400.
- [x] **Circuit breaker de presupuesto por tenant** — `apps/core/src/lib/usage.ts`, `checkBudget` (cap de conversaciones y de costo por día, en el seed: 300 conv / USD 1,50) + `recordUsage` con los tokens reales. Al pasarse devuelve 503. El **"avisa" por mail** (`apps/core/src/lib/alert.ts`, Resend) está deployado y **Resend ya está configurado**, así que el mail sale de verdad.
- [x] **System prompt blindado** — la guarda §5 está en el prompt de los 3 tenants. Verificado: pedirle código Python a la inmobiliaria → redirige al rubro sin escribir código.
- [ ] **Alerta de presupuesto en Google Cloud** — mail al 50% y al 80%. Config de consola en `proyecto-vexteria` → Billing → Budgets & alerts. Pendiente, lo hace Valentín.
- [x] **API key solo en servidor** (ver A5) — el service account de Vertex vive en env del core, nunca llega al cliente.

---

## 6. Los 3 rubros y las 3 demos

### Criterio de selección de rubro (las 4 condiciones)

1. Las preguntas **se repiten** (el bot resuelve el 80%)
2. La acción obvia es **agendar o cotizar** (eso es lo que vale plata)
3. **Tienen presupuesto** y ya gastan en marketing
4. **Están en Instagram** (si no, los ads no los alcanzan)

### Demos a construir

| Slug | Rubro | Demo | Consultas típicas | Acción del bot |
|---|---|---|---|---|
| `demo-odonto-delvalle` | 🦷 Salud / estética | Consultorio Odontológico Del Valle | precios, obras sociales, horarios, "¿duele?" | Toma el pedido de turno |
| `demo-gym-forma` | 🏋️ Fitness / academias | Gimnasio Forma | planes, precios, horarios de clases | Toma el pedido de clase de prueba |
| `demo-inmo-norte` | 🏠 Inmobiliaria / hogar | Inmobiliaria Norte | zonas, disponibilidad, "¿cuánto sale?" | Toma el pedido de visita / cotización |

### 🎯 Cada demo prueba una CAPACIDAD distinta (decisión H, `docs/decisiones.md`)

Si las tres contestan preguntas frecuentes, el prospecto ve tres veces la misma
función y piensa "ah, es un FAQ automático". Con capacidades distintas el
argumento **se acumula**: quien ve las tres entiende que es un sistema.

| Demo | Capacidad que demuestra | Por qué importa comercialmente |
|---|---|---|
| Consultorio | **Contesta con datos reales y toma el pedido de turno** | Es la base: reemplaza a la recepción |
| Gimnasio | **Razona sobre opciones y RECOMIENDA** | El bot vende, no informa. Y dice cuándo el plan caro NO conviene, que es lo que lo hace creíble |
| Inmobiliaria | **FILTRA sobre inventario y no inventa** | Cruza varios criterios contra un catálogo. La instrucción clave no es cómo buscar: es la prohibición de inventar |

**Reglas de las demos:**
- Rubro **concreto y reconocible**, nombre ficticio pero creíble, precios realistas de mercado.
- El prospecto tiene que abrir la demo y pensar *"esto es mi negocio"*. Nada de "Empresa Genérica S.A.".
- **Etiquetadas abiertamente como demo.** Ver §7, regla de honestidad.
- Son suficientemente distintas entre sí como para validar de verdad la arquitectura multi-tenant.

### 🎯 La demo más importante: vexter.com.ar

**El bot del sitio propio vende Vexter IA y deriva la reunión.**

Flujo: anuncio → vexter.com.ar → el bot pregunta rubro, volumen de consultas, si ya tiene web → **califica el lead** → llama a `agendar_llamada`, que guarda el lead y devuelve el link de reserva de videollamada (Cal.com) y, si está configurado, el de WhatsApp.

Le vendés el producto usando el producto. El cliente no lo escucha explicado: **lo vive**.

---

## 7. Marketing y contenido

### 🚫 Regla de honestidad — INNEGOCIABLE

**No se inventan clientes, testimonios ni logos.** Ni uno.

No solo por lo obvio: es **comercialmente suicida**. El primer prospecto que pregunte "¿puedo hablar con ese cliente?" te voltea el negocio entero.

Y no hace falta, porque la posición honesta es más fuerte:

- ❌ "Mirá los clientes que confían en mí" → mentira, verificable, frágil
- ✅ **"Mirá lo que construí. Probalo vos mismo ahora."** → verdad, demostrable, imbatible

Las demos **funcionan de verdad**. Eso es prueba más dura que cualquier reseña.
"Todavía no tengo clientes" se convierte en ventaja: *"tomo 3 clientes fundadores con precio preferencial y atención directa"*. La escasez y el acceso directo **son argumentos de venta**.

### Principio de confianza

> **Confianza = prueba de trabajo × especificidad.**
> No la dan los seguidores ni la cantidad de posteos. 10 publicaciones que muestran un bot agendando un turno real valen más que 300 placas motivacionales.

**Mostrar la cara de Valentín en el contenido.** Una marca de IA sin persona atrás huele a estafa. Un desarrollador argentino real construyendo esto es el diferencial contra las cuentas de humo.

### Perfil de Instagram (antes del post 1)

**Bio** — dice el problema, no la tecnología:
```
Vexter IA
Asistentes de IA para negocios que pierden clientes por no contestar.
Respondemos, cotizamos y agendamos turnos 24/7.
👇 Probá una demo real (30 segundos)
vexteria.com
```

**Destacadas:** `🦷 Demo Salud` · `🏋️ Demo Gimnasios` · `🏠 Demo Inmobiliaria` · `❓ Cómo funciona`
**Foto:** isotipo Vexter, legible a 40px.
**Cuenta de empresa**, no personal. WhatsApp Business enlazado.

### Las primeras 12 publicaciones

**Bloque 1 — Prueba (los 3 más importantes)**
1. 🎥 **Video: bot agendando un turno en 40s** — grabación de pantalla, sin cortes. *El posteo más valioso del perfil. Fijar arriba.*
2. 🎥 Video: demo gimnasio → precios → clase de prueba agendada
3. 🎥 Video: demo inmobiliaria → filtra → agenda visita

**Bloque 2 — Dolor**
4. Carrusel: "El 78% de las consultas llegan fuera del horario de atención"
5. Reel/placa: "Cuánto te cuesta NO contestar" — la cuenta explícita
6. Carrusel: "Las 5 preguntas que tu negocio responde 40 veces por día"

**Bloque 3 — Oficio**
7. Carrusel: "Chatbot de menú ≠ asistente con IA" — comparación lado a lado
8. 🎥 Reel con la cara: "Por qué construí Vexter IA" — 45s, sin producción
9. Carrusel: "Cómo se conecta a tu web en 5 minutos" — mata la objeción "yo ya tengo web"

**Bloque 4 — Oferta**
10. Carrusel: "Qué puede hacer un asistente de Vexter" — los 3 niveles
11. Placa: "Busco 3 clientes fundadores"
12. 🎥 Video: "Probá vos mismo" — link a demos, sin registro

**El video de grabación de pantalla es el formato que más rinde.** Un carrusel te lo creen o no; un bot respondiendo en vivo no se discute. Y el algoritmo lo distribuye más.

### Motor de contenido sostenido (después del post 12)

Un perfil con último posteo hace 4 meses es **peor** que uno vacío.

| Formato | Cadencia | Fuente |
|---|---|---|
| "Le pregunté esto al bot" | 2×/sem | Screenshot de conversación de las demos. Infinito, 3 min. |
| "Rubro de la semana" | 1×/sem | *"Cómo lo usaría una veterinaria / un contador / una peluquería"*. **Testea rubros nuevos sin construir nada** → el que más comentarios genere es el 4to vertical. |
| Detrás de escena | 1×/sem | Una función nueva, un bug arreglado. Humaniza y prueba trabajo real. |

### Publicidad paga

- **Un ad set por rubro**, cada uno apuntando a SU demo. El odontólogo ve el anuncio del consultorio y aterriza en la demo del consultorio.
- Presupuesto: $10–15 USD/día por conjunto, 2 semanas para leer datos.
- Nunca un anuncio genérico de "hago páginas web".

---

## 8. Roadmap

> Se mudó a `docs/estado.md`: se tilda casi todas las semanas. Ahí están las
> fases 0 a 4 con su checklist completo.

---

## 9. Registro de decisiones

> Se mudó a `docs/decisiones.md`: crece con cada decisión nueva y era el 15% de
> este archivo. Ahí está la tabla completa por fecha y los pendientes de decidir.
> Las decisiones se referencian **por letra** desde el código: las letras no
> cambian.

---

## 10. Protocolo de trabajo — CÓMO MANTENER ESTO ACTUALIZADO

Tres capas, cada una con su función. **No se solapan.**

| Capa | Qué guarda | Cuándo se escribe |
|---|---|---|
| **AGENTS.md** (este archivo) | Lo **permanente**: qué es el negocio, el stack, la economía, las guardas, el marketing | Solo cuando cambia una regla, no cuando cambia el estado |
| **`docs/estado.md`** | Lo **perecedero**: qué hay en producción, el roadmap tildado, el detalle del código y los gotchas | En cada sesión que mueva el estado |
| **`docs/decisiones.md`** | El **registro de decisiones**, por fecha y por letra | Cada vez que se decide algo con un porqué |
| **`CLAUDE.md`** | **Cómo se trabaja acá**: entorno, verificación antes de commitear, convención de commits | Cuando cambia una trampa del entorno o un comando |
| **Engram** (`mem_save`) | La **memoria entre sesiones**: bugs, descubrimientos, el porqué de las cosas | Inmediatamente, sin que lo pidan |
| **SDD** | El **detalle de cambios grandes**: proposal → spec → design → tasks | Solo para lo que cumple el criterio de abajo |

### Cuándo usar SDD (y cuándo no)

> **Criterio:** ¿el cambio toca el contrato del core, lleva más de un día, o revertirlo dolería?
> **Sí** → SDD. **No** → hacelo y registralo.

| Trabajo | SDD |
|---|---|
| Core multi-tenant (schema, contrato de API, sistema de tools) | ✅ Sí |
| Rate limiting y guardas de seguridad (§5) | ✅ Sí |
| Integración de tool calling con Google Calendar | ✅ Sí |
| Landing nueva, copy, contenido de IG, prompt de una demo | ❌ No |
| Bugfix o ajuste chico | ❌ No |

*Un proceso abandonado es peor que no tener proceso. SDD para lo caro, velocidad para lo barato.*

### Reglas de actualización — qué se anota en cada archivo

Al cerrar cualquier sesión de trabajo:

1. **Tildar** lo que se completó en el roadmap → `docs/estado.md`
2. **Actualizar «🌅 ARRANCÁ ACÁ»** y el detalle del código → `docs/estado.md`
3. **Agregar fila** si se tomó una decisión nueva → `docs/decisiones.md`
4. **Actualizar §3** de este archivo si se definió algo del stack
5. **Verificar §4** de este archivo si hay cambios de precio de la API — y recordar la alerta del 2027-01-01
6. **Actualizar la fecha y el estado** en el encabezado de `docs/estado.md`
7. Guardar en engram lo que sea descubrimiento, bug o decisión con su **porqué**

**Numeración congelada:** 26 archivos de código citan secciones de este archivo
por número (`§3`, `§4`, `§5`, `§7`) y decisiones por letra. **No se renumera, no
se reordena y no se renombra nada**, ni siquiera para dejarlo más prolijo. Por eso
§8, §9 y §11 siguen acá como muñón apuntando al archivo nuevo.

**Regla de oro:** si alguien lee este archivo más `docs/estado.md`, tiene que poder
retomar el proyecto sin preguntar nada.

### Convenciones de código
- Commits convencionales (`feat:`, `fix:`, `docs:`, `refactor:`). Sin atribución de IA.
- `npm run build` verde antes de cualquier commit.
- Secretos en variables de entorno. Nunca en el repo. Nunca en el frontend.

---

## 11. Estado del código

> Se mudó a `docs/estado.md`: cambia todas las semanas y no tiene por qué
> cargarse en cada sesión. Ahí está el detalle del core, el widget, las demos,
> los gotchas y el historial de despliegue.
