# Ordenar AGENTS.md

**Objetivo:** que `AGENTS.md` quede con lo permanente y correcto, sin romper la
numeración que cita el código.

**Problema:** el archivo se pudrió por mantenimiento. Mezcla reglas permanentes
con historia, mediciones y el playbook de Instagram; tiene datos viejos que se
contradicen entre secciones; y §10 duplica `CLAUDE.md`.

**Restricciones (no negociables):**
- No se renumera, reordena ni renombra ninguna sección `## N.` (26 archivos citan
  §3, §4, §5, §7, §9, §11). Los muñones §8, §9, §11 quedan.
- Lo que el código cita tiene que seguir en su sección:
  - §3: regla de `tenant_id` y el doble uso de `usage_daily`.
  - §4: costos del modelo, precios de venta, los 3 niveles de producto.
  - §5: las guardas.
  - §7: regla de honestidad, demos sin indexar, persona atrás de la marca.
- Solo documentación. Nada de código. Sin push.

**Datos verificados el 2026-09-17:**
- Los 4 tenants usan `gemini-2.5-flash` (`packages/db/src/seed.ts` 113, 238, 384, 490).
  El default del env sigue siendo `flash-lite` (`apps/core/src/env.ts:30`).
- Dominio: `vexter.com.ar`. La carpeta del sitio es `apps/site`, no `apps/web`.
- No hay integración con Google Calendar. El único tool de agenda es `agendar_llamada`.
- `apps/widget/dist/chat.js` pesa 17,6 KB (presupuesto 15 KB).
- Thinking se apaga con `thinkingBudget: 0` (`apps/core/src/routes/chat.ts`).
- Verificación real: `pnpm typecheck` + `pnpm build`, no `npm run build`.

**Modo TDD:** no aplica (solo docs). Checks: lectura estructural y
`git grep` de los encabezados `## N.` antes y después.

**Estrategia de entrega:** `ask-on-risk`. Forecast ~400 líneas, casi todas movidas.

## Tareas

- [x] **T1** Corregir datos viejos en `AGENTS.md` (encabezado, modelo, §3 estructura
  y Calendar, §4 números de costo, §6 "agenda", dominio, widget, `npm`).
- [x] **T2** Mover el playbook de marketing de §7 a `docs/marketing.md`; en §7 quedan
  honestidad y principio de confianza + puntero.
- [x] **T3** Mover lo perecedero de §3 y §4 (historia de Vertex, privacidad,
  medición de thinking, palancas de costo) a `docs/estado.md` o fusionarlo con lo
  que ya existe ahí; en `AGENTS.md` queda la regla y un puntero.
- [x] **T4** Reemplazar el cuerpo de §10 por un puntero a `CLAUDE.md`,
  conservando la regla de numeración congelada. Actualizar la tabla de `CLAUDE.md`
  si aparece `docs/marketing.md`.

## Progreso y evidencia

- T1: `e6d7bcf` docs: corregir datos viejos de AGENTS.md (§1, §3, §4, §6) · headings iguales: sí · `AGENTS.md`, `odd/tasks/ordenar-agents.md`
- T2: `db54566` docs: mover el playbook de marketing de AGENTS.md a docs/marketing.md · headings iguales: sí · `AGENTS.md`, `docs/marketing.md`, `odd/tasks/ordenar-agents.md`
- T3: `f6122a3` docs: mover historia de Vertex, privacidad y palancas de costo a docs/estado.md · headings iguales: sí · `AGENTS.md`, `docs/estado.md`, `odd/tasks/ordenar-agents.md`
- T4: (pendiente sha) docs: reemplazar §10 de AGENTS.md por puntero a CLAUDE.md · headings iguales: sí · `AGENTS.md`, `CLAUDE.md`, `odd/tasks/ordenar-agents.md`. Nota: se verificó con `git grep` que solo 25 archivos de código citan §N (el 26to, `tools/video-factory/servicio.html`, usa "§ 01" decorativo, sin relación con AGENTS.md); se corrigió el número en AGENTS.md §10 y CLAUDE.md. También se corrigió "45 comentarios" a "esos comentarios" en CLAUDE.md por no poder verificar ese conteo.
