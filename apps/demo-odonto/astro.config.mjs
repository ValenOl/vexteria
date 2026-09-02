import { defineConfig } from 'astro/config'

/**
 * Sitio de la primera demo (decisión A2 de AGENTS.md).
 *
 * Astro y no React: es contenido estático. Se manda HTML puro con 0 JS por
 * defecto, y el único script de la página es el widget del chat, que se carga
 * desde el core. Eso da Lighthouse alto, SEO y citabilidad en buscadores de IA.
 */
export default defineConfig({
  site: 'https://delvalle.vexteria.com',
})
