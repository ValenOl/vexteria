# El panel central · organización

Pedido de Valentín, 2026-09-21: un dashboard central con Next.js, Postgres y
Vercel. La mensajería toda ahí, WhatsApp integrado, eso es el home del sidebar,
más un perfil. **Nada más.**

Esto es la organización, no la implementación. Hay dos decisiones que necesitan
su palabra antes de escribir código, y están al final.

---

## Primero: el nombre correcto de lo que querés

Dijiste "ERM o CRM". Es **CRM** (Customer Relationship Management), pero lo que
describiste no es exactamente un CRM.

- Un **CRM** organiza contactos, oportunidades y el embudo de venta.
- Lo que describiste, todas las conversaciones de todos los canales en un solo
  lugar, se llama **bandeja unificada** (*omnichannel inbox* o *team inbox*). Es
  lo que respond.io vende como su producto central.

**No es un detalle de vocabulario, cambia qué se construye.** La bandeja es el
home; el CRM (la ficha del contacto con su historial) sale de la bandeja como
consecuencia, no como pantalla aparte. Con eso el sidebar queda en dos ítems,
que es lo que pediste.

---

## La buena noticia: la base ya tiene casi todo

`packages/db/src/schema.ts` ya tiene las 7 tablas, y la bandeja sale de las que
ya están:

| Tabla | Qué aporta al panel |
|---|---|
| `tenants` | de qué negocio es cada conversación |
| `conversations` | **cada hilo de la bandeja** |
| `messages` | **los mensajes del hilo**, con rol, tokens y costo |
| `leads` | quién es la persona (nombre, teléfono, mail) |
| `pedidos` | los pedidos de turno que tomó el bot |
| `usageDaily` | las métricas y el circuit breaker |
| `knowledgeDocs` | la base de conocimiento del RAG |

**No hay que diseñar el modelo de datos desde cero.** Falta poco: el canal de
cada conversación, el estado (abierta, cerrada, esperando humano), a quién está
asignada, y los usuarios del panel.

Y ya existe `apps/core/src/routes/admin.ts`, el panel de leads, con su puerta
hecha en serio (token en env, comparación en tiempo constante, cookie httpOnly,
`noindex`). Eso es la base de la autenticación, no se tira.

---

## La estructura que propongo

```
vexteria/
├── apps/
│   ├── core/        Hono · la API multi-tenant. NO SE TOCA.
│   ├── panel/       Next.js · EL DASHBOARD  ← lo nuevo
│   ├── widget/      el embebible
│   ├── site/        vexter.com.ar
│   └── demo-*/      las 3 demos (Astro)
├── packages/
│   ├── db/          Drizzle · la MISMA base para core y panel
│   ├── shared/      tipos del contrato
│   └── site-kit/
```

**El panel es un consumidor de la misma base, no un reemplazo del core.** Eso
importa:

- el **core** sigue en Hono porque es la API que golpea el widget, tiene las 5
  guardas de §5 y se eligió Hono justamente para no quedar atado a un hosting;
- el **panel** es Next.js porque es una app con sesión, navegación y tablas, que
  es exactamente para lo que Next sirve;
- **el esquema y las migraciones son únicos**, en `packages/db/src/schema.ts` y
  `supabase/migrations/`, así que no hay dos verdades. Lo que NO comparten es el
  transporte: el core entra con la credencial de servicio y el panel con el JWT
  del usuario por `@supabase/ssr`. **Decisión Y**, y es obligatorio: si el panel
  usara `getDb()` entraría como dueño de las tablas y RLS no se aplicaría. Ver la
  trampa de RLS más abajo.

### ¿Esto rompe A2 ("Astro para los sitios, no React")?

**No.** A2 habla de **los sitios de cliente**, que son contenido estático y
necesitan Lighthouse 100 y SEO. El panel es privado, con sesión, y no se indexa.
Son problemas opuestos y por eso la herramienta es otra.

---

## El sidebar, que son dos ítems

```
┌──────────────────┐
│  VEXTER          │
│                  │
│  ▸ Bandeja       │  ← el home
│  ▸ Perfil        │
│                  │
└──────────────────┘
```

### Bandeja (el home)

Tres columnas, que es la forma que ya está probada en todas las bandejas:

