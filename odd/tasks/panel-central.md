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
pages-vexteria/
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
- los dos leen `packages/db`, así que **no hay dos verdades**.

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
| **1** | `apps/panel` en Next.js, con sesión, leyendo `packages/db` | Sin esto no hay dónde poner nada |
| **2** | La bandeja de tres columnas con el canal web | Ya hay conversaciones reales para mostrar |
| **3** | Los campos que faltan: canal, estado, asignado a, usuarios | Migración chica, y la necesita el paso 4 |
| **4** | Que el humano pueda responder desde la bandeja | Acá el panel pasa de mirar a servir |
| **5** | Perfil y usuarios | Cuando entra la otra persona |
| **6** | Retirar `/admin` del core | Recién cuando el panel lo reemplace de verdad |
| **7** | WhatsApp como canal | Cuando Meta apruebe |

---

# LAS DOS DECISIONES QUE NECESITAN TU PALABRA

`AGENTS.md` §2 dice que las decisiones de arquitectura **no se discuten sin una
decisión explícita registrada en §9**. Estas dos son de esas, así que no escribo
código hasta que las definas. La próxima letra libre en `docs/decisiones.md` es
la **O**.

## Decisión 1 · ¿Supabase o seguimos con Neon?

Dijiste "PostgreSQL (puede ser supabase)". Hoy §3 tiene **Neon + pgvector**
elegido y en producción con los 4 tenants.

**Mi recomendación: quedarnos con Neon.** Por qué:

- La base **ya está andando** con los tenants, las conversaciones, los leads y
  los pedidos. Migrarla es riesgo puro sin ganancia de producto.
- Lo que de verdad tiene Supabase y Neon no es **Auth**. Pero el panel tiene
  hoy un usuario y mañana dos: eso no justifica migrar una base productiva.
- **pgvector lo tienen los dos**, así que para el RAG del Nivel 2 da igual.
- Neon y Vercel ya están conectados y deployando.

**Cuándo sí valdría la pena**: si el panel va a tener muchos usuarios con roles,
o si querés realtime (que los mensajes nuevos aparezcan sin refrescar) sin
montarlo a mano. Supabase te da las dos cosas de fábrica. Si la bandeja tiene
que actualizarse en vivo, ese argumento pesa de verdad y lo reconsidero.

## Decisión 2 · ¿El panel reemplaza al `/admin` del core?

Hoy `apps/core/src/routes/admin.ts` es el panel de leads y **funciona**.

**Mi recomendación: sí, pero al final.** El panel nuevo se construye al lado, y
`/admin` se retira recién cuando el panel haga todo lo que hace hoy. Apagarlo
antes te deja sin forma de ver los leads mientras el panel está a medio hacer.

---

## Modo TDD

A resolver cuando se apruebe. El core no tiene tests hoy; para el panel, con
sesión y datos de personas reales, **sí conviene** tener al menos los del
aislamiento por tenant: una query sin `tenant_id` no es un bug, es filtrar
datos de un cliente a otro (§3).

## Lo que NO entra en esta reestructuración

- El contenido de redes: ya se fue a `../vexter-redes/`.
- Los videos de fútbol y la pieza de las 24hs: siguen pausados allá.
