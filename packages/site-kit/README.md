# @vexteria/site-kit

Lo que comparten TODOS los sitios de Vexter IA.

## La regla para decidir qué entra acá

> **Si el visitante lo puede ver, probablemente no va en el kit.**

Acá vive la plomería: el embebido del chat, el aviso de demo, la estructura del
`<head>`, el SEO. Nada de eso cambia entre un consultorio y un gimnasio.

Lo que **NO** entra: tipografías, paleta, textos, fotos, el hero, las secciones,
la tabla de precios. Todo eso es la identidad de cada sitio, y si se comparte,
los tres se ven iguales y el prospecto piensa "plantilla". Ahí perdés el precio.

## Por qué es tan chico

Se extrajo el 2026-09-02, con un solo sitio construido. Entró **únicamente lo
que ya estaba fijado por una decisión** y por lo tanto no puede variar:

| Pieza | Decisión que la fija |
|---|---|
| `ChatWidget.astro` | A4: un solo tag, siempre igual. Solo cambia el slug |
| `DemoNotice.astro` | §7: regla de honestidad, innegociable |
| `AskChip.astro` | Contrato del widget: `data-vexter-ask` |
| `Head.astro` | Misma estructura de SEO para todos |
| `MapEmbed.astro` | G: el cliente pasa la dirección, nadie copia un iframe |

El resto espera. Con un solo ejemplo no se diseña una buena abstracción: queda
con la forma del primer sitio metida adentro. Se construye el segundo sitio a
mano, se mira **qué se duplicó de verdad**, y recién eso se extrae.

Si esto empieza a llenarse de opciones y banderas, algo salió mal. No es un
framework. Son cinco componentes.
