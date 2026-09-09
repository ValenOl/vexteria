import { defineConfig } from 'astro/config'

/**
 * site-kit NO es un sitio: es la librería de componentes que comparten el
 * sitio propio y las tres demos. Este archivo existe por un solo motivo:
 * `astro check` necesita una raíz de proyecto Astro para poder mirar los
 * `.astro` POR DENTRO.
 *
 * Antes de esto el paquete tenía `"typecheck": "echo ..."` y salía 0 siempre.
 * El comentario que traía era falso: `astro check` de cada sitio solo mira el
 * `src/` de ESE sitio, así que los componentes compartidos se validaban únicamente
 * desde el call site (sus props) y nunca por dentro. Un error en `Head.astro`
 * o en `ChatWidget.astro` pega en los cuatro sitios a la vez.
 *
 * Se descartó que `apps/site` incluyera los `.astro` de site-kit en su glob:
 * acoplaría el paquete a uno de sus consumidores.
 *
 * `astro check` avisa "Missing pages directory: src/pages" y está bien que lo
 * haga: acá no hay páginas y nunca las va a haber. Es un WARN, no rompe nada.
 */
export default defineConfig({})
