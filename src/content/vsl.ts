/* ------------------------------------------------------------------
   Every text on the draft video sales page (/video, src/pages/Vsl.tsx;
   DECISIONS.md, "Changes on 11 Dec 2026"). Change a text here only.

   Texts shared with the home page are taken straight from
   src/content/home.ts, so both pages always say the same words: a change
   there changes this page too. Texts new on this page are marked [nuevo]:
   the owner must OK each one on the preview, since the page speaks as him.

   The same two marks as in home.ts, read by src/lib/richText.ts, never
   inserted as HTML: **highlighted words** and *German words*.

   "Agenda tu llamada gratuita" (every Calendly button) lives in
   src/pages/home/CallLink.tsx, shared with the home page.

   No claim that can't be proven (UWG): no "el único", no number of
   doctors helped, no guarantee, no countdown, no "solo X cupos".
------------------------------------------------------------------- */

import { home } from './home.ts'

export const vsl = {
  topBar: {
    name: home.header.name,
    question: '¿Ya eres cliente?', // the home page's words, without the mark
    login: home.header.login, // "Entrar"
    myArea: home.header.myArea, // logged in: "Mi área"
  },

  hero: {
    eyebrow: 'Para médicos y odontólogos latinoamericanos', // [nuevo]
    title: 'Cómo homologar tu título y ejercer en Alemania con **un plan claro, paso a paso**.', // [nuevo]
    // [nuevo]
    byline:
      'Con Iván Bruckner, médico ecuatoriano: llegó a Alemania en 2015, obtuvo la *Approbation* en 2017 y hoy trabaja como especialista en un hospital alemán.',
    // [nuevo] the video doesn't exist yet: "7 min" and "con subtítulos"
    // are promises the owner keeps when he records it
    videoNote: 'Video próximamente · 7 min · con subtítulos',
    callNote: home.hero.callNote, // "Dura unos 30 minutos. Sin costo."
    priceLine: 'Ruta *Approbation*: 3.500 €, pago único.', // [nuevo]
  },

  about: home.about, // ¿Quién es tu guía?: the year cards and the paragraph
  phases: home.phases, // Tu ruta en 3 fases
  includes: home.includes, // Qué incluye

  notIncluded: {
    title: 'Qué **no** incluye', // [nuevo]
    // [nuevo]
    items: [
      'No hacemos los trámites por ti.',
      'No es un curso grabado.',
      'Nadie puede garantizar que apruebes los exámenes.',
    ],
  },

  forWhom: {
    yesTitle: 'Para quién **es**', // [nuevo]
    // [nuevo]
    yes: [
      'Tienes tu título de medicina u odontología.',
      'Ya estás seguro de querer venir a Alemania.',
      'Estás dispuesto a aprender alemán y a ejecutar cada paso tú mismo.',
      'Quieres un plan claro y acompañamiento personal.',
    ],
    noTitle: 'Para quién **no es**', // [nuevo]
    // [nuevo]
    no: [
      'Buscas que alguien haga los trámites por ti.',
      'Buscas una garantía de resultado o un plazo fijo.',
      'Todavía no sabes si quieres venir a Alemania.',
      'Prefieres un curso grabado para avanzar solo.',
    ],
  },

  /** Andrea's quote (the first Historias card on the home page) */
  testimonial: home.stories.cards[0],

  price: home.price, // Ruta Approbation: the price section

  call: {
    title: 'Qué pasa en la **llamada**', // [nuevo]
    // [nuevo]
    steps: [
      'Me cuentas tu caso: tu título, tu país y en qué punto estás.',
      'Revisamos juntos tu situación con la herramienta «Mi ruta a la *Approbation*» y vemos qué ruta te corresponde.',
      'Si Ruta *Approbation* encaja contigo, te explico cómo empezar. Si no encaja, te lo digo con honestidad.',
    ],
  },

  faq: home.faq, // the 7 questions

  /** The last section: the home page's closing words around the button */
  final: {
    line: home.price.line, // "Tu homologación necesita una ruta."
    callNote: home.price.callNote, // "Dura unos 30 minutos. Sin costo."
    signoff: home.price.signoff, // "Nos vemos en Alemania"
  },

  footer: home.footer,
}
