/**
 * Punto de entrada para Vercel.
 *
 * La app Hono vive en `src/app.ts` y no sabe nada de dónde corre (decisión de
 * §3: sin lock-in de hosting). Este archivo es el único pegamento con Vercel;
 * para mudarse a Cloudflare o Bun se cambia solo esto.
 */
import { handle } from 'hono/vercel'
import { app } from '../src/app.js'

export default handle(app)