```
┌───────────────┬──────────────────────────┬───────────────────┐
│ LOS HILOS     │ LA CONVERSACIÓN          │ QUIÉN ES          │
│               │                          │                   │
│ ● Lucía M.    │  ¿Tienen spinning?       │ Lucía M.          │
│   Gimnasio    │                          │ 351 123 4567      │
│   hace 2 min  │  Sí: lunes, miércoles    │                   │
│               │  y viernes a las 19.     │ Gimnasio Forma    │
│ ○ Diego R.    │                          │                   │
│   Consultorio │  Quiero probar una clase │ Pedidos: 1        │
│   hace 1 h    │                          │ Primera vez: hoy  │
│               │  Te la anoto...          │                   │
│ ...           │                          │ [Tomar el hilo]   │
└───────────────┴──────────────────────────┴───────────────────┘
```

- **Izquierda**: los hilos, de todos los tenants y todos los canales, ordenados
  por último mensaje. Con filtro por tenant y por estado.
- **Centro**: la conversación, y **la caja para escribir**: acá el humano
  interviene cuando el bot derivó.
- **Derecha**: la ficha del contacto. **Ese es el CRM**, y sale de `leads` y
  `pedidos`, que ya existen.

### Perfil

Tus datos, tu contraseña, y **los usuarios del panel**, que es lo que hace falta
ahora que se suma alguien más.

### Y nada más

Las métricas, la configuración del tenant y la base de conocimiento **no son
ítems del sidebar**. Viven donde corresponde: las métricas en la ficha del
tenant, la configuración adentro del tenant. Si el sidebar crece a seis ítems,
el panel deja de tener un home.

---

## WhatsApp: lo que hay que saber antes de prometerlo

Esto es lo más grande del pedido y **no es una tarea de código**, es un trámite
con Meta:

1. Cuenta de **Meta Business** verificada (te piden papeles de la empresa).
2. Una **WhatsApp Business Account** (WABA).
3. Un **número de teléfono** dedicado, que no puede estar en WhatsApp normal.
4. Aprobación de las **plantillas de mensaje** para escribir primero.
5. **Meta cobra por conversación**, aparte de lo nuestro. Lo vimos en la
   investigación de respond.io: ellos tampoco lo incluyen.

**La ventana de 24 horas** es la regla que más condiciona el producto: fuera de
las 24 h desde el último mensaje del cliente, no podés escribir libre, sólo con
una plantilla aprobada. Eso define cómo se ve la caja de escribir en la bandeja.

**Por eso WhatsApp va después.** La bandeja se construye con el canal web, que
ya funciona y ya tiene datos reales, y WhatsApp entra como un canal más cuando
el trámite esté. Si se hace al revés, el panel queda bloqueado esperando a Meta.

---

## El orden que propongo

| # | Qué | Por qué en ese orden |
|---|---|---|
| **1** | `apps/panel` en Next.js, con sesión por `@supabase/ssr` (decisión Y) | Sin esto no hay dónde poner nada |
| **2** | La bandeja de tres columnas con el canal web | Ya hay conversaciones reales para mostrar |
| **3** | Los campos que faltan: canal, estado, asignado a, usuarios | Migración chica, y la necesita el paso 4 |
| **4** | Que el humano pueda responder desde la bandeja | Acá el panel pasa de mirar a servir |
| **5** | Perfil y usuarios | Cuando entra la otra persona |
| **6** | Retirar `/admin` del core | Recién cuando el panel lo reemplace de verdad |
| **7** | WhatsApp como canal | Cuando Meta apruebe |

---

# LAS DECISIONES, YA TOMADAS · 2026-09-21

Registradas como **decisión O** en `docs/decisiones.md`, y en `AGENTS.md` como
**A8** y **A9**. No se renumeró nada: A1 a A7 quedaron en su lugar.

| Decisión | Resuelta |
|---|---|
| ¿Quién usa el panel? | **Los clientes también. Cada uno ve lo suyo.** |
| ¿Supabase o Neon? | **Supabase** |
| ¿Reemplaza a `/admin`? | **Sí**, al final del camino |

## Lo que cambia porque los clientes entran

Esto es lo más importante de la decisión y no es un detalle técnico:

1. **El panel deja de ser interno.** Un error de permisos pasa de ser una
   molestia tuya a ser **un incidente con un cliente**.
