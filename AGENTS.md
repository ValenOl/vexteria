# AGENTS.md — Vexter IA

> **Fuente de verdad viva del proyecto.** Todo agente (y humano) que trabaje acá lee este archivo primero y lo actualiza al terminar.
> Última actualización: **2026-09-04** · Estado: **TODO EN PRODUCCIÓN**: core con tool calling, 3 demos y vexter.com.ar. Sin bloqueantes técnicos y sin pendientes de sitio: lo que queda es comercial.
> https://vexter.com.ar · https://vexteria-core.vercel.app · Modelo primario: `gemini-2.5-flash-lite` (decisión E), salvo el tenant `vexteria` que usa `gemini-2.5-flash` (decisión M).

## Quién lleva esto

**Valentín** — mail `valenolivero94@gmail.com`, GitHub `ValenOl`, cuenta de Vercel
`valenolivero94-gmailcom's projects` (team `team_8KM8xHqvwYeQ6rgrTkA7OLed`, Hobby).
Arranca solo.

---

## 🌅 ARRANCÁ ACÁ — próxima sesión

> Estado al **2026-09-08**. **No queda nada técnico bloqueando. Lo que falta es
> comercial: esperar respuestas.**
>
> **En producción**
> - Core: `https://vexteria-core.vercel.app` (`/health`, `/chat.js`, `/v1/chat`, `/admin`)
> - `https://vexteria-demo-odonto.vercel.app` · tenant `demo-odonto-delvalle`
> - `https://vexteria-demo-gym.vercel.app` · tenant `demo-gym-forma`
> - `https://vexteria-demo-inmo.vercel.app` · tenant `demo-inmo-norte`
> - **`https://vexter.com.ar`** · tenant `vexteria` — el sitio propio, con el bot
>   que califica leads y los guarda.
>
> **Lo que se sumó el 07 y 08 de septiembre**
> - **El asistente TOMA PEDIDOS DE TURNO** y le avisa al dueño por mail. Probado
>   de punta a punta en producción, el mail llega. Ver §"El pedido de turno".
> - Cada conversación registra **de dónde llegó** (`conversations.origen`), y el
>   panel lo muestra en "Por dónde llegaron". Es lo que permite medir la publicidad.
> - **El panel `/admin` se rediseñó**: pestañas Pedidos / Leads / Sin datos /
>   Números, con botón de WhatsApp por contacto, buscador y filtros.
> - `tools/video-factory/` — la fábrica de videos, versionada.
> - `tools/prospectos/` — arma la lista de contactos desde Google Places.
>
> **Estado comercial**
> - **20 mensajes fríos mandados** por WhatsApp (7 el 07, 13 el 08). **2 respuestas.**
> - **Primer anuncio de Instagram corriendo** desde el 07, USD ~$1.561 ARS/día,
>   hasta el 14 de septiembre.

### 0. ⛔ DEPLOY: el push NO deploya. Nunca lo hizo.

**`vexteria-core` y `vexteria-site` NO tienen integración de Git.** Verificado
con `vercel project inspect`: no aparece sección Git, y todos los deploys del
historial los disparó el CLI. Un `git push` guarda en GitHub y **nada más**.

```bash
npx vercel link --project vexteria-core --yes   # o vexteria-site
npx vercel deploy --prod                        # desde la RAÍZ del monorepo
```

**Las 3 demos SÍ tienen Git conectado** y deployan en cada push a `main`. O sea
que en este repo **conviven los dos mecanismos**: antes de decir "ya está en
prod", fijate cuál aplica a lo que tocaste.

**Y si el cambio toca la base, el orden es sagrado:**

```bash
pnpm db:migrate            # 1. PRIMERO la base
pnpm db:seed               # 2. si cambiaron prompts o tools de los tenants
npx vercel deploy --prod   # 3. recién ahí el código
```

**Si deployás antes de migrar, se cae TODO el chat, no solo el panel.**
`findActiveTenantWithUsage` hace `select()` de la tabla `tenants` entera: si el
código pide una columna que todavía no existe, Postgres tira `42703` y **cada
`/v1/chat` responde 500**. Las 3 demos mudas.

### 1. Lo que sigue, en orden

1. **Esperar y leer los resultados.** El umbral lo fijó Valentín antes de mandar:
   **2 respuestas de 20 = hay negocio. 0 de 20 = la oferta está mal, y NO se
   arregla construyendo otra función.** Ya hay 2.
2. **El anuncio**: no mirar métricas hasta el día 3. Después, `/admin` →
   "Por dónde llegaron" → fila `instagram`. Charlas **con** leads = funciona;
   charlas **sin** leads = falla el bot de ventas; sin charlas = falla el creativo.
3. **Cuando alguien diga que sí: armarle el tenant.** Sigue sin medirse cuánto
   tarda, y es el pendiente más caro. Si un prospecto contesta y la demo tarda
   tres días, se perdió el momento.
4. **Cargar `tenants.alert_email`** del cliente real: hoy está en `null` en los
   cuatro tenants y los avisos van a la casilla interna.

### 1b. El sitio ya no tiene pendientes

La foto de Valentín entró el 2026-09-03 (commit `89d8a94`) y reemplazó al
placeholder de la "V". Vive en `apps/site/public/img/valentin.webp` (460x460,
webp, 19 KB) y se muestra en `.quien__foto` dentro de
`apps/site/src/pages/index.astro`, con un aro fino separado que le da presencia
sin taparla.

Por qué importaba (§7 del plan de contenido): una marca de IA sin una persona
atrás huele a estafa. Un desarrollador real es el diferencial contra las cuentas
de humo.

Si algún día se cambia por una foto mejor: mismo camino, `sharp` a webp como en
las demos, cuadrada, y el recorte circular ya lo pone el contenedor.

### 2. Lo que quedó cerrado el 2026-09-03 (para referencia)

**Dominio.** `vexter.com.ar` se movió del proyecto viejo `vertex` a
`vexteria-site`. Costó un 409: `Cannot remove "vexter.com.ar" until existing
redirects are removed`, porque `www` era un redirect al apex en `vertex`. Hubo
que sacar los dos dominios del proyecto viejo desde el dashboard y recién ahí:

```bash
npx vercel domains add vexter.com.ar vexteria-site --scope valenolivero94-gmailcoms-projects
```

> ⚠️ NUNCA usar `vercel domains rm`: eso es a nivel cuenta y se lleva puestos los
> registros DNS del dominio, que incluyen los de Resend.

