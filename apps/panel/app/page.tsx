import { redirect } from 'next/navigation'

/* La raíz no muestra nada propio: el home del panel es la bandeja. */
export default function Raiz() {
  redirect('/bandeja')
}
