# CLAUDE.md — cómo se trabaja en este repo

> Reglas de trabajo, entorno y verificación. Lo que hay que saber ANTES de tocar
> nada. El negocio y el producto están en `AGENTS.md`.

## Dónde está cada cosa

| Archivo | Qué guarda | Cada cuánto cambia |
|---|---|---|
| `AGENTS.md` | Negocio y producto: qué es esto, arquitectura innegociable, stack, el pedido de turno, economía unitaria, guardas de seguridad, rubros, reglas de marketing (§7), protocolo de trabajo | Poco. Solo cuando cambia una regla |
| `docs/estado.md` | Estado del código: qué hay en producción, roadmap, detalle del core / widget / demos, gotchas, historial de despliegue | Todas las semanas |
| `docs/decisiones.md` | El registro de decisiones, por fecha y por letra | Cada decisión nueva |
| `CLAUDE.md` (este) | Entorno, verificación, commits | Cuando cambia una trampa o un comando |

**La numeración de `AGENTS.md` está congelada.** 25 archivos de código citan
secciones por número (`§3` el stack, `§4` la economía, `§5` las guardas, `§7` el
marketing) y decisiones por letra (`decisión G`, `decisión A1`). Renumerar,
reordenar o renombrar rompe esos comentarios de golpe: no se hace. Por eso §8, §9 y
§11 siguen figurando en `AGENTS.md` como muñón que apunta al archivo nuevo.

Las dos secciones que más se citan desde el código:

- **`AGENTS.md` §2, Decisiones de arquitectura (INNEGOCIABLES)**: no se discuten
  en una sesión suelta.
- **`AGENTS.md` §5, Guardas de seguridad (BLOQUEANTE)**: las 5 guardas y su orden.
  `scripts/verificar.sh` y `apps/core/src/lib/prompt.ts` las citan por número.

No se duplican acá. Se leen allá.

## El contenido de redes NO está en este repo

Desde el 2026-09-21, todo el marketing y la fábrica de videos viven en el repo
hermano **`../vexter-redes/`**: `video-factory/`, `remotion/`, el playbook de
marketing y las tareas de contenido.

**Este repo es sólo el producto**: core, demos, sitio y base de datos.

Se separó porque se sumó otra persona al proyecto y conviene poder dar acceso a
uno sin dar acceso al otro. De paso el repo bajó de 4,3 GB a 16 MB: la fábrica
arrastraba 3,2 GB de cuadros de render sin versionar.

Lo único de negocio que quedó en `tools/` es `prospectos/`, que arma la lista
de contactos desde Google Places. Eso es prospección comercial, no contenido.

## Trampas del entorno (WSL sobre `/mnt/c`)

Este repo vive en `/mnt/c/...`, o sea en el disco de Windows visto desde WSL. El
I/O es lento y eso rompe cosas que en cualquier otra máquina andan.

**1. El dev server de Astro se CAE a los 30 segundos.** Leyendo `/mnt/c` se muere
solo. No es tu cambio, no es el puerto ocupado. Se trabaja con build estático, un
puerto por demo:

```bash
cd apps/demo-odonto && npx astro build && (cd dist && python3 -m http.server 4321) &
cd apps/demo-gym    && npx astro build && (cd dist && python3 -m http.server 4322) &
cd apps/demo-inmo   && npx astro build && (cd dist && python3 -m http.server 4323) &
```

| Demo | Puerto | Tenant |
|---|---|---|
| Consultorio Del Valle | 4321 | `demo-odonto-delvalle` |
| Gimnasio Forma | 4322 | `demo-gym-forma` |
| Inmobiliaria Norte | 4323 | `demo-inmo-norte` |

El core sí levanta normal: `pnpm --filter @vexteria/core dev` en el `:3001`.

**2. Cada `astro check` tarda entre 40 segundos y 5 minutos.** Son 8 paquetes: un
`pnpm typecheck` completo puede irse a varios minutos. No lo mates pensando que se
colgó, y no lo corras en loop.

**3. El push SÍ deploya, y deploya los 6 proyectos de una.** Los 6 (`vexteria-core`,
`vexteria-site`, `vexteria-panel` y las 3 demos) están conectados a
`github/ValenOl/vexteria` en la branch `main`, cada uno con su `rootDirectory`. Un
`git push` a `main` dispara 6 builds de producción. No hace falta `vercel deploy`
para nada: si lo corrés igual, deployás dos veces el mismo commit. (El panel se
sumó el 2026-09-28: `panel.vexter.com.ar`.)