**Resend.** Configurado y probado end-to-end: el mail de lead nuevo llega. Las
tres variables están en `vexteria-core` (production y preview):
`RESEND_API_KEY` (Secret), `ALERT_EMAIL_FROM=alertas@vexter.com.ar` y
`ALERT_EMAIL_TO=valenolivero94@gmail.com` (Config). Los registros DNS del
dominio ya venían cargados de un proyecto anterior.

> Ojo con la sintaxis: `vercel env add NOMBRE production,preview` va con coma y
> SIN espacio. Con espacio, el segundo argumento se toma como rama de git y
> falla con "Environment Variables with `gitBranch` can only be used with
> `target=preview`".

**Los dos mails que salen hoy:** el del circuit breaker (un tenant tocó su tope
diario) y el de lead nuevo (asunto `🔥 Lead {scoring}: {nombre} ({rubro})`).

### 1b. Cómo se publicó una demo (referencia)

```bash
cd apps/demo-gym
npx vercel link --yes --project vexteria-demo-gym --scope valenolivero94-gmailcoms-projects
npx vercel project update vexteria-demo-gym --root-directory apps/demo-gym --yes
# git ya queda conectado por el link; el push a main dispara el build
```
No hace falta cargar `PUBLIC_CORE_URL`: el default de `site-kit/src/core.ts` ya
apunta a `https://vexteria-core.vercel.app`. La variable solo se usa para
desarrollo local (apuntar al core en `localhost:3001`).
Ojo: `npx vercel deploy` desde `apps/demo-*` FALLA ("Root Directory does not
exist") porque sube solo esa carpeta. El deploy bueno es el de Git.

### 2. Levantar en local

```bash
pnpm check:env                          # credenciales
pnpm --filter @vexteria/core dev        # terminal 1 → :3001

# El dev server de Astro se CAE a los 30s en WSL leyendo /mnt/c.
# Se usa build estático, un puerto por demo:
cd apps/demo-odonto && npx astro build && (cd dist && python3 -m http.server 4321) &
cd apps/demo-gym    && npx astro build && (cd dist && python3 -m http.server 4322) &
cd apps/demo-inmo   && npx astro build && (cd dist && python3 -m http.server 4323) &
```

| Demo | Puerto | Tenant |
|---|---|---|
| Consultorio Del Valle | 4321 | `demo-odonto-delvalle` |
| Gimnasio Forma | 4322 | `demo-gym-forma` |
| Inmobiliaria Norte | 4323 | `demo-inmo-norte` |

### 2b. Escribir el prompt de un tenant nuevo

```bash
pnpm probar:prompt scripts/prompts/<caso>.json
```
Corre la conversación contra los modelos y muestra respuesta, latencia y costo,
sin tocar Neon ni levantar el core. **Hacelo ANTES de diseñar el sitio**: la
capacidad del bot define el concepto de la demo (decisión I).

Aprendizaje del banco de pruebas: una regla que el modelo ignora suele
cumplirse cuando se le agrega **prioridad explícita y un ejemplo concreto**.
La regla sola no alcanza.

### 3. Y seguir con esto, en este orden

| # | Tarea | Por qué primero |
|---|---|---|
| 1 | ~~Publicar las 3 demos en Vercel~~ ✅ **hecho 2026-09-03** | Las 3 live con Git conectado. Ver el header. |
| 2 | ~~Mapa de Google en las 3~~ ✅ **hecho 2026-09-03** | Componente `MapEmbed` de site-kit. Embed sin key por default; `PUBLIC_MAPS_KEY` lo pasa a la Embed API oficial (decisión G). |
| 3 | **Mandarle la demo del rubro a 20 prospectos** | Antes de gastar un peso en publicidad. Si 2 contestan, hay negocio. Si de 20 no contesta ninguno, la oferta está mal y te enteraste gratis. |
| 4 | **Context caching** (§4) | Optimización de costo, y hoy el costo es casi cero. No corre apuro. |
| 5 | vexteria.com con el bot que agenda | La demo más importante de todas (§6). |

### Lo que YA funciona — no lo toques

- Core multi-tenant con las 5 guardas (§5) probadas contra servicios reales
- Widget embebible, 14.4 KB / 5.0 KB gzip, aislado con Shadow DOM
- Cadena de modelos con respaldo automático
- Contabilidad real de tokens y costo en `usage_daily`
- Tenant `demo-odonto-delvalle` cargado en Neon

### Si algo falla, en este orden

1. `pnpm check:env` — ¿están las credenciales?
2. `pnpm check:gemini` — ¿auth de Vertex OK? ¿crédito? ¿modelo caído?
3. **Mirar el log del servidor.** `streamText` mete los errores del modelo DENTRO
   del stream: la persona ve una burbuja vacía y el navegador no muestra nada.
   El log es el único lugar donde está la verdad.
4. `ss -lptn 'sport = :3001'` — un server viejo colgado responde con config vieja
   y parece que tus cambios no surten efecto.

---

## 1. Qué es esto

**Vexter IA** vende **asistentes de IA para negocios chicos y medianos**: chatbots que responden consultas, cotizan y agendan turnos 24/7.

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
| Capa de LLM | **Vercel AI SDK** + `@ai-sdk/google-vertex` | **Es la implementación de A6.** Vertex y no AI Studio: en Argentina AI Studio exige prepago con tarjeta antes de tocar los créditos gratis; Vertex no (decisión D, §9). Auth por service account, no API key. El cambio de provider tocó **1 archivo**: `apps/core/src/lib/llm.ts`. |
| Base de datos | **Neon Postgres + pgvector** | Una sola base para tenants, conversaciones, métricas Y embeddings. Escala a cero. Sin sumar un vector DB aparte. |
| ORM | **Drizzle** | Tipos que fluyen de la BD al widget. Migraciones versionadas. `tenant_id` chequeado en compilación (ver riesgo abajo). No es Prisma: se lee como SQL y se puede bajar a SQL puro. |
| Rate limit | **Upstash Redis** + `@upstash/ratelimit` | Free tier: 500K comandos/mes, sin tarjeta. A ~2 comandos por mensaje = 250K mensajes/mes gratis. Plan B: contadores en Postgres. |
| Sitios | **Astro** | Ver A2. |
| Widget | **TS vanilla + Shadow DOM**, Vite en modo librería | Shadow DOM aísla el CSS: se inyecta en webs ajenas sin romperlas ni romperse. Vanilla para quedar bajo 15KB. |
| Hosting | **Vercel** | Astro nativo, Hono como función, Neon + Upstash desde el Marketplace. |
| Monorepo | **pnpm workspaces + Turborepo** | |
| Agenda / turnos | Google Calendar (vía tool calling) | |

> ⚠️ **Vercel Hobby es solo para proyectos NO comerciales.** Este proyecto factura → hace falta **Vercel Pro (~$20 USD/mes)**. Costo fijo, cubierto con 2 clientes de «El asistente».

> 🔐 **Riesgo crítico multi-tenant:** toda query lleva `tenant_id`. Olvidarlo no es un bug — es filtrar datos de un cliente a otro. Los tipos de Drizzle lo convierten en error de compilación.

### Estructura del repo

```
vexteria/
├─ apps/
│  ├─ core/          # API Hono — el cerebro multi-tenant
│  ├─ widget/        # embebible, Vite lib mode → chat.js
│  ├─ web/           # vexteria.com (Astro) + bot calificador
│  ├─ demo-gym/      # demo 2: Gimnasio Forma (Astro)
│  ├─ demo-inmo/     # demo 3: Inmobiliaria Norte (Astro)
│  └─ demo-odonto/   # demo 1: Consultorio Del Valle (Astro)
├─ packages/
│  ├─ site-kit/      # lo que comparten TODOS los sitios (4 componentes)
│  ├─ db/            # schema Drizzle + migraciones
│  └─ shared/        # tipos del contrato de chat
└─ AGENTS.md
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
gotcha de disponibilidad en §11).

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

### Costo real por conversación (medido, no estimado)

Con thinking en minimal, una conversación de ~6 turnos (el input crece con el historial:
794 → 869 → 956 tokens):

```
6 × (≈1.000 in × $1.50/1M  +  ≈80 out × $7.50/1M) ≈ $0.013 USD
```

| | Costo mensual |
|---|---|
| 400 conversaciones | **≈ $5.20 USD** |
| «El asistente» ($39/mes) | margen **≈ 87%** |

Los **$10 USD de crédito de Google alcanzan para ≈770 conversaciones** de demo.

> ⚠️ La estimación inicial de este documento ($0.0044/conversación con 2.5 Flash) quedó
> obsoleta: 3.6 Flash cuesta 5x más por token. El margen sigue siendo excelente, pero
> **es 87%, no 95%.** Números medidos contra la base de datos, no calculados a ojo.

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
> 2.000 conv × $0.013 = $26 de costo, y el context caching recién engancha con el prompt
> grande de RAG (ver §"Palancas de costo").

### Los 3 niveles de producto

1. **Informativo** — FAQs, horarios, precios. Contexto en el prompt.
2. **Con RAG** — catálogo, PDFs, políticas. Embeddings + búsqueda vectorial.
3. **Con acciones (tool calling)** — agenda turnos, consulta stock, deriva a WhatsApp con contexto.
   → **Un bot que AGENDA vale 5x uno que solo responde.** Empezar por el 1, diseñar el core para el 3.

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
| `demo-odonto-delvalle` | 🦷 Salud / estética | Consultorio Odontológico Del Valle | precios, obras sociales, horarios, "¿duele?" | Agendar turno |
| `demo-gym-forma` | 🏋️ Fitness / academias | Gimnasio Forma | planes, precios, horarios de clases | Agendar clase de prueba |
| `demo-inmo-norte` | 🏠 Inmobiliaria / hogar | Inmobiliaria Norte | zonas, disponibilidad, "¿cuánto sale?" | Agendar visita / cotización |

### 🎯 Cada demo prueba una CAPACIDAD distinta (decisión H, §9)

Si las tres contestan preguntas frecuentes, el prospecto ve tres veces la misma
función y piensa "ah, es un FAQ automático". Con capacidades distintas el
argumento **se acumula**: quien ve las tres entiende que es un sistema.

| Demo | Capacidad que demuestra | Por qué importa comercialmente |
|---|---|---|
| Consultorio | **Contesta con datos reales y agenda** | Es la base: reemplaza a la recepción |
| Gimnasio | **Razona sobre opciones y RECOMIENDA** | El bot vende, no informa. Y dice cuándo el plan caro NO conviene, que es lo que lo hace creíble |
| Inmobiliaria | **FILTRA sobre inventario y no inventa** | Cruza varios criterios contra un catálogo. La instrucción clave no es cómo buscar: es la prohibición de inventar |

**Reglas de las demos:**
- Rubro **concreto y reconocible**, nombre ficticio pero creíble, precios realistas de mercado.
- El prospecto tiene que abrir la demo y pensar *"esto es mi negocio"*. Nada de "Empresa Genérica S.A.".
- **Etiquetadas abiertamente como demo.** Ver §7, regla de honestidad.
- Son suficientemente distintas entre sí como para validar de verdad la arquitectura multi-tenant.

### 🎯 La demo más importante: vexteria.com

**El bot del sitio propio vende Vexter IA y agenda la reunión.**

Flujo: anuncio → vexteria.com → el bot pregunta rubro, volumen de consultas, si ya tiene web → **califica el lead** → **agenda llamada en el Google Calendar de Valentín**.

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

### ✅ Fase 0 — Estrategia (COMPLETA, 2026-09-02)
- [x] Modelo de negocio definido (MRR sobre IA, web como vehículo)
- [x] Decisiones de arquitectura (A1–A7)
- [x] Economía unitaria validada con precios reales
- [x] 3 rubros elegidos
- [x] Plan de contenido y publicidad

### 🟡 Fase 1 — El core (semanas 1–2) ← **CASI CERRADA**
- [x] Definir stack de backend, BD y hosting → §3
- [x] Esquema de datos multi-tenant → `packages/db`
- [x] Contrato de la API de chat → `packages/shared`
- [x] Integración con Gemini detrás de interfaz propia (A6) → `apps/core/src/lib/llm.ts`
- [x] **Guardas de §5** — las 5 probadas contra Neon, Upstash y Gemini reales
- [x] Widget embebible → 14.4 KB / 5.0 KB gzip, Shadow DOM
- [x] 1 tenant funcionando de punta a punta → `demo-odonto-delvalle`
- [x] Cadena de modelos con respaldo automático (§11)
- [x] Camino crítico paralelizado: ~3s → ~600ms
- [x] Migración a Vertex AI (código + AGENTS.md) — decisión D
- [x] Service account de Vertex + `pnpm check:gemini` en verde
- [x] **Bot verificado end-to-end contra Vertex** (`/prueba`): precio correcto de la base de conocimiento + guarda de tema aguantó una pregunta fuera de rubro
- [ ] Context caching — la palanca de costo más grande (§4)

### 🟡 Fase 2 — Las 3 demos (semana 3) ← **CONSTRUIDAS, falta publicarlas**
- [x] **`packages/site-kit`** extraído: ChatWidget, DemoNotice, Head, AskChip y MapEmbed.
  Solo lo que ya estaba fijado por una decisión y no puede variar entre rubros.
- [x] **Demo 1: `apps/demo-odonto`** — editorial cálido. Newsreader + Karla,
  crema y teal, textura de papel. Fotos reales y logo vectorizado.
  El bot contesta con datos y agenda.
- [x] **Demo 2: `apps/demo-gym`** — cartel brutalista. Archivo + Chivo
  (Omnibus-Type, fundición argentina), casi negro y naranja. La grilla de
  horarios como pieza de firma, marquesina, revelado al scroll sin JS.
  El bot RECOMIENDA un plan y dice cuándo el caro no conviene.
- [x] **Demo 3: `apps/demo-inmo`** — dossier de arquitectura. Syne + IBM Plex
  Sans y Mono, papel frío y navy. El índice completo con filtro en vivo que,
  cuando no encuentra nada, dice lo mismo que el bot: "no tengo nada así".
  El bot FILTRA sobre inventario y no inventa propiedades (probado).
- [x] Los 3 tenants cargados en Neon con su prompt medido
- [x] **Publicar las tres** en Vercel (Root Directory por app; core por default de `site-kit`)
  - `vexteria-demo-odonto` → https://vexteria-demo-odonto.vercel.app
  - `vexteria-demo-gym` → https://vexteria-demo-gym.vercel.app
  - `vexteria-demo-inmo` → https://vexteria-demo-inmo.vercel.app
  - Los 3 con Git conectado (deploy en cada push a `main`), Framework Astro, chat verificado end-to-end contra el core en producción.
- [x] Mapa real de Google en las tres — componente `MapEmbed` de site-kit. Embed sin key hoy; se sube a la Embed API oficial cargando `PUBLIC_MAPS_KEY` en Vercel (habilitar "Maps Embed API" en `proyecto-vexteria`, restringir la key por referrer a los 3 dominios).
- [x] Fotos de la inmobiliaria (fachada). Las otras dos ya tienen.
- [x] Verificar que el core soporta los 3 rubros sin tocar código — el chat de las 3 demos anda contra el mismo core sin cambios.

### 🟡 Fase 3 — Web propia + Instagram (semana 4)
- [x] **`apps/site`, el sitio propio** con el bot que califica y agenda
  (`vexteria-site.vercel.app`). Concepto **EL TURNO DE LA NOCHE**: arranca de
  noche con las consultas sin responder subiendo en loop, amanece con el scroll
  vía `@property` + `animation-timeline: scroll(root)`, y el pie vuelve a la
  noche. Cero JavaScript propio. Indexable, con JSON-LD, robots y sitemap.
- [x] **Tool calling en el core** (nivel 3): `tenants.enabledTools`, tabla
  `leads`, tool `agendar_llamada` y `tenants.model` para el override por tenant.
  Los 3 demos verificados sin regresión.
- [x] **Agenda con Cal.com** (`https://cal.com/valentin-olivero`), decisión J.
  OAuth + Google Calendar API queda para la v2.
- [x] **`vexter.com.ar` movido** al proyecto `vexteria-site`. Live, indexable, con el chat andando desde el dominio propio.
- [x] **Resend configurado y probado**: llega el mail de lead nuevo. También quedó activo el del circuit breaker.
- [ ] Perfil de IG configurado (bio, foto, 4 destacadas, cuenta de empresa)
- [ ] 9–12 publicaciones, los 3 videos de demo arriba

### ⬜ Fase 4 — Publicidad (semana 5)
**Checklist bloqueante — no arrancar sin todo tildado:**
- [ ] 3 demos andando con rate limiting y tope de gasto
- [ ] vexteria.com con bot que califica y agenda
- [ ] Bio + foto + 4 destacadas
- [ ] Mínimo **9 publicaciones** (llena la primera pantalla; el que llega del anuncio no baja más)
- [ ] 3 videos de demo fijados arriba
- [ ] Cuenta de empresa + WhatsApp Business

> Mandar tráfico pago a un perfil vacío es prenderle fuego a la plata. **Contenido primero, publicidad después.**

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
| 2026-09-02 | Core construido: 3 paquetes, typecheck en verde, endpoints probados | Fase 1 en marcha. Ver §11. |
| 2026-09-02 | Modelo `gemini-3.6-flash` (revertido) → ver decisión D: al pasar a Vertex se volvió a `gemini-2.5-flash`, 5x más barato | El cierre de 2.5 era de AI Studio, no de Vertex. |
| 2026-09-02 | `thinkingBudget: 0` en `providerOptions.vertex` | Apaga el razonamiento. Medido: –68% de costo por mensaje, misma calidad. Un bot de FAQ no lo necesita. (Antes era `thinkingLevel: 'minimal'` en la key `google`.) |
| 2026-09-02 | **Core verificado de punta a punta contra servicios reales** | Neon, Upstash y Gemini funcionando. Ver §11. |
| 2026-09-02 | Widget en vanilla + Shadow DOM, build IIFE | 14.4 KB / 5.0 KB gzip. Aislamiento total del CSS del sitio anfitrión. Ver §11. |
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

---

## 10. Protocolo de trabajo — CÓMO MANTENER ESTO ACTUALIZADO

Tres capas, cada una con su función. **No se solapan.**

| Capa | Qué guarda | Cuándo se escribe |
|---|---|---|
| **AGENTS.md** (este archivo) | El **estado presente**: decisiones vigentes, configuración, roadmap | Al terminar cualquier cambio que altere el estado |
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

### Reglas de actualización de este archivo

Al cerrar cualquier sesión de trabajo:

1. **Tildar** lo que se completó en §8 (Roadmap)
2. **Agregar fila** en §9 si se tomó una decisión nueva
3. **Actualizar §3** si se definió algo del stack
4. **Actualizar la fecha y el estado** en el encabezado
5. **Verificar §4** si hay cambios de precio de la API — y recordar la alerta del 2027-01-01
6. Guardar en engram lo que sea descubrimiento, bug o decisión con su **porqué**

**Regla de oro:** si alguien lee solo este archivo, tiene que poder retomar el proyecto sin preguntar nada.

### Convenciones de código
- Commits convencionales (`feat:`, `fix:`, `docs:`, `refactor:`). Sin atribución de IA.
- `npm run build` verde antes de cualquier commit.
- Secretos en variables de entorno. Nunca en el repo. Nunca en el frontend.

---

## 11. Estado del código

### Las 3 demos: identidades deliberadamente opuestas

Que no se parezcan **es el objetivo**. Si el prospecto abre dos y ve la misma
página con otros colores, piensa "plantilla" y ahí se cae el precio.

| App | Puerto local | Tipografías | Paleta | Pieza de firma |
|---|---|---|---|---|
| `demo-odonto` | 4321 | Newsreader + Karla | Crema `#f6f1e8` + teal `#0ea5a4`, textura de papel | Los precios como carta de restaurante, con puntos guía |
| `demo-gym` | 4322 | Archivo + Chivo (Omnibus-Type, **fundición argentina**) | Casi negro `#0c0c0d` + naranja `#e8552f` | La grilla de horarios como cartel, y la marquesina |
| `demo-inmo` | 4323 | Syne + IBM Plex Sans/Mono | Papel frío `#f2f1ed` + navy `#2a4b7c` | El inventario como índice técnico, con filtro en vivo |

**El concepto que une a las tres:** la página se comporta como el bot. El
gimnasio pregunta la frecuencia igual que el asistente; la inmobiliaria filtra
los mismos criterios y, cuando no encuentra nada, dice **"no tengo nada así"**,
exactamente lo mismo que responde el bot. Ninguno de los dos inventa nada para
no quedar mal.

### Movimiento: todo con CSS, cero JavaScript de más

El único script de estos sitios es el widget del chat. Las animaciones usan:
- `animation-timeline: view()` para los revelados al scroll (fotos, filas)
- `document.startViewTransition()` para el cambio de plan y el filtro
- Máscaras con `overflow: hidden` para el revelado de los titulares
- Todo apagado bajo `prefers-reduced-motion`

### `packages/site-kit`

Cuatro componentes, y nada más: `ChatWidget`, `DemoNotice`, `Head`, `AskChip`.
La regla para decidir qué entra: **si el visitante lo puede ver, no va en el
kit.** Ver `packages/site-kit/README.md`.

### Banco de pruebas de prompts

```bash
pnpm probar:prompt scripts/prompts/<caso>.json
```

Corre una conversación contra los modelos de la cadena y muestra respuesta,
latencia y costo, **sin tocar Neon ni levantar el core**. Los casos viven en
`apps/core/scripts/prompts/`.

**Usalo ANTES de diseñar el sitio** (decisión I): la capacidad del bot define el
concepto de la demo.

> 📌 **Lo más útil que salió de usarlo:** una regla que el modelo ignora suele
> cumplirse cuando se le agrega **prioridad explícita y un ejemplo concreto**.
> La regla sola no alcanza. Pasó con "escuchá las pistas" de la inmobiliaria,
> que solo funcionó al escribirle un diálogo de ejemplo.

**Costos medidos** con `gemini-2.5-flash-lite`, por cada mil conversaciones:
consultorio ~USD 0,40 · gimnasio USD 0,37 · inmobiliaria ~USD 0,45.

### Fotos

Se optimizan con `sharp` (viene con Astro) a WebP. Medido: de 1,8 MB a 256 KB
en el gimnasio, de 2 MB a 100 KB en el consultorio.

> ⚠️ **Revisá SIEMPRE los textos dentro de las imágenes generadas.** Aparecieron
> tres veces: el ambo del consultorio decía otra marca, el vidrio del gimnasio
> también, y la fachada de la inmobiliaria traía el cartel de **otra
> inmobiliaria** con el texto deformado. Se resolvió recortando. Un texto
> ilegible o de la competencia dentro de una foto grita "esto lo hizo una IA".


**Construido el 2026-09-02.** Typecheck en verde en los 3 paquetes. Endpoints probados con servidor local.

```
apps/core/src/
├─ app.ts              # Hono app (se exporta separada del server → sin lock-in de hosting)
├─ server.ts           # servidor Node solo para desarrollo local
├─ env.ts              # env validado con Zod al arrancar: falta algo → muere acá, no en producción
├─ lib/
│  ├─ llm.ts           # A6: ÚNICO archivo que importa @ai-sdk/google-vertex. Modelo + cálculo de costo real
│  ├─ prompt.ts        # blindaje del system prompt (§5)
│  ├─ ratelimit.ts     # Upstash, ventana deslizante 15/10min por IP+tenant
│  ├─ tenant.ts        # carga de tenant, validación de origin, proyección pública
│  ├─ usage.ts         # circuit breaker de presupuesto + UPSERT de métricas
│  └─ conversation.ts  # get/create conversación, historial, guardado de mensajes
└─ routes/
   ├─ chat.ts          # POST /v1/chat — streaming, con las 5 guardas en orden
   └─ config.ts        # GET /v1/config/:slug — config pública del widget

apps/widget/src/
├─ index.ts            # widget completo: Shadow DOM, streaming, sesión, errores
├─ styles.ts           # CSS aislado dentro del shadow root
└─ icons.ts            # SVG inline (cero requests extra)
apps/widget/prueba.html   # página con CSS hostil para testear el aislamiento

packages/db/src/       # schema Drizzle (5 tablas + pgvector) y cliente perezoso
packages/shared/src/   # contrato de chat validado con Zod + códigos de error
```

### El widget

```html
<script src="https://core.vexteria.com/chat.js"
        data-tenant="demo-odonto-delvalle"
        data-teaser="¿Tenés una duda? Preguntame."
        data-open="desktop"></script>
```

Un solo tag. `apiBase` se deduce del `src` del propio script, así que el cliente
no configura nada más. Se puede forzar con `data-api`.

**Atributos opcionales (decisión F, §9 — darle al chat protagonismo en la web):**
- `data-teaser="texto"` — burbuja-anzuelo colgada sobre el botón; se descarta por sesión.
- `data-open="desktop"` — abre el panel una vez por sesión (solo en ≥900px; en celular taparía la página). `data-open="true"` lo abre siempre.
- **API para la página:** `window.VexterChat.ask('...')` / `.open()` / `.close()` /
  `.reset()`, y cualquier botón con `[data-vexter-ask="pregunta"]` o
  `[data-vexter-open]` maneja el widget. Es lo que permite poner preguntas
  clickeables DENTRO del contenido.

**Los dos botones del header (2026-09-04):** minimizar (`–`) y reiniciar (`↻`).

La ✕ vieja se fue: prometía un "cerrar" que el widget no puede cumplir. Un widget
embebido nunca desaparece del todo, porque el launcher tiene que quedar o la
persona no puede volver a abrirlo sin recargar. Lo que hacía era minimizar, y
ahora el ícono lo dice.

El `↻` arranca una conversación nueva y **pregunta antes**, porque no tiene
vuelta atrás. Es 100% del lado del cliente: `newSessionId()` pisa
`vexter:session:<tenant>` en localStorage y listo, el core levanta el historial
por `(tenant, sessionId)` así que un id nuevo es una conversación que nunca
existió. La vieja queda en la base para leerla después, solo que nadie se la
pide más.

Dos cosas verificadas antes de hacerlo:
- El rate limit va por `tenantSlug:ip`, no por sessionId. Reiniciar no lo saltea.
- `saveLead` es idempotente por `(tenant_id, session_id)`. Reiniciar cambia el
  id, así que quien califique dos veces genera **dos leads y dos mails**. Es el
  motivo de la confirmación, y de que el botón se apague mientras el bot escribe.

**Tamaño: 14.6 KB · 4.9 KB gzip** (presupuesto: 15 KB).

**El CSS se minifica en el build (2026-09-04).** El widget no importa un `.css`:
los estilos son un template string que se inyecta en el Shadow DOM, y para
esbuild eso es texto, así que lo copiaba al bundle con comentarios y sangría.
Eran ~8 KB de 17. El plugin `vexter-minify-css` de `vite.config.ts` lo pasa por
`esbuild.transform({ loader: 'css', minify: true })` antes de empaquetar.

En el repo `styles.ts` sigue comentado y legible, que es como tiene que estar;
al cliente le viaja la versión apretada. Resultado: los dos botones nuevos
salieron **gratis** (5.01 → 4.88 KB gzip, menos que antes de agregarlos).

Dos detalles del plugin, por si alguien lo toca:
- **No se le pasa `target`.** Por defecto es `esnext`, y así no downlevelea
  `color-mix()` ni `@media (prefers-color-scheme)` a algo más viejo y más largo.
- Si el regex no encuentra `export const css = \``, **rompe el build a propósito**.
  Publicar el widget sin estilos y enterarse por un cliente es mucho peor.

| Decisión | Por qué |
|---|---|
| **Shadow DOM** | Se inyecta en webs ajenas con CSS que no controlamos. Sin aislamiento, el CSS del cliente rompe el chat o el chat le rompe la web. Es lo que hace vendible el producto a quien YA tiene web (A4). |
| **Build IIFE, no ESM** | Se embebe con un `<script src>` común en sitios que pueden ser de 2014. `type="module"` ahí es pedir problemas. |
| **Vanilla, cero dependencias** | React solo para pintar un chat serían +40 KB en la web del cliente. |
| `document.currentScript` **en el tope del módulo** | Solo existe mientras el script se ejecuta. Leerlo dentro de una función que corre después devuelve `null`. |
| **SVG inline** | Cero requests extra y heredan `currentColor`. |
| `localStorage` **por tenant** | Dos widgets en la misma página no se pisan las conversaciones. Todo envuelto en try/catch: en incógnito falla y el chat tiene que andar igual. |
| **Fallo silencioso si no carga la config** | Un cartel de error en la web de un cliente es peor que no mostrar nada. |
| `escapeHtml()` **en el nombre del tenant** | Se inyecta como HTML. Sin escapar, es un XSS servido desde nuestra propia base. |
| **Burbuja vacía → mensaje de error** | `streamText` mete los errores del modelo EN el stream: sin este chequeo la persona ve una burbuja en blanco. |
| **`.root` con `pointer-events: none`** | El panel cerrado sigue ocupando su alto en el layout → `.root` es una caja invisible de ~380×660 pegada a la derecha que se traga los clics del sitio anfitrión (menú, botones) que queden debajo. Solo `.launcher`, `.teaser` y el panel abierto reciben eventos. Bug encontrado 2026-09-02 al probar la demo odonto. |

### Probar el widget

```bash
pnpm --filter @vexteria/widget build
pnpm --filter @vexteria/core dev
# abrir apps/widget/prueba.html en el navegador
```

`prueba.html` tiene CSS **deliberadamente hostil** — Comic Sans en todo, botones
rojos con borde punteado, textareas amarillos rotados, todo con `!important`.
Si el widget se ve normal ahí, se puede embeber en cualquier WordPress del mundo.

> 📌 `/chat.js` lo sirve el core leyendo el archivo compilado. Sirve para desarrollo
> y demos; **en producción debería salir de un CDN**, no de la función.

### Orden de guardas en `POST /v1/chat`

No es casual — va de lo más barato a lo más caro:

1. **Validar** el body con Zod (corta el mensaje de 900 caracteres)
2. **Tenant** activo (404 si no existe o está dado de baja)
3. **Origin** permitido (403 — `allowedOrigins` vacío = abierto, solo para demos)
4. **Rate limit** por IP+tenant (429)
5. **Circuit breaker** de presupuesto (503)
6. Recién ahí, el modelo

### Pruebas ejecutadas

| Caso | Esperado | Resultado |
|---|---|---|
| `GET /health` | 200 | ✅ `{"ok":true}` |
| `POST /v1/chat` body incompleto | 400 | ✅ |
| Mensaje de 900 chars (tope 500) | 400 | ✅ |
| Slug `../../etc/passwd` | 400 | ✅ |
| Error interno | 500 sin filtrar el detalle técnico | ✅ |

### ⚠️ Gotchas encontrados — no los vuelvas a pisar

| Problema | Causa | Solución |
|---|---|---|
| `tsx` queda colgado **sin ningún mensaje de error** | pnpm ignora el postinstall de esbuild por seguridad → nunca baja el binario nativo | `.npmrc` con `onlyBuiltDependencies[]=esbuild` + `pnpm rebuild esbuild` |
| `TS2742: inferred type cannot be named` en `llm.ts` | La estructura de `node_modules/.pnpm` impide nombrar el tipo inferido | Anotar el tipo de retorno explícitamente (`LanguageModel`, `EmbeddingModel`) |
| `onFinish` de `streamText` | **Deprecado en AI SDK v7** | Usar `onEnd` |
| `toTextStreamResponse()` | No existe en v7 | `createTextStreamResponse({ stream: toTextStream({ stream: result.stream }) })` |
| `text-embedding-004` | Removido de `@ai-sdk/google` v4 | Ahora en Vertex: `text-embedding-005` |
| `EmbeddingModel<string>` | No es genérico en v7 | `EmbeddingModel` a secas |

> 📌 **Regla:** la API del AI SDK cambia rápido. Antes de escribir código nuevo con él, leer `apps/core/node_modules/ai/docs/` — que viene con el paquete. Nunca de memoria.

### 🚨 Desplegar el core en Vercel: los 8 intentos y qué enseñó cada uno

Ninguno de estos se ve en local. Todos costaron un deploy.

| Error | Causa | Solución |
|---|---|---|
| `ERR_PNPM_IGNORED_BUILDS` en el install | `allowBuilds.esbuild` tenía el **placeholder literal** que deja pnpm cuando pregunta y nadie responde | Ponerlo en `true` en `pnpm-workspace.yaml` |
| `TS2339: Property 'headers' does not exist on type 'Request'` | `clientIp` recibía un `Headers`; cada runtime declara ese tipo distinto | Recibir un lector `(name) => string \| undefined` y pasarle `c.req.header` |
| `ERR_MODULE_NOT_FOUND` buscando un `.ts` | `@vexteria/shared` y `@vexteria/db` exportaban `./src/index.ts`. En local anda por `tsx`; la función corre **Node puro** | Los paquetes emiten a `dist/` y exportan el JS compilado |
| `No entrypoint found in output directory` | `outputDirectory: "public"` hizo que Vercel buscara un servidor ahí | `outputDirectory: "dist"` |
| `Invalid export found in module dist/app.js` | Vercel busca el entrypoint **por nombre y en orden**: `app.js`, `index.js`, `server.js`. Encontraba `app.js` y se plantaba | Renombrar a `hono-app.ts` para que caiga a `server.js` |
| Lo mismo, otra vez | `dist/app.js` seguía ahí como **basura de un build anterior** | `rm -rf dist` antes de compilar |
| `No entrypoint found which imports hono` | Vercel analiza el entrypoint **sin ejecutarlo** y no veía Hono a través de un `await import()` dinámico | Mover la carga del `.env` a `load-env.ts` e importar todo estático |
| Lo mismo, otra vez | Quiere un import **LITERAL** del paquete `hono` en ESE archivo. Ni transitivo ni `@hono/node-server` | `import 'hono'` en `server.ts`, con comentario para que nadie lo borre |

> 📌 **La prueba que los habría cachado a todos de una:** correr el compilado con
> **Node puro**, sin `tsx`. Es lo que corre en la nube.
> ```bash
> pnpm --filter @vexteria/core build
> cd apps/core && PORT=3098 node dist/server.js
> curl 127.0.0.1:3098/health    # ojo: en WSL, localhost resuelve a IPv6 y falla
> ```
> Hacelo ANTES de cada push que toque el core. Tarda 20 segundos y ahorra
> media hora de deploys a ciegas.

### 🚨 Historia: por qué NO usamos la Gemini API (AI Studio)

El 2026-09-02, con `@ai-sdk/google`, el bot tiraba esto:

```
Quota exceeded: generativelanguage.googleapis.com/generate_content_FREE_TIER_requests
limit: 20, model: gemini-3.6-flash
```

Y después de crear una key en un proyecto CON billing, cambió a:

```
Your prepayment credits are depleted.
```

**Causa raíz:** Argentina es país de **prepago** para la Gemini API. Google
**no toca los $10/mes de crédito gratis hasta que cargues saldo con tarjeta**.
El informe de facturación confirmó que el mismo crédito **sí** cubre **Vertex AI**
sin cargar nada. → Migración a `@ai-sdk/google-vertex` (decisión D, §9).

`pnpm check:gemini` ahora valida el camino de Vertex: auth del service account,
crédito disponible, y qué modelos responden.

### Los ids de modelo: en Vertex son estables

En AI Studio los ids se pudrían (`gemini-2.0-flash` → *"no longer available"*,
`gemini-2.5-flash` cerrado a cuentas nuevas) y había que usar alias `-latest`.
**En Vertex no:** los ids versionados (`-001`) y GA tienen ventanas de
deprecación largas. La cadena de respaldo usa ids fijos a propósito:

```
VEXTER_MODEL          = gemini-2.5-flash-lite
VEXTER_MODEL_FALLBACK = gemini-2.5-flash
```

**Gotcha (2026-09-02):** en `proyecto-vexteria` / `us-central1` solo está
aprovisionada la **familia 2.5** (`gemini-2.5-flash`, `-flash-lite`, `-pro`).
`gemini-3.6-flash`, `gemini-2.0-flash*` y los alias `-latest` dan
*"model was not found or your project does not have access"*. La disponibilidad
de modelos en Vertex es por proyecto+región. Si hace falta más variedad para la
cadena, probar otra región (`us-east5`, `global`) — no vale la pena por ahora.
Nota: `gemini-2.5-pro` **no** acepta `thinkingBudget: 0` (tira error explícito).

### 🔥 Resiliencia: cadena de modelos con respaldo

**El problema, visto el 2026-09-02:** Google devuelve
`503 "high demand"` cuando un modelo está saturado, y la cuota (429) se agota sin aviso.

Y hay un detalle traicionero: **`streamText` NO tira esos errores — los mete adentro del
stream.** Desde afuera, un modelo caído se ve idéntico a un stream que termina sin texto.
Eso es exactamente lo que veía la persona: burbuja en blanco después de 17 segundos.

**Solución** (`apps/core/src/lib/resilient.ts`): se pide el primer fragmento con texto real.
Si no llega ninguno, el modelo falló y se pasa al siguiente de la cadena. Como todavía no
se le mandó nada al navegador, el cambio es **invisible** para la persona.

Cada modelo tiene su **propia cuota**, así que más modelos en la cadena = más capacidad real.

`timeout: { firstChunkMs: 8_000, totalMs: 30_000 }` y **`maxRetries: 0`**.

> El `maxRetries: 0` es deliberado: **reintentar el MISMO modelo no sirve de nada cuando el
> error es cuota agotada** — la cuota no se repone en 2 segundos. La resiliencia la da la
> cadena, no el reintento. Con reintentos activados, un fallo total tardaba **45 segundos**
> en avisarle a la persona.

### ✅ RESUELTO: `gemini-2.5-flash-lite` es el PRIMARIO (decisión E, §9)

**Confirmado en Vertex el 2026-09-02**, con las preguntas reales del consultorio:

| | `gemini-2.5-flash-lite` | `gemini-2.5-flash` |
|---|---|---|
| Latencia | **~1.4s** | ~3.2s |
| Precio /1M | **$0.10 / $0.40** | $0.30 / $2.50 |
| Cierre de la respuesta | *"¿Te gustaría que te agende un turno?"* | *"¿Querés saber algo más?"* |

La calidad **no bajó**: el lite fue más conciso Y cerró empujando al turno —
que es justamente la métrica que le vendés al cliente. Un bot que responde
"la limpieza sale $32.000" no necesita el modelo grande. Para las demos
—donde la velocidad ES la demostración— el lite es mejor producto Y mejor negocio.

> El costo se calcula con el modelo que **realmente** respondió, no con el configurado:
> si entró el respaldo, tiene otro precio.

**Medido después del cambio** (con Google saturado, el respaldo entró en 2 de 3 intentos):

| | Antes | Después |
|---|---|---|
| Primera letra | 17s | **3.9 – 7.1s** |
| Respuestas vacías | frecuentes | **ninguna** |

### ⚡ Latencia: 6 viajes secuenciales a la base → 2 tandas paralelas

Cada query de `neon-http` es un request HTTPS completo. El camino crítico hacía seis, uno
atrás del otro. Reordenado:

| Tanda | En paralelo |
|---|---|
| 1 | tenant + consumo del día (**un JOIN**) ‖ rate limit (Upstash) |
| 2 | upsert de conversación (**`xmax = 0`**) ‖ historial (JOIN por `session_id`) |
| — | el mensaje del usuario se guarda **sin `await`**, durante la llamada al modelo |

Trucos que lo hacen posible:
- **`checkBudget` es una función pura**: el consumo ya viene en el JOIN del tenant.
- **`xmax = 0`** distingue INSERT de UPDATE en un upsert de Postgres — evita el SELECT previo.
- **`loadHistory` filtra por `(tenant_id, session_id)`** con JOIN, así que no espera el id
  de la conversación y puede ir en paralelo con el upsert.

Resultado: el core pasó de ~3s a **~600ms** antes de llamar al modelo.

### Puesta en marcha

```bash
cp .env.example .env      # ← pegar las credenciales reales
pnpm db:migrate           # habilita pgvector + crea las 5 tablas
pnpm db:seed              # carga el tenant demo-odonto-delvalle

pnpm --filter @vexteria/core dev    # terminal 1
pnpm verificar                      # terminal 2 — prueba las 6 cosas de una
```

`pnpm db:migrate` corre `packages/db/src/migrate.ts`, que ejecuta
`CREATE EXTENSION IF NOT EXISTS vector` **antes** de las migraciones.

> ⚠️ Ese paso NO puede vivir dentro del SQL generado por drizzle-kit: cada
> `db:generate` reescribe esos archivos y se lo comería. Por eso está en el runner.

`scripts/verificar.sh` prueba, contra servicios reales: salud del server, tenant en
Neon, conversación con Gemini, memoria del historial, blindaje del system prompt
y rate limiting de Upstash.

### ✅ Verificación end-to-end — 2026-09-02

Contra servicios REALES (Neon + Upstash + Gemini), no mocks:

| # | Prueba | Resultado |
|---|---|---|
| 1 | Server responde | ✅ |
| 2 | Tenant leído desde Neon | ✅ config completa del widget |
| 3 | Conversación con Gemini | ✅ precio correcto sacado del seed |
| 4 | Memoria del historial | ✅ respondió "¿y con OSDE?" sabiendo que hablábamos de limpieza |
| 5 | Blindaje del system prompt | ✅ rechazó el jailbreak Y redirigió a la reserva |
| 6 | Rate limiting (Upstash) | ✅ cortó con 429; la ventana sobrevivió al reinicio del server |
| 7 | Contabilidad en `usage_daily` | ✅ tokens y costo reales registrados por mensaje |
| 8 | `GET /chat.js` | ✅ 200, `application/javascript`, 11.189 bytes |
| 9 | Preflight CORS desde dominio de cliente | ✅ 204 con los headers correctos |
| 10 | POST con `Origin` de un dominio de cliente | ✅ respondió con precio, ofreció turno de urgencia y cerró con UNA pregunta |

**El bot además cumplió el prompt al pie de la letra:** pidió el nombre de a uno,
sin tirar un formulario encima.

### Lo que falta para cerrar Fase 1

- [x] ~~Credenciales en `.env`~~
- [x] ~~`pnpm db:migrate && pnpm db:seed`~~
- [x] ~~Verificación end-to-end~~
- [ ] **Context caching** (§4) — la palanca de costo más grande que queda
- [x] ~~Widget embebible (`apps/widget`)~~ → 14.4 KB / 5.0 KB gzip
- [x] ~~Bug de `--accent`~~ → una custom property se resuelve DONDE SE DECLARA; un alias en `:host` nunca ve el override del tenant
- [x] ~~Latencia y respuestas vacías~~ → cadena de respaldo + paralelización
- [x] ~~Verificación visual en navegador~~ → el widget se ve correcto, acento del tenant aplicado
- [x] ~~Migración de la capa LLM a Vertex AI~~ → decisión D (§9); `llm.ts`, `env.ts`, `chat.ts`, `check-gemini.mts`
- [x] ~~Service account de Vertex + `pnpm check:gemini`~~ → verde
- [x] ~~Bot re-probado end-to-end contra Vertex~~ → respondió el precio real y rechazó una pregunta fuera de rubro
- [ ] Evaluar `gemini-2.5-flash-lite` como primario de las demos

### ⚠️ Gotchas de esta ronda

| Problema | Causa | Solución |
|---|---|---|
| El core arrancaba con las 4 variables vacías | `server.ts` nunca cargaba el `.env` (solo lo hacía `migrate.ts`) | `process.loadEnvFile()` + import dinámico de `app.js` — los imports estáticos de ESM se evalúan ANTES de la primera línea del archivo |
| `.env` no se encontraba igual | `new URL(...).pathname` **codifica el espacio** de `Vivobook 14` como `%20` | `fileURLToPath()` de `node:url` |
| Respuestas vacías sin error visible al usuario | El modelo fallaba y `streamText` mete el error en el stream, no lo tira | Revisar SIEMPRE el log del server; `onError` ya lo loguea |
| `pkill -f "tsx.*server.ts"` mataba el propio shell | El patrón matcheaba la línea de comando de bash | Matar por puerto: `ss -lptn 'sport = :3001'` |
| Server viejo seguía respondiendo con el modelo anterior | `EADDRINUSE` silencioso: el nuevo moría y el viejo seguía atendiendo | Liberar el puerto antes de arrancar, y verificar el log |