2. **Aparecen roles e invitaciones.** El dueño del gimnasio invita a su
   recepcionista.
3. **"Tenés tu panel" es una razón para pagar el mensual todos los meses.** Es
   exactamente la tesis del recurrente de §4.

---

# ⚠️ LA TRAMPA DE RLS, que hay que entender antes de empezar

Supabase trae **row level security**: las políticas viven en la base, así que
una consulta de un usuario no puede traer filas de otro tenant **aunque el
código se equivoque**. Eso resuelve el riesgo que §3 marca como crítico.

**Pero RLS sólo protege a quien se conecta COMO EL USUARIO AUTENTICADO.**

- El **panel** se conecta con el JWT del usuario → **RLS lo protege**.
- El **core** se conecta con una clave de servicio → **RLS NO aplica, la
  saltea**.

O sea: el aislamiento del core sigue siendo responsabilidad de su código, con
`tenant_id` en cada query, igual que hoy. Nada cambia ahí.

**Una RLS a medias da seguridad falsa**, que es peor que no tenerla, porque
dejás de revisar las queries creyendo que la base te cubre. Eso quedó escrito
como A9.

---

# El orden de la obra

La mudanza de base va **primero y sola**, antes de que exista el panel. Un
problema a la vez.

| # | Qué | Por qué en ese orden |
|---|---|---|
| **0** | Proyecto de Supabase + `pgvector` + mover los datos de los 4 tenants | El panel necesita Supabase Auth, así que la base tiene que estar ahí igual. Y mover con un solo consumidor (el core) es más simple que con dos. |
| **1** | Cambiar el driver en `packages/db/src/index.ts` | **Es un solo archivo**: hoy usa `@neondatabase/serverless` + `drizzle-orm/neon-http`, pasa a `postgres-js`. Todo lo demás usa `getDb()` y no se toca. |
| **2** | Las tablas que faltan | `panel_users`, la membresía usuario↔tenant con su rol, y en `conversations`: canal, estado y asignado a. |
| **3** | Las políticas de RLS, tabla por tabla | Antes de que haya una sola pantalla. Si se hacen después, se hacen mal. |
| **4** | `apps/panel` en Next.js con Supabase Auth | Sesión, y el sidebar de dos ítems. |
| **5** | La bandeja de tres columnas, canal web | Ya hay conversaciones reales para mostrar. |
| **6** | Que el humano responda desde la bandeja | Acá el panel pasa de mirar a servir. |
| **7** | Perfil, usuarios e invitaciones | Cuando entra la otra persona y los clientes. |
| **8** | Retirar `/admin` del core | Recién cuando el panel haga todo lo que hace hoy. |
| **9** | WhatsApp como canal | Cuando Meta apruebe el trámite. |

## Avance

- [x] **0** Datos mudados y verificados (563 filas, mismos slugs) · `7727e9d`
- [x] **1** Driver a `postgres-js` · `8522143`
- [x] **2** Tablas del panel · `4ef9b53`
- [x] **3** RLS, con su prueba en verde · `4ef9b53`, `a46a5f0`, `6897523`
- [x] Producción sobre Supabase desde el 2026-09-24 (decisión X). Neon queda de
  respaldo unos días mientras se prueba.
- [x] **4** `apps/panel` en Next.js con Supabase Auth · `c4c6345`
- [x] **5** La bandeja de tres columnas · `defb594`, `edcd5c1`, `d0637a4`.
  Verificada contra datos reales: 20 peticiones, cero errores, los 4 filtros
  de negocio y los 3 de estado.
- [x] Rendimiento de la bandeja · `0be7d01`, `a08074c`. Medido en producción:
  cada consulta en ~210ms (el piso de latencia a `us-east-2` desde Córdoba) y
  una charla en ~650ms de servidor. El proxy pasó de 200-400ms a 4ms.
