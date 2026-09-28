# Estado del código — Vexter IA

> **Lo que cambia todas las semanas.** Salió de `AGENTS.md` (las secciones
> «🌅 ARRANCÁ ACÁ», «8. Roadmap» y «11. Estado del código») para que el archivo
> de reglas deje de cargar estado perecedero en cada sesión.
> Los `§N` que aparecen acá abajo son secciones de `AGENTS.md`, que no se renumeran.
> Las reglas permanentes se quedaron en `AGENTS.md`. Cómo se trabaja en el repo
> está en `CLAUDE.md`. Las decisiones, en `docs/decisiones.md`.

---

## 🌅 ARRANCÁ ACÁ — próxima sesión

> Estado al **2026-09-24**. **La base viva es Supabase** desde hoy (decisión X).
> Neon queda de respaldo unos días mientras se prueba. Lo que sigue es el
> panel central: paso 4 de `odd/tasks/panel-central.md`.
>
> **La mudanza a Supabase (21 al 24 de septiembre)**
> - Tablas del panel (`profiles`, `tenant_members`) y RLS en todas las tablas:
>   `supabase/migrations/`. La prueba de RLS pasa en verde.
> - `packages/db` cambió de `@neondatabase/serverless` a `postgres-js`.
> - Los datos se copiaron con `pnpm mudar:datos`: 563 filas, verificadas tabla
>   por tabla y con los mismos slugs de tenant.
> - `DATABASE_URL` de `vexteria-core` en Vercel (Production y Preview) apunta a
>   Supabase. Push `7727e9d`, los 5 proyectos READY, y un mensaje de prueba en
>   producción entró en Supabase y no en Neon.
>
> **Mientras dura la prueba**
> - **No borrar Neon.** Si algo falla: la URL de Neon (`DATABASE_URL_NEON` en el
>   `.env`) va a `DATABASE_URL` en Vercel, y se redeploya.
> - `pnpm mudar:datos` frena a propósito, porque Supabase ya tiene filas nuevas.
> - Hay 3 conversaciones de prueba solo en Supabase, con origen
>   `prueba-supabase` y `prueba-supabase-prod`.
> - Mirar el log del core en Vercel ante cualquier respuesta vacía del chat.
>
> **En producción**
> - Core: `https://vexteria-core.vercel.app` (`/health`, `/chat.js`, `/v1/chat`, `/v1/mensajes`)
> - Panel: `https://panel.vexter.com.ar`. **`/admin` del core se apagó el 2026-09-28**: todo lo que
>   hacía está en la ficha de cada negocio del panel (números, leads, pedidos, sin datos, y costos sólo
>   para el staff).
> - `https://vexteria-demo-odonto.vercel.app` · tenant `demo-odonto-delvalle`
> - `https://vexteria-demo-gym.vercel.app` · tenant `demo-gym-forma`
> - `https://vexteria-demo-inmo.vercel.app` · tenant `demo-inmo-norte`
> - **`https://vexter.com.ar`** · tenant `vexteria` — el sitio propio, con el bot
>   que califica leads y los guarda.
>
> **Lo que se sumó del 12 al 14 de septiembre**
> - **El robot de Vexter en vexter.com.ar**, en producción: uno arriba de todo en
>   el hero (entra caminando, saluda, frases que rotan, abre el chat) y uno
>   disfrazado por demo en "La prueba" (cofia, vincha, corbata), que abre la
>   demo. Todo CSS, sin JS. `apps/site/src/components/Robot.astro`.
> - **Los saludos del gimnasio y el consultorio ya no prometen agendar** (decisión W).
>   Verificado en vivo con `GET /v1/config/<slug>`.
> - **TikTok, fase 1 = contenido general** (decisión V): series "¿Verdadero o
>   inventado?" y el quiz "¿Cuántas sabés?", con sonido sintetizado y la
>   **regla de lectura** (decisión U). Entregas en `Escritorio/Redes/TikTok`.
>   Subido: Monopoly. Listos: dulce de leche y quiz de cultura general.
> - La fábrica de videos se mudó al repo `../vexter-redes/` el 2026-09-21.
>
> **Pendientes**
> - Leer en el panel las charlas del anuncio de Instagram, que terminó el 14/9.
> - Decidir el copy que todavía dice "agenda": saludo del tenant `vexteria`
>   (`packages/db/src/seed.ts:478`) y titular / meta de `apps/site/src/pages/index.astro`.
> - En escritorio el chat se abre solo y tapa la columna derecha del sitio (la
>   bandeja del hero y las frases de "La prueba").
> - Próximos episodios de TikTok: carrito, amazon, y blackfriday en noviembre.
>
> **Lo que se sumó el 07 y 08 de septiembre**
> - **El asistente TOMA PEDIDOS DE TURNO** y le avisa al dueño por mail. Probado
>   de punta a punta en producción, el mail llega. Ver §"El pedido de turno".
> - Cada conversación registra **de dónde llegó** (`conversations.origen`), y el
>   panel lo muestra en "Por dónde llegaron". Es lo que permite medir la publicidad.
> - **El panel `/admin` se rediseñó**: pestañas Pedidos / Leads / Sin datos /
>   Números, con botón de WhatsApp por contacto, buscador y filtros.
> - `tools/video-factory/` — **se mudó a `../vexter-redes/` el 2026-09-21**,
>   junto con Remotion y el playbook de marketing. Este repo es sólo producto.
> - `tools/prospectos/` — arma la lista de contactos desde Google Places.
>
> **Estado comercial**
> - **20 mensajes fríos mandados** por WhatsApp (7 el 07, 13 el 08). **2 respuestas.**
> - **Primer anuncio de Instagram**: corrió del 07 al 14 de septiembre, USD
>   ~$1.561 ARS/día. Falta leer el resultado final en el panel.

