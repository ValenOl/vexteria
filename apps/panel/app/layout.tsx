import type { Metadata } from 'next'
import { Inter_Tight } from 'next/font/google'
import './globals.css'

/* Inter Tight es la misma familia que usa vexter.com.ar, así que el panel se
   siente parte del producto y no una herramienta ajena. El sitio la combina con
   Instrument Serif para los títulos; acá no hace falta serif: esto es una
   herramienta de trabajo, no una pieza de venta. */
const inter = Inter_Tight({
  variable: '--font-inter-tight',
  subsets: ['latin'],
})

export const metadata: Metadata = {
  title: 'Panel · Vexter IA',
  description: 'Las conversaciones de tu negocio, en un solo lugar.',
  /* El panel es privado y no se indexa. A2 pide Lighthouse 100 y SEO para los
     SITIOS de cliente; esto es lo contrario y por eso la herramienta es otra. */
  robots: { index: false, follow: false },
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="es" className={`${inter.variable} h-full antialiased`}>
      <body className="bg-background text-foreground min-h-full font-sans">{children}</body>
    </html>
  )
}