- [x] **6** Que el humano responda desde la bandeja · **COMPLETO**
  · `e1d85ee`, `644b403`, `3544c51`, `c0cf747`, `bbfa51c`, `623b41f`, `0cfd4c7`
  - [x] La caja de respuesta, firmada con `autor_id`. El hilo queda tomado y
    asignado a quien contestó.
  - [x] **El bot se calla** cuando el hilo está en `humano`. El core lo mira en
    el mismo `RETURNING` del upsert, sin consultas extra.
  - [x] El transcript distingue "Vos" / "Alguien del equipo" / "El bot".
  - [x] **La entrega al cliente** (decisión Z). `GET /v1/mensajes` devuelve
    sólo lo escrito por humanos, y el widget pregunta cada 6 s **mientras el
    panel está abierto y hay charla empezada**, cortando sola a los ~10 min sin
    novedad. Con su propio rate limit (150/10 min, prefijo aparte). Verificado
    de punta a punta en el navegador.
    **Límite conocido**: sólo llega si el visitante tiene el chat abierto. Si ya
    cerró la página, lo ve cuando vuelve. El cartel de la caja lo dice.
    El presupuesto del widget subió a **19 KB**, y ahora lo ROMPE el build.
- [x] **7** Perfil, usuarios e invitaciones · **COMPLETO** (2026-09-28)
  · `f5e5f51`, `c84faf4`, `fc57b65`, `2da9f9b`, `0330b6b`, `d303ddf`, `e3bd7b2`, `b63ae02`
  - [x] Tu nombre y tu contraseña.
  - [x] Ver quién entra a cada negocio con su rol; el dueño cambia roles y
    saca gente. `profiles` guarda el mail (copiado de `auth.users` por
    triggers) y se ve el de la gente con la que compartís un negocio.
  - [x] **INVITAR a alguien que no tiene cuenta.** Probado de punta a punta con
    un mail real el 2026-09-28. Sin la clave de servicio (`inviteUserByEmail`
    se descartó: saltea RLS entero y deja una llave maestra en una app web).
    - El dueño anota mail y rol en Perfil, y el panel manda el link de acceso
      de Supabase (`signInWithOtp` con un cliente SIN sesión: el de servidor
      usa PKCE y el link sólo andaría en el navegador del que invita).
    - El mail sale por Resend desde `no-reply@vexter.com.ar`, con plantilla
      propia que apunta a `/auth/confirmar?token_hash=...&type=email`.
    - `/auth/confirmar` canjea con un BOTÓN (los escáneres de mail abren los
      links y gastarían el token), que se deshabilita al enviar: sin eso los
      clics de más se encolaban y llegaban con el token gastado (403).
    - `/bienvenida`: nombre y contraseña. La marca vive en
      `profiles.bienvenida_pendiente` y NO en `user_metadata`: GoTrue la
      reescribe entera ~136 ms después de confirmar.
    - La base: sin invitación vigente el registro se rechaza (`P0001`); la
      membresía nace al CONFIRMAR el mail; al confirmar se BORRA cualquier
      contraseña previa (cierra a quien cree por la API la cuenta de un mail
      invitado con su propia clave); la invitación vence a los 7 días.
    - Auditoría: `tenant_members.invitada_por` y `aceptada_en`, que el dueño
      no puede reescribir (privilegios de columna). Perfil lo muestra.
    - Pruebas: `pnpm probar:invitaciones` aplica las migraciones que falten en
      una transacción que se deshace.
    - Supabase Auth: SMTP por Resend, `site_url` y Redirect URLs del panel,
      plantillas en castellano, 30 mails por hora.
    **Límites conocidos**: la API responde distinto con y sin invitación, así
    que se puede deducir qué mails están invitados (no a qué negocio). "Add
    user" del dashboard de Supabase también pide invitación previa (un insert
    desde el SQL Editor no). El texto del mail es genérico: no dice quién
    invita ni a qué negocio.
    **Pendiente**: un historial de ingresos visible (hoy sólo existe
    `last_sign_in_at` en `auth.users`), y "reenviar acceso" a un miembro que
    perdió su contraseña.