### 0. ⛔ DEPLOY: el push SÍ deploya, y deploya los 6 proyectos

**Los 6 proyectos tienen Git conectado.** Verificado contra la API de Vercel el
**2026-09-11** (los 5 originales) y el **2026-09-28** (el panel): todos apuntan a
`github/ValenOl/vexteria`, branch `main`, cada uno con su `rootDirectory`.

| Proyecto | rootDirectory |
|---|---|
| `vexteria-core` | `apps/core` |
| `vexteria-site` | `apps/site` |
| `vexteria-panel` | `apps/panel` (`panel.vexter.com.ar`) |
| `vexteria-demo-odonto` | `apps/demo-odonto` |
| `vexteria-demo-gym` | `apps/demo-gym` |
| `vexteria-demo-inmo` | `apps/demo-inmo` |

`vexteria-panel` se creó el 2026-09-28 por API (`POST /v11/projects`) con los
mismos ajustes que los demás: Node 24, región `iad1`, archivos fuera del root
habilitados. Sólo necesita `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`
(producción y preview). Ojo: `sourceFilesOutsideRootDirectory` NO se acepta al
crear, pero ya viene en `true` por defecto.

**Un `git push` a `main` dispara 6 builds de producción.** No hace falta correr
`vercel deploy`: si lo corrés igual, deployás dos veces el mismo commit. Los
deploys del 10 y el 11 de septiembre salieron los 5 con `source=git` y el mismo
`sha`, y encima quedaron dos `source=cli` redundantes de `vexteria-site`.

#### Esto estuvo escrito al revés dos veces. Verificalo, no le creas al doc.

Hasta el 2026-09-11 este bloque decía "el push NO deploya, nunca lo hizo", y el
09-05 ya se había "corregido" mal una vez. **La causa del error: se usó
`vercel project inspect`, que no muestra la sección Git de estos proyectos.** La
fuente de verdad es la API, y chequearla tarda 20 segundos:

```bash
# ¿tiene Git conectado? (mirá el campo "link": type/org/repo/productionBranch)
npx vercel api /v9/projects/vexteria-core

# ¿de dónde salieron los últimos deploys? (mirá "source": git o cli)
npx vercel api '/v6/deployments?limit=14&target=production'
```

Ojo también con el MCP de Vercel: da 404 para estos proyectos. Usá `vercel api`.

**Un deploy `CANCELED` no es una falla** (confirmado el 2026-09-28). Los
proyectos tienen `enableAffectedProjectsDeployments: true`: Vercel cancela el
build de los que el commit no toca, y siguen sirviendo su versión anterior. El
deploy lo dice en `errorMessage`: "The deployment was canceled because the
commit didn't affect this project". Era la causa de los `CANCELED` de
`vexteria-demo-odonto` del 10 y el 11 de septiembre. O sea: el push DISPARA los
6, pero sólo construyen los que cambiaron. Para mirarlo:

```bash
npx vercel api '/v6/deployments?limit=2&target=production&projectId=vexteria-core'
```

**Y por eso mismo, si el cambio toca la base, el orden es sagrado:**

```bash
pnpm db:migrate   # 1. PRIMERO la base
pnpm db:seed      # 2. si cambiaron prompts o tools de los tenants
git push          # 3. recién ahí el código, que deploya solo
```

Con Git conectado esto es **más** peligroso que con deploy manual, no menos: el
push no te espera ni te pide confirmación. Migrá **antes** de pushear.

**Si deployás antes de migrar, se cae TODO el chat, no solo el panel.**
`findActiveTenantWithUsage` hace `select()` de la tabla `tenants` entera: si el
código pide una columna que todavía no existe, Postgres tira `42703` y **cada
`/v1/chat` responde 500**. Las 3 demos mudas.

### 1. Lo que sigue, en orden

