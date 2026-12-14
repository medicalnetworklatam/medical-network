/* The screenshots and the boxes saved next to them (npm run screenshots).
   A new screen in the screenshot script needs its line here too.
   Each scene names a screen by its file name, and a box by the name the
   screenshot script gave it. */

export interface Box { x: number; y: number; width: number; height: number }

export interface ScreenInfo {
  image: string
  address: string
  /** The page's size in CSS pixels */
  width: number
  height: number
  scale: number
  /** The dark column, drawn in place over a scrolling page */
  menu: { image: string; box: Box } | null
  /** Boxes on the page (they scroll with it) */
  boxes: Record<string, Box>
  /** Boxes inside the dark column (they don't scroll) */
  menuBoxes: Record<string, Box>
}

import s0 from '../public/screens/01-entrar.json'
import s1 from '../public/screens/02-entrar-datos.json'
import s2 from '../public/screens/03-perfil.json'
import s3 from '../public/screens/04-estado-confirmar.json'
import s4 from '../public/screens/04-estado-elegido.json'
import s5 from '../public/screens/04-estado-mapa.json'
import s6 from '../public/screens/05-novedad.json'
import s7 from '../public/screens/05-novedades.json'
import s8 from '../public/screens/06-bloque1-marcado.json'
import s9 from '../public/screens/06-bloque1.json'
import s10 from '../public/screens/06-dudas-escrita.json'
import s11 from '../public/screens/06-dudas.json'
import s12 from '../public/screens/06-expediente.json'
import s13 from '../public/screens/07-documento-abierto.json'
import s14 from '../public/screens/07-documentos.json'
import s15 from '../public/screens/08-curriculum-enviar.json'
import s16 from '../public/screens/08-curriculum-huecos.json'
import s17 from '../public/screens/08-curriculum-sin-huecos.json'
import s18 from '../public/screens/09-chat.json'
import s19 from '../public/screens/10-contacto.json'

export const SCREENS = {
  '01-entrar': s0 as ScreenInfo,
  '02-entrar-datos': s1 as ScreenInfo,
  '03-perfil': s2 as ScreenInfo,
  '04-estado-confirmar': s3 as ScreenInfo,
  '04-estado-elegido': s4 as ScreenInfo,
  '04-estado-mapa': s5 as ScreenInfo,
  '05-novedad': s6 as ScreenInfo,
  '05-novedades': s7 as ScreenInfo,
  '06-bloque1-marcado': s8 as ScreenInfo,
  '06-bloque1': s9 as ScreenInfo,
  '06-dudas-escrita': s10 as ScreenInfo,
  '06-dudas': s11 as ScreenInfo,
  '06-expediente': s12 as ScreenInfo,
  '07-documento-abierto': s13 as ScreenInfo,
  '07-documentos': s14 as ScreenInfo,
  '08-curriculum-enviar': s15 as ScreenInfo,
  '08-curriculum-huecos': s16 as ScreenInfo,
  '08-curriculum-sin-huecos': s17 as ScreenInfo,
  '09-chat': s18 as ScreenInfo,
  '10-contacto': s19 as ScreenInfo,
}

export type ScreenName = keyof typeof SCREENS
