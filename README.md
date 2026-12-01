# Vexter IA

Asistentes de IA para negocios chicos y medianos: un chatbot que responde consultas, cotiza y toma pedidos de turno las 24 horas, sobre la información real de cada negocio. Se vende por suscripción mensual y se instala en el sitio del cliente con una sola línea de código.

**En producción:** [vexter.com.ar](https://vexter.com.ar)

Cada demo es un tenant real del sistema y muestra una capacidad distinta:

| Demo | Rubro | Qué demuestra |
|---|---|---|
| [Consultorio Del Valle](https://vexteria-demo-odonto.vercel.app) | Odontología | Contesta con datos reales y toma el pedido de turno |
| [Gimnasio Forma](https://vexteria-demo-gym.vercel.app) | Gimnasio | Razona sobre los planes y recomienda (incluso cuándo el caro no conviene) |
| [Inmobiliaria Norte](https://vexteria-demo-inmo.vercel.app) | Inmobiliaria | Filtra el inventario por varios criterios sin inventar propiedades |

![vexter.com.ar](docs/img/vexter-site.jpg)

## Arquitectura

Un solo backend multi-tenant atiende a todos los clientes: sumar un cliente nuevo es agregar una fila en la tabla `tenants`, no un deploy nuevo.

```
┌─────────────────────────────────────────┐
│  Sitio del cliente (Astro, estático)    │
│  + widget de chat (Shadow DOM)          │
│  o script embebible en una web ajena    │
└──────────────────┬──────────────────────┘
                   │ POST /chat { tenant, mensaje, sesión }  (streaming)
                   ▼
┌─────────────────────────────────────────┐
│  Core (Hono): uno solo para todos       │
│  1. Rate limiting por tenant e IP       │
│  2. Corte por presupuesto diario        │
│  3. Configuración del tenant            │
│  4. RAG sobre su base de conocimiento   │
│  5. LLM con tool calling                │
│  6. Registro de conversación y costos   │
└──────────────────┬──────────────────────┘
                   ▼
     Gemini en Vertex AI (detrás de una interfaz propia)
```

## Decisiones técnicas

- **Aislamiento por tenant en dos capas.** El panel de clientes usa row level security de Postgres (cada negocio ve solo lo suyo, garantizado por la base). El core filtra por `tenant_id` y los tipos de Drizzle hacen que olvidarlo sea un error de compilación. Las políticas se prueban con pgTAP en CI.
- **RAG sin una base vectorial aparte.** Los embeddings (768 dimensiones) viven en la misma Postgres con pgvector y un índice HNSW por similitud coseno.
- **El proveedor de LLM se cambia en un archivo.** El modelo va detrás de una interfaz propia con el Vercel AI SDK; pasar de AI Studio a Vertex AI tocó un solo archivo.
- **Guardas de costo para un endpoint público.** Rate limiting con Upstash Redis (ventana deslizante por tenant e IP), límite de largo por mensaje, y un circuit breaker de presupuesto diario por tenant que corta el servicio y avisa por mail (Resend). La credencial del modelo vive solo en el servidor.
- **Widget embebible liviano.** TypeScript sin framework, con Shadow DOM para que el CSS no choque con la web del cliente, compilado con Vite en modo librería (~18 KB).
- **Sitios estáticos para SEO.** Las páginas de cliente están hechas en Astro (HTML sin JavaScript por defecto); el chat se carga recién cuando hace falta.

## Stack

| Capa | Tecnología |
|---|---|
| Lenguaje y monorepo | TypeScript, pnpm workspaces, Turborepo |
| API | Hono, Zod |
| IA | Vercel AI SDK, Google Vertex AI (Gemini), RAG con pgvector |
| Datos | Supabase (Postgres, Auth, RLS), Drizzle ORM, migraciones versionadas |
| Infraestructura | Vercel, Upstash Redis, Resend |
| Frontend | Astro (sitios), Next.js + React + Tailwind CSS (panel), widget en TypeScript + Vite |
| Calidad | GitHub Actions: typecheck y pruebas de permisos de la base con pgTAP |

## Estructura

```
apps/
  core/          API multi-tenant (Hono)
  panel/         panel para los clientes (Next.js)
  widget/        chat embebible (Vite, modo librería)
  site/          vexter.com.ar (Astro)
  demo-*/        las tres demos (Astro)
packages/
  db/            esquema Drizzle, seed y pruebas de RLS
  shared/        contrato del chat (Zod)
  site-kit/      componentes comunes de los sitios
supabase/        migraciones y políticas
```

## Correr localmente

Requiere Node 22 o superior, pnpm y la CLI de Supabase.

```bash
pnpm install
cp .env.example .env    # completar con las credenciales propias
pnpm db:migrate && pnpm db:seed
pnpm dev
```

`pnpm typecheck` corre los controles de todo el monorepo. Las decisiones de producto y arquitectura están en [`AGENTS.md`](AGENTS.md) y [`docs/decisiones.md`](docs/decisiones.md).

## Autor

Valentín Olivero · [GitHub](https://github.com/ValenOl)
