# `apps/panel` · el panel central

Next.js 16 (App Router) + Tailwind 4. Es el **paso 4** de
`odd/tasks/panel-central.md`: sesión y el sidebar de dos ítems. La bandeja de
tres columnas es el paso 5 y todavía no está.

```bash
pnpm dev                      # todo el monorepo (turbo compila las deps solo)
pnpm --filter @vexteria/panel dev   # sólo el panel, en http://localhost:3002
```

## La regla que no se rompe (decisión Y)

**El panel NO usa `packages/db`.** Habla con Supabase por `@supabase/ssr`, con la
anon key más la sesión del usuario, así el JWT viaja en cada consulta y **row
level security filtra en la base**.

`getDb()` de `packages/db` conecta con `DATABASE_URL`, que es la credencial de
servicio del core: entra como dueño de las tablas y **RLS no se aplica**. Si el
panel la usara, las políticas de las 9 tablas quedarían decorativas y un olvido
pasaría de ser un bug a ser una fuga de datos entre clientes.

Lo que sí se comparte es la verdad del esquema: `packages/db/src/schema.ts` y
`supabase/migrations/`. Lo que cambia es el transporte.

## Variables

Van en el `.env` de la **raíz** del monorepo, no acá. `next.config.ts` lo carga
de `../../.env` a propósito, para que el repo tenga un solo `.env`.

| Variable | De dónde sale |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ídem. Es pública: no da acceso a nada sola |

## Dónde está cada cosa

| Archivo | Qué hace |
|---|---|
| `proxy.ts` | Refresca la sesión y redirige al login. **Chequeo optimista, no es la autorización.** En Next 16 esto se llama `proxy`, no `middleware` |
| `app/(panel)/layout.tsx` | **La verificación de verdad**, con `getUser()`. Y el sidebar |
| `lib/supabase/servidor.ts` | Cliente para Server Components y Server Actions |
| `lib/supabase/navegador.ts` | Cliente de browser. Sin usar todavía: lo pide el paso 5 |
| `lib/supabase/entorno.ts` | Las dos variables, con un error que se entiende |

## Dos trampas ya pagadas

**`getUser()` y no `getSession()`.** `getSession()` lee la cookie y la cree; en
el servidor eso es confiar en algo que el cliente puede escribir. `getUser()`
verifica contra Supabase. Es LA confusión clásica de `@supabase/ssr`.

**El sidebar son dos ítems y se queda en dos.** Las métricas van en la ficha del
tenant y la configuración adentro del tenant. Si crece a seis, el panel deja de
tener un home.

## Sobre el `AGENTS.md` de esta carpeta

Lo escribe y lo regenera `next dev`. No se borra: sacarlo del diff sólo vuelve a
crear el cambio sin commitear. La fuente de verdad del proyecto sigue siendo el
`AGENTS.md` de la raíz.
