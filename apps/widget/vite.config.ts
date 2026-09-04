import { transform } from 'esbuild'
import { defineConfig, type Plugin } from 'vite'

/**
 * Minifica el CSS que vive dentro de `styles.ts`.
 *
 * El widget no importa un `.css`: los estilos son un template string que se
 * inyecta en el Shadow DOM. Para esbuild eso es texto y nada más, así que lo
 * copiaba tal cual al bundle — comentarios, sangría y saltos de línea incluidos.
 * Eran ~8 KB de los 17 que pesaba el archivo servido.
 *
 * Este plugin lo pasa por el minificador de CSS de esbuild antes de que se
 * empaquete. En el repo los estilos siguen comentados y legibles, que es como
 * tienen que estar; al cliente le viaja la versión apretada.
 *
 * No se le pasa `target`: por defecto es `esnext` y así no downlevelea
 * `color-mix()` ni `@media (prefers-color-scheme)` a algo más viejo y más largo.
 */
function minifyCss(): Plugin {
  return {
    name: 'vexter-minify-css',
    // `pre` para que corra antes de que el plugin de TypeScript se lo lleve.
    enforce: 'pre',
    async transform(code, id) {
      if (!id.endsWith('/styles.ts')) return null

      const match = code.match(/export const css = `([\s\S]*?)`\s*$/)
      if (!match) {
        // Si alguien cambia la forma del archivo, mejor romper el build acá que
        // publicar el widget sin estilos y enterarse por un cliente.
        this.error('no encontré `export const css = ` en styles.ts')
        return null
      }

      const { code: min } = await transform(match[1]!, { loader: 'css', minify: true })
      // El CSS minificado no debería traer backticks ni `${`, pero si algún día
      // entra un `content: "\`"` el string tiene que seguir siendo válido.
      const safe = min.trim().replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${')

      return { code: `export const css = \`${safe}\`\n`, map: null }
    },
  }
}

/**
 * El widget se compila como IIFE, no como módulo ES.
 *
 * ¿Por qué? Porque se embebe con un `<script src>` común y silvestre en sitios
 * de terceros que pueden ser de 2014. Un `type="module"` ahí es pedirle
 * problemas al cliente. Un IIFE anda en todos lados.
 */
export default defineConfig({
  plugins: [minifyCss()],
  build: {
    lib: {
      entry: 'src/index.ts',
      name: 'VexterChat',
      formats: ['iife'],
      fileName: () => 'chat.js',
    },
    // Presupuesto de tamaño: si esto se dispara, algo entró que no debía.
    chunkSizeWarningLimit: 20,
    minify: 'esbuild',
    target: 'es2020',
  },
})
