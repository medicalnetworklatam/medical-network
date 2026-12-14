import type { SceneDef } from './steps.ts'

/* What each scene shows, following the "On screen" notes of GUION.md.
   Each `at` is a share of the scene's length (0 = start, 1 = end), so the
   steps stretch when the voice makes a scene longer or shorter. Box names
   come from the screenshot script (public/screens/<screen>.json). */

export const SCENES: Record<number, SceneDef> = {
  // 1 · Bienvenida: the wordmark on teal; the window slides in with the login screen
  1: {
    intro: 0.5,
    steps: [{ at: 0, shot: '01-entrar' }],
  },

  // 2 · Entrar: the two fields, then "¿Olvidaste tu contraseña?"
  2: {
    steps: [
      { at: 0, shot: '01-entrar' },
      { at: 0.06, shot: '02-entrar-datos', focus: ['email', 'password'], highlight: ['email'], label: 'Tu correo' },
      { at: 0.3, shot: '02-entrar-datos', focus: ['email', 'password'], highlight: ['password'], label: 'Tu contraseña' },
      { at: 0.56, shot: '02-entrar-datos', focus: ['password', 'forgot'], highlight: ['forgot'], label: '¿La olvidaste?', pointer: 'forgot' },
      { at: 0.75, shot: '02-entrar-datos', focus: ['password', 'forgot'], highlight: ['forgot'], label: 'Te llega un enlace nuevo', pointer: 'forgot', click: true },
    ],
  },

  // 3 · Tu nombre: both fields filled in, then how others see the name
  3: {
    steps: [
      { at: 0, shot: '03-perfil' },
      { at: 0.08, shot: '03-perfil', focus: ['first', 'last'], highlight: ['first', 'last'], label: 'Tu nombre y tus apellidos', labelAt: 'first' },
      { at: 0.5, shot: '03-perfil', focus: ['last', 'preview'], highlight: ['preview'], label: 'Así te ven los demás' },
    ],
  },

  // 4 · Tu estado: click Baden-Württemberg, confirm; then "Busca tu ciudad" and "No lo sé"
  4: {
    steps: [
      { at: 0, shot: '04-estado-mapa' },
      { at: 0.08, shot: '04-estado-mapa', focus: ['map'], pointer: 'bw', click: true },
      { at: 0.2, shot: '04-estado-elegido', focus: ['map'], highlight: ['bw'], label: 'Baden-Württemberg' },
      { at: 0.32, shot: '04-estado-elegido', pointer: 'next', click: true },
      { at: 0.42, shot: '04-estado-confirmar', focus: ['dialog'], maxZoom: 1.5, highlight: ['question'], label: 'Confirma tu estado' },
      { at: 0.66, shot: '04-estado-mapa', focus: ['search'], maxZoom: 1.6, highlight: ['search'], label: 'Busca tu ciudad' },
      { at: 0.82, shot: '04-estado-mapa', focus: ['map', 'unsure'], highlight: ['unsure'], label: '¿No lo sabes?', pointer: 'unsure' },
    ],
  },

  // 5 · Novedades: the column's sections one after another, then the list
  // (pinned post, blue and orange date cells, the mosaic), a post, its
  // photo and PDF, its comments
  5: {
    steps: [
      { at: 0, shot: '05-novedades' },
      { at: 0.03, shot: '05-novedades', highlight: ['rowNovedades'], label: 'El menú', labelAt: 'rowNovedades' },
      { at: 0.08, shot: '05-novedades', highlight: ['rowExpediente'] },
      { at: 0.12, shot: '05-novedades', highlight: ['rowDocumentos'] },
      { at: 0.16, shot: '05-novedades', highlight: ['rowCurriculum'] },
      { at: 0.2, shot: '05-novedades', highlight: ['rowChat'] },
      { at: 0.24, shot: '05-novedades', highlight: ['rowContacto'] },
      { at: 0.29, shot: '05-novedades', highlight: ['pinnedChip'], label: 'Fijada: arriba de todo' },
      { at: 0.38, shot: '05-novedades', scroll: 'bwPost', highlight: ['bwDate'], label: 'Tu estado: azul' },
      { at: 0.48, shot: '05-novedades', scroll: 1250, highlight: ['generalDate'], label: 'Todos los estados: naranja' },
      { at: 0.58, shot: '05-novedades', scroll: 'bwPost', highlight: ['mosaic'], label: 'Fotos y PDF', pointer: 'bwTitle', click: true },
      { at: 0.68, shot: '05-novedad', focus: ['photo', 'pdf'], highlight: ['photo', 'pdf'], label: 'Ábrelos aquí', labelAt: 'pdf' },
      { at: 0.84, shot: '05-novedad', scroll: 'comments', highlight: ['comments', 'commentBox'], label: 'Deja tu comentario', labelAt: 'commentBox' },
    ],
  },

  // 6 · Mi expediente: Resumen, block 1, a step's Dónde and Plazo, a tick
  // turning green, a "No aplica" step, the blue dot and the note, Tus dudas
  6: {
    steps: [
      { at: 0, shot: '06-expediente' },
      { at: 0.06, shot: '06-expediente', focus: ['now', 'progress'], highlight: ['now'], label: 'Ahora mismo' },
      { at: 0.15, shot: '06-expediente', focus: ['now', 'progress'], highlight: ['progress'], label: 'Cuánto llevas' },
      { at: 0.23, shot: '06-expediente', pointer: 'tabBlock1', click: true },
      { at: 0.29, shot: '06-bloque1', focus: ['step1'], highlight: ['step1Where'], label: 'Dónde y en cuánto tiempo' },
      { at: 0.41, shot: '06-bloque1', scroll: 'habil', focus: ['habil'], highlight: ['habilCheck'], label: 'Márcalo', pointer: 'habilCheck', click: true },
      { at: 0.5, shot: '06-bloque1-marcado', scroll: 'habil', focus: ['habil'], highlight: ['habilCheck'], label: 'Hecho' },
      { at: 0.58, shot: '06-bloque1-marcado', scroll: 'noAplica', focus: ['noAplica'], highlight: ['noAplica'], label: 'No aplica en tu caso', labelAt: 'noAplicaTag' },
      { at: 0.68, shot: '06-bloque1-marcado', scroll: 'habil', highlight: ['dot', 'note'], label: 'Nota para ti', labelAt: 'note' },
      { at: 0.84, shot: '06-dudas', focus: ['box'], highlight: ['box'], label: 'Tus dudas para la llamada' },
      { at: 0.9, shot: '06-dudas-escrita', focus: ['box'], highlight: ['box'], label: 'Tus dudas para la llamada' },
    ],
  },

  // 7 · Mis documentos: the cards with each PDF's first page; a click opens one
  7: {
    steps: [
      { at: 0, shot: '07-documentos' },
      { at: 0.08, shot: '07-documentos', focus: ['grid'], maxZoom: 1.7, highlight: ['first', 'second'], label: 'Tus documentos', labelAt: 'grid' },
      { at: 0.45, shot: '07-documentos', focus: ['grid'], maxZoom: 1.7, pointer: 'first', click: true },
      { at: 0.62, shot: '07-documento-abierto' },
    ],
  },

  // 8 · Mi currículum: the step bar, "Sin huecos" turning green, the button
  8: {
    steps: [
      { at: 0, shot: '08-curriculum-huecos' },
      { at: 0.05, shot: '08-curriculum-huecos', focus: ['steps'], maxZoom: 1.6, highlight: ['steps'], label: '4 pasos' },
      { at: 0.28, shot: '08-curriculum-huecos', scroll: 'check', focus: ['check'], maxZoom: 1.4, highlight: ['check'], label: 'Mes por mes' },
      { at: 0.4, shot: '08-curriculum-sin-huecos', scroll: 'check', focus: ['check'], maxZoom: 1.4, highlight: ['check'], label: 'Sin huecos' },
      { at: 0.6, shot: '08-curriculum-enviar', focus: ['steps', 'send'], highlight: ['send'], label: 'Enviar al equipo MNL', pointer: 'send' },
    ],
  },

  // 9 · El chat de tu estado: a few messages; the "Equipo MNL" tag
  9: {
    steps: [
      { at: 0, shot: '09-chat' },
      { at: 0.06, shot: '09-chat', highlight: ['rowChat'], label: 'El chat de tu estado', labelAt: 'rowChat' },
      { at: 0.42, shot: '09-chat', focus: ['staffMessage'], maxZoom: 1.6, highlight: ['staffTag'], label: 'Equipo MNL' },
    ],
  },

  // 10 · Contacto y cierre: the WhatsApp button; then the wordmark: "Nos vemos en Alemania"
  10: {
    outro: 0.62,
    steps: [
      { at: 0, shot: '10-contacto' },
      { at: 0.04, shot: '10-contacto', highlight: ['rowContacto'], label: 'Contacto', labelAt: 'rowContacto' },
      { at: 0.16, shot: '10-contacto', focus: ['whatsapp', 'email'], highlight: ['whatsapp'], label: 'WhatsApp' },
      { at: 0.38, shot: '10-contacto', focus: ['whatsapp', 'email'], highlight: ['email'], label: 'Correo' },
    ],
  },
}