1. **Esperar y leer los resultados.** El umbral lo fijó Valentín antes de mandar:
   **2 respuestas de 20 = hay negocio. 0 de 20 = la oferta está mal, y NO se
   arregla construyendo otra función.** Ya hay 2.
2. **El anuncio**: no mirar métricas hasta el día 3. Después, la ficha del
   negocio en el panel (antes `/admin`) → "Por dónde llegaron" → fila `instagram`. Charlas **con** leads = funciona;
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
- [x] Cadena de modelos con respaldo automático (más abajo, «11. Estado del código»)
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

**Atributos opcionales (decisión F, `docs/decisiones.md` — darle al chat protagonismo en la web):**
- `data-teaser="texto"` — burbuja-anzuelo colgada sobre el botón; se descarta por sesión.
- `data-open="desktop"` — abre el panel una vez por sesión (solo en ≥900px; en celular taparía la página). `data-open="scroll"` igual, pero recién cuando se bajó una pantalla (lo usa vexter.com.ar para no tapar el hero). `data-open="true"` lo abre siempre.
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

Las dos APIs sirven los mismos modelos Gemini pero con **facturación distinta**:

| | Gemini API (AI Studio) | **Vertex AI** ← se usa esta |
|---|---|---|
| Endpoint | `generativelanguage.googleapis.com` | `aiplatform.googleapis.com` |
| Auth | API key | Service account / ADC |
| En Argentina | **Exige comprar prepago con tarjeta** antes de usar NADA, incluso los créditos gratis | Los créditos del Developer Program se consumen directo, sin tarjeta |
| Free tier | ~15 RPM, se agota a los ~20 requests si el billing no propagó | Cuotas de Vertex, más holgadas; crédito real disponible |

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
sin cargar nada ($0.88 gastados, $0.88 bonificados). → Migración a
`@ai-sdk/google-vertex` (decisión D, `docs/decisiones.md`).

`pnpm check:gemini` ahora valida el camino de Vertex: auth del service account,
crédito disponible, y qué modelos responden.

**Créditos disponibles:** $10/mes (Google Developer Program / AI Pro) + un
remanente de ~$9. A ~$0.0044/conversación con `gemini-2.5-flash`, cubren miles
de conversaciones de demo. En Vertex se consumen sin fricción.

### Privacidad de Vertex AI (verificado 2026-09-03)

Lo que dicen los términos vigentes de Google Cloud:
- **Entrenamiento:** Google no usa los prompts ni las respuestas de Vertex AI
  para entrenar ni afinar sus modelos. Es una cláusula contractual. (Distinto
  del tier gratuito de la Gemini API de AI Studio.)
- **Monitoreo de abuso:** por defecto Google guarda prompts y respuestas hasta
  30 días, solo para detectar abuso, en la misma región del proyecto
  (`us-central1`). No se usan para entrenar. Se puede pedir el opt-out con un
  formulario y entonces no guarda nada.

**Qué significa para el negocio, sin dramatizar:**
- El bot NO tiene que decir nada de esto en la conversación. Ningún chatbot lo
  hace y no hace falta.
- La web del cliente ya está en Vercel (servidores en EE.UU.), así que el dato
  ya salía del país antes del bot. El consultorio que usa Gmail, WhatsApp y
  Mercado Pago ya tiene los datos de sus pacientes en el exterior. El chatbot
  no agrega una categoría nueva de riesgo.
- Lo estándar: la política de privacidad de la web (link en el pie) dice en
  genérico "tratamos datos con proveedores tecnológicos, algunos fuera de la
  Argentina". Es el mismo texto que ya necesita cualquier web con formulario
  de contacto o analytics.
- Ley 25.326: la transferencia a EE.UU. se cubre con consentimiento (aceptar
  la política) más las cláusulas contractuales tipo de la AAIP. Google Cloud
  ya entrega el DPA que cubre el lado del proveedor.

**Antes del cliente 1 que paga:**
- Que un abogado de datos arme UNA plantilla de política de privacidad. Sirve
  para todos los clientes. No bloquea las demos ni el arranque.
- Definir cuánto tiempo se retienen los mensajes en la base propia (Neon,
  tabla `messages`) y ponerlo en esa plantilla.
- Opcional, para blindar: presentar el opt-out de abuse logging de Google.
- Como argumento de venta: "el proveedor de IA no usa los datos para entrenar
  nada y te firmamos el anexo de datos". Es mejor que lo que ofrece el 90% de
  las herramientas que el cliente ya usa.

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

### ✅ RESUELTO: `gemini-2.5-flash-lite` es el PRIMARIO (decisión E, `docs/decisiones.md`)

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
3. **Evaluar el modelo** cuando toque migrar: para FAQs de un consultorio no hace falta el grande.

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
- [x] ~~Migración de la capa LLM a Vertex AI~~ → decisión D (`docs/decisiones.md`); `llm.ts`, `env.ts`, `chat.ts`, `check-gemini.mts`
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
