# Los 6 defectos de la pieza "24hs" · 2026-09-21

Valentín rechazó las dos entregas: *"salió todo desastroso, los videos están
bugueados, se interponen texto"*. Tiene razón. Esto es el barrido del mp4
entregado (`Escritorio/Redes/Instagram/24hs/vexter-24hs-feed-1080x1350.mp4`),
mirado cada 3 segundos, con la causa de cada cosa.

**Los archivos entregados NO sirven.** No los subas.

---

## D1 · El titular queda escrito ENCIMA del celular · el que él vio

En el segundo 7, "Alguien quiere anotarse." está cruzando el borde de arriba
del celular, medio transparente, ilegible.

**Causa**: le puse un tope a cuánto sube el celular (`topeArriba`), pero lo
calculé contra el titular de UNA línea. El titular del primer tramo tiene dos
líneas (`03:47.` arriba y la frase abajo) y además los titulares salen con un
`translateY` de hasta 26 px. El tope quedó corto.

**Lo que hay que hacer**: el titular y el celular no pueden compartir una
franja de alto. O el titular se va antes de que el celular suba, o el celular
tiene un techo duro medido contra el titular MÁS ALTO, no contra el promedio.

---

## D2 · El reloj salta para atrás

La tabla de horas es: 03:47 → 09:12 → 14:30 → 19:05 → 23:58 → **03:47**.

Los cinco cambios pasan entre el segundo 14,2 y el 19,0: **4,8 segundos para
cinco saltos.** No se alcanza a leer ninguno, y el último vuelve a 03:47, que
se lee como un error y no como "pasó un día entero".

**Causa**: quise cerrar el círculo volviendo a la hora del principio. Visto en
video no se entiende: se lee como que el reloj está roto.

**Lo que hay que hacer**: menos saltos y más lentos. Dos o tres horas, con al
menos 1,5 s cada una, y terminar de día, no volviendo a la madrugada.

---

## D3 · La conversación se congela y el video se muere

Del segundo 13 al 22 el chat es **exactamente el mismo**: los cinco mensajes
quietos. En todo el tramo de "A cualquier hora del día" lo único que se mueve
es el reloj.

**Causa**: escribí una sola conversación de 5 mensajes que termina en el
segundo 11,6, y después no pasa nada durante 10 segundos, que es casi la mitad
del video.

**Lo que hay que hacer**: si el tramo dice "a cualquier hora", tiene que
mostrar OTRA conversación, de otra persona, a otra hora. Eso es lo que prueba
el punto. Con el chat congelado no prueba nada.

---

## D4 · El celular y el robot se superponen

En el segundo 19 están los dos en cuadro, y el robot encima del celular.

**Causa**: el celular se va entre 18,4 y 20,0 y el robot entra entre 17,6 y
19,0. Se pisan un segundo y medio.

**Lo que hay que hacer**: que el robot no empiece a entrar hasta que el
celular haya salido del cuadro.

---

## D5 · Cuatro segundos de casi nada al principio

En los segundos 1 y 4 el celular está apagado y apenas se adivina en la
penumbra. Son 4 de 22 segundos, casi un quinto del video, sin nada que mirar
más que un titular.

**Causa**: copié los tiempos del film, que tiene sonido y puede sostener un
arranque atmosférico. Esta pieza es muda: el arranque lento no lo sostiene
nada.

**Lo que hay que hacer**: que el celular esté encendido y con la primera
pregunta mucho antes. El gancho tiene que estar en el cuadro 0.

---

## D6 · La pantalla se ve como un rectángulo gris al encenderse

En el segundo 4, mientras el widget aparece (fundido de 3,5 a 4,3), se ve un
rectángulo gris plano sin contenido.

**Causa**: el fundido es de opacidad sobre un fondo blanco, así que a mitad de
camino es gris.

**Lo que hay que hacer**: que la pantalla se encienda con el contenido ya
puesto, o que el encendido sea de brillo y no de opacidad.

---

# La causa de fondo, que es una sola

**Verifiqué cuadros sueltos y nunca miré el video entero.** Los seis defectos
se ven en un barrido de ocho cuadros que tardó veinte segundos en armarse, y
lo hice DESPUÉS de entregar.

Chequear tres instantes elegidos por mí no es verificar: es confirmar lo que
ya suponía. Lo que hay que hacer, antes de decir que algo está listo:

1. barrido del mp4 cada 2 segundos, los dos formatos;
2. mirarlo entero de corrido;
3. y recién ahí entregar.

# Próximo paso

Arreglar D1 a D6 sobre `tools/remotion/src/Veinticuatro.tsx`, y ANTES de
volver a entregar, el barrido completo de los dos formatos.
