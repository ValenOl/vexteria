import { defineConfig } from 'astro/config'

/**
 * El sitio propio de Vexter IA. Astro por A2, igual que los sitios de cliente.
 *
 * Diferencia con las demos: este SÍ se indexa. Es el único sitio del proyecto
 * que tiene que aparecer en buscadores (y en los de IA), así que lleva `site`
 * para las URLs canónicas y el sitemap.
 */
export default defineConfig({ site: 'https://vexter.com.ar' })
