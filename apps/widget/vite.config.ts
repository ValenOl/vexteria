import { defineConfig } from 'vite'

/**
 * El widget se compila como IIFE, no como módulo ES.
 *
 * ¿Por qué? Porque se embebe con un `<script src>` común y silvestre en sitios
 * de terceros que pueden ser de 2014. Un `type="module"` ahí es pedirle
 * problemas al cliente. Un IIFE anda en todos lados.
 */
export default defineConfig({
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