- [x] **8** Retirar `/admin` del core · **COMPLETO** (2026-09-28)
  · `11dc87f`, `44ffe99`, `c533ec0`, `0894ff4`, `1dabcbc`, `4cb677d`, `24aeaff`
  - [x] **La ficha del negocio** (`/negocio/[slug]`): charlas por día,
    por dónde llegaron y temperatura de los leads. Se llega desde Perfil (el
    nombre del negocio), la bandeja filtrada por negocio o una charla.
  - [x] **La cartera**, en la ficha: leads y pedidos en lista con buscador,
    pendientes primero, WhatsApp, Llamar o Mail, Copiar y Ver la charla. El
    tilde de "contactado" vive en la base y lo ve todo el equipo, con quién y
    cuándo (lo firma el trigger `sellar_contactado`, no el panel). En `/admin`
    vivía en el localStorage.
  - [x] **Charlas "sin datos"**, tercera pestaña de la cartera, con la primera
    pregunta de la persona. Mejor que `/admin`: compara contra las sesiones de
    esas mismas charlas, no contra los últimos 200 leads.
  - [x] **Costos y margen**, en la ficha, SÓLO para el staff, por la función
    `costos_del_negocio()`, que exige `es_staff`.
  - [x] **`/admin` apagado**: se borró `apps/core/src/routes/admin.ts` y
    `ADMIN_TOKEN`. Queda en el historial de git.
  **Tres agujeros de permisos cerrados en el camino**, todos del mismo tipo
  (RLS decide QUÉ FILAS, pero las políticas no limitaban QUÉ COLUMNAS):
  un agente podía editar cualquier columna de un lead o un pedido; un dueño
  cliente leía los costos (`usage_daily`, `messages`) y con eso el margen de
  Vexter; y se editaba su propia configuración (se subió el tope de gasto de 3
  a 9999 USD y cambió el modelo, en una prueba que se deshizo). Ahora son
  privilegios de columna. Pruebas: `probar:contactado` y `probar:costos`.
- [x] **Neon borrado** el 2026-09-28. Antes se verificó que producción escribe
  en Supabase con un mensaje real al chat (origen `prueba-borrar-neon`). Se
  borró el script `mudar-datos.ts`; ya no hay vuelta atrás a Neon.
- [x] Pendientes del paso 7 (2026-09-28): **historial de ingresos** (trigger
  sobre `auth.sessions`, lo ve el dueño de su equipo; si falla, el login pasa
  igual) y **recuperar la contraseña** ("¿Olvidaste tu contraseña?" en el
  login y "Mandar link de acceso" del dueño, los dos a `/nueva-clave`, que
  cierra las otras sesiones). `pnpm probar:ingresos`.

### Anotado para después, que no bloquea nada

- **El prefetch del App Router tiene precio.** Cada charla que Next se trae por
  las dudas son 5 consultas, aunque nadie la abra: en unos pocos clics se
  midieron ~21 renders completos. Hace que el clic se sienta instantáneo (8 a
  12ms contra ~650ms de servidor), así que hoy NO es un problema de velocidad,
  es de carga sobre Supabase. Se controla con `prefetch={false}` en los links,
  a cambio de perder el clic instantáneo. Es un canje, no un arreglo.
- ~~`schema.ts` desincronizado~~ **HECHO** (`e1d85ee`): declara `estado`,
  `asignado_a` y `autor_id`. Y quedó escrito arriba del archivo que el DDL lo
  manda `supabase/migrations`: **no correr `db:generate` ni `db:migrate`**,
  emitirían ALTERs para crear columnas que ya existen.

## El paso 0 es el único con riesgo de verdad

Hay 4 tenants vivos con sus conversaciones, leads y pedidos. Y `CLAUDE.md`
avisa que **el push a `main` deploya solo los 5 proyectos**, así que el orden
es sagrado:

```
1. crear el proyecto de Supabase y habilitar pgvector
2. volcar Neon y restaurar en Supabase
3. VERIFICAR fila por fila que los 4 tenants estén completos
4. cambiar DATABASE_URL en Vercel
5. recién ahí el código
```

**Y no se borra Neon hasta que Supabase haya andado unos días.** Es la red de
seguridad: si algo sale mal, se vuelve cambiando una variable de entorno.

## Lo que NO hay que rehacer

`packages/db/src/schema.ts` ya tiene las 7 tablas y **el esquema no cambia**:
Supabase es Postgres, Drizzle es el mismo, las migraciones son las mismas. Lo
que se suma son tablas nuevas, no un rediseño.

---

## Modo TDD

A resolver cuando se apruebe. El core no tiene tests hoy; para el panel, con
sesión y datos de personas reales, **sí conviene** tener al menos los del
aislamiento por tenant: una query sin `tenant_id` no es un bug, es filtrar
datos de un cliente a otro (§3).

## Lo que NO entra en esta reestructuración

- El contenido de redes: ya se fue a `../vexter-redes/`.
- Los videos de fútbol y la pieza de las 24hs: siguen pausados allá.