Esta trampa estuvo escrita al revés hasta el 2026-09-11, y se "corrigió" mal una
vez antes (el 09-05). Así que no le creas ni a este párrafo: verificalo, tarda 20
segundos. Desde la raíz del monorepo, y cambiando el nombre del proyecto:

```bash
# ¿tiene Git conectado? (mirá el campo "link")
npx vercel api /v9/projects/vexteria-core

# ¿de dónde salieron los últimos deploys? (mirá "source": git o cli)
npx vercel api '/v6/deployments?limit=10&target=production'
```

Ojo con `vercel project inspect`: es lo que se usó para concluir que NO había Git,
y la conclusión salió mal. La fuente de verdad es la API.

**Y por eso mismo, si el cambio toca la base, el orden es sagrado:**

```bash
pnpm db:migrate   # 1. PRIMERO la base
pnpm db:seed      # 2. si cambiaron prompts o tools de los tenants
git push          # 3. recién ahí el código, que deploya solo
```

Con Git conectado esto es MÁS peligroso que antes, no menos: el push no te espera.
Deployar antes de migrar tira TODO el chat, no solo el panel: el core hace
`select()` de la tabla `tenants` entera, Postgres tira `42703` y cada `/v1/chat`
responde 500.

El detalle completo, con el porqué de cada trampa, está en `docs/estado.md`.

## Verificación antes de commitear

Las dos, desde la raíz, las dos en verde:

```bash
pnpm typecheck   # 12/12
pnpm build       # 8/8
```

`pnpm typecheck` corre `scripts/guardia-checks.mjs` ANTES de turbo. Esa guarda
existe porque un typecheck puede mentir: si un paquete no tiene el script, turbo lo
saltea y reporta verde igual. La guarda verifica que los 12 checks existan de
verdad antes de dejar que el comando diga que pasó.

Además, cuando algo falla en runtime, en este orden:

1. `pnpm check:env` para ver si están las credenciales.
2. `pnpm check:gemini` para ver el auth de Vertex, el crédito y qué modelos responden.
3. **Mirar el log del servidor.** `streamText` mete los errores del modelo DENTRO
   del stream: la persona ve una burbuja vacía y el navegador no muestra nada. El
   log es el único lugar donde está la verdad.
4. `ss -lptn 'sport = :3001'` porque un server viejo colgado responde con config
   vieja y parece que tus cambios no surten efecto. No uses `pkill -f "tsx.*server.ts"`:
   el patrón matchea la línea de comando del propio bash y te mata el shell.

## Commits

- **Conventional commits, en español**: `feat:`, `fix:`, `docs:`, `refactor:`,
  `chore:`. El scope entre paréntesis cuando ayuda: `feat(site):`, `fix(widget):`.
- **Sin `Co-Authored-By` y sin ninguna atribución de IA.** Ninguna línea de
  "Generated with", ningún trailer. Los commits los firma Valentín.
- Nada de secretos en el repo. Van en variables de entorno, y nunca en el frontend.
- No commitear con el build o el typecheck en rojo.

## Lo que YA funciona, no lo toques

- Core multi-tenant con las 5 guardas de `AGENTS.md` §5 probadas contra servicios reales.
- Widget embebible, 14.4 KB / 5.0 KB gzip, aislado con Shadow DOM.
- Cadena de modelos con respaldo automático.
- Contabilidad real de tokens y costo en `usage_daily`.
- Los 4 tenants cargados en Supabase (se mudaron de Neon el 2026-09-24; Neon se borró el 2026-09-28).

## Cuándo usar SDD

El criterio vive en `AGENTS.md` §10 y no cambia: si el cambio toca el contrato del
core, lleva más de un día, o revertirlo dolería, va con SDD. Si no, se hace y se
registra. Un proceso abandonado es peor que no tener proceso.

## Al cerrar la sesión

1. Tildar lo hecho y actualizar "🌅 ARRANCÁ ACÁ" en `docs/estado.md`.
2. Agregar fila en `docs/decisiones.md` si se decidió algo, con el porqué.
3. Tocar `AGENTS.md` solo si cambió una regla permanente (stack §3, costos §4).
4. Guardar en engram lo que sea descubrimiento, bug o decisión.
