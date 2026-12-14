import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { checkTemplate } from '../../../scripts/checklistTemplate.ts'
import { fakeId } from './ids.ts'

/* The made-up data the fake database answers with. Nothing here is real:
   the client "Lucía Andrade", the other members, the posts, comments,
   documents and chat messages are all invented for the video. The only real
   content is the Baden-Württemberg checklist template, read from the
   owner's own file (content/checklists/bw-medico_drittstaat.json) exactly
   as the site's import script reads it. */

/** The time the browser's clock is stopped at while the screenshots are
    taken: Monday 14 Dec 2026, 10:30 in Germany. Every date below is
    before it, so every post counts as published. */
export const NOW = new Date('2026-12-14T09:30:00Z')

/** Minutes before NOW, as the database's date text */
function ago(minutes: number): string {
  return new Date(NOW.getTime() - minutes * 60_000).toISOString()
}
const HOUR = 60
const DAY = 24 * HOUR

export const LUCIA = {
  id: fakeId('user:lucia'),
  email: 'lucia.andrade@correo.example',
  firstName: 'Lucía',
  lastNames: 'Andrade Pérez',
  state: 'bw',
  route: 'medico_drittstaat',
}

const STAFF_ID = fakeId('user:equipo')

export type Row = Record<string, unknown>
export type Tables = Record<string, Row[]>

/** Which made-up files exist: their storage path, and what kind of
    placeholder picture or PDF the script makes for each. */
export interface FakeFile {
  bucket: string
  path: string
  /** Which placeholder to make (see pictures.ts) */
  picture: string
}

/** What Lucía's account looks like at a given moment of the video */
export interface Stage {
  /** Has she done the name step yet? */
  named: boolean
  /** Has she chosen her state yet? */
  stateChosen: boolean
}

export interface FakeData {
  tables: Tables
  files: FakeFile[]
  /** The answer of the database function expediente_news() (the blue dot) */
  expedienteNews: Row[]
  /** Item IDs of the steps the scenes use */
  steps: Record<string, string>
  /** Post IDs the scenes open */
  posts: Record<string, string>
}

const templatePath = fileURLToPath(new URL('../../../content/checklists/bw-medico_drittstaat.json', import.meta.url))

export function makeData(stage: Stage): FakeData {
  /* ---------- The checklist template (the owner's real file) ---------- */
  const checked = checkTemplate(JSON.parse(readFileSync(templatePath, 'utf8')), 'bw-medico_drittstaat.json')
  if (!checked.plan) throw new Error('The BW template has problems: ' + checked.problems.join('; '))
  const { template, items } = checked.plan
  const steps: Record<string, string> = {}
  const checklistItems = items.map((it) => {
    const id = fakeId('item:' + it.code)
    steps[it.sourceCode] = id
    return {
      id, state: LUCIA.state, route: LUCIA.route, title: it.title, body: it.body,
      sort_order: it.sortOrder, block: it.block, official_number: it.officialNumber,
      sobre_order: it.sobreOrder, donde: it.donde, plazo: it.plazo, aviso: it.aviso,
      caduca: it.caduca, na_default: it.naDefault, na_reason: it.naReason,
      source_code: it.sourceCode, archived: false,
    }
  })

  /* ---------- Lucía ---------- */
  const profiles: Row[] = [{
    id: LUCIA.id,
    email: LUCIA.email,
    first_name: stage.named ? LUCIA.firstName : null,
    last_names: stage.named ? LUCIA.lastNames : null,
    main_state: stage.stateChosen ? LUCIA.state : null,
    route: LUCIA.route,
    plan: 'paid',
    is_admin: false,
  }]

  // Steps she has done (block 1 mostly; bw9 is the one ticked on camera)
  const done = ['n1', 'p1', 'p2', 'f1', 'f3', 'bw8']
  const progress = done.map((code, i) => ({
    user_id: LUCIA.id, item_id: steps[code], done_at: ago((20 - i) * DAY),
  }))

  // The client layer: one step set to "no aplica" by the team (bw16 is
  // already "no aplica" by the template; bw4 and bw5 too), and one
  // personal note (the blue dot)
  const clientItemSettings: Row[] = [
    {
      user_id: LUCIA.id, item_id: steps.bw9, applies: null, reason: null,
      note: 'Lucía: pide en el colegio médico la constancia con fecha de este año. Si te piden una cita, avísanos y te ayudamos con el correo.',
      updated_at: ago(2 * HOUR),
    },
  ]

  /* ---------- News ---------- */
  const posts = {
    welcome: fakeId('post:welcome'),
    antrag: fakeId('post:antrag'),
    webinar: fakeId('post:webinar'),
    tiempos: fakeId('post:tiempos'),
  }
  const newsPosts: Row[] = [
    {
      id: posts.welcome, title: 'Empieza aquí: tu plataforma en tres minutos',
      body: 'Te damos la bienvenida. En este video te mostramos dónde está cada cosa: tus novedades, tu expediente, tus documentos, tu currículum y el chat de tu estado.',
      state: null, published: true, published_at: ago(30 * DAY), paid_only: false, pinned: true,
    },
    {
      id: posts.antrag, title: 'Baden-Württemberg: el nuevo formulario de solicitud',
      body: 'Desde el 01/11/2026 el Regierungspräsidium Stuttgart usa un Antrag nuevo. Te dejamos la lista de lo que cambia y una foto de cómo se ve la primera página. Si ya lo llenaste con el formulario anterior, escríbenos antes de mandarlo.',
      state: 'bw', published: true, published_at: ago(1 * DAY + 3 * HOUR), paid_only: false, pinned: false,
    },
    {
      id: posts.webinar, title: 'Webinar de diciembre: cómo prepararte para la FSP',
      body: 'El jueves 17 de diciembre a las 18:00 (hora de Alemania) hablamos de la Fachsprachprüfung: qué evalúan, cómo practicar y qué errores evitar. El enlace llega por WhatsApp.',
      state: null, published: true, published_at: ago(3 * DAY), paid_only: false, pinned: false,
    },
    {
      id: posts.tiempos, title: 'Tiempos de espera en Stuttgart este mes',
      body: 'Los acuses de recibo están llegando en unas seis semanas. Si mandaste tu sobre en octubre y no tienes respuesta, avísanos.',
      state: 'bw', published: true, published_at: ago(8 * DAY), paid_only: false, pinned: false,
    },
  ]
  const photoPath = posts.antrag + '/' + fakeId('file:antrag-photo') + '.jpg'
  const photoThumb = posts.antrag + '/' + fakeId('file:antrag-photo') + '-thumb.jpg'
  const pdfPath = posts.antrag + '/' + fakeId('file:antrag-pdf') + '.pdf'
  const pdfThumb = posts.antrag + '/' + fakeId('file:antrag-pdf') + '.jpg'
  const welcomePhoto = posts.welcome + '/' + fakeId('file:welcome-photo') + '.jpg'
  const welcomeThumb = posts.welcome + '/' + fakeId('file:welcome-photo') + '-thumb.jpg'
  const newsAttachments: Row[] = [
    {
      id: fakeId('att:antrag-photo'), post_id: posts.antrag, kind: 'image', path: photoPath,
      file_name: 'antrag-primera-pagina.jpg', description: 'Ilustración de un formulario sobre un escritorio',
      thumb_path: photoThumb, sort_order: 1, created_at: ago(1 * DAY + 3 * HOUR),
    },
    {
      id: fakeId('att:antrag-pdf'), post_id: posts.antrag, kind: 'pdf', path: pdfPath,
      file_name: 'Lo que cambia en el Antrag.pdf', description: null,
      thumb_path: pdfThumb, sort_order: 2, created_at: ago(1 * DAY + 3 * HOUR),
    },
    {
      id: fakeId('att:welcome-photo'), post_id: posts.welcome, kind: 'image', path: welcomePhoto,
      file_name: 'bienvenida.jpg', description: 'Ilustración de bienvenida de Medical Network LATAM',
      thumb_path: welcomeThumb, sort_order: 1, created_at: ago(30 * DAY),
    },
  ]
  const newsComments: Row[] = [
    {
      id: fakeId('comment:1'), post_id: posts.antrag, author_id: fakeId('user:carlos'),
      author_name: 'Carlos M.', is_staff: false, created_at: ago(22 * HOUR),
      body: '¿El formulario nuevo también pide la Anlage 4 aparte, o ya viene incluida?',
    },
    {
      id: fakeId('comment:2'), post_id: posts.antrag, author_id: STAFF_ID,
      author_name: 'Equipo MNL', is_staff: true, created_at: ago(20 * HOUR),
      body: 'Va aparte, Carlos. La tienes en el bloque 3 de tu expediente, con el enlace al formulario.',
    },
    {
      id: fakeId('comment:3'), post_id: posts.antrag, author_id: fakeId('user:daniela'),
      author_name: 'Daniela R.', is_staff: false, created_at: ago(5 * HOUR),
      body: 'Gracias, justo lo iba a mandar esta semana con el formulario anterior.',
    },
  ]

  /* ---------- Mis documentos ---------- */
  const doc1 = LUCIA.id + '/' + fakeId('doc:lista') + '.pdf'
  const doc2 = LUCIA.id + '/' + fakeId('doc:plan') + '.pdf'
  const clientDocuments: Row[] = [
    {
      id: fakeId('doc:plan'), user_id: LUCIA.id, path: doc2, file_name: 'Plan de trabajo – Lucía Andrade.pdf',
      thumb_path: doc2.replace(/\.pdf$/, '.jpg'), created_at: ago(2 * DAY),
    },
    {
      id: fakeId('doc:lista'), user_id: LUCIA.id, path: doc1, file_name: 'Lista de documentos – Baden-Württemberg.pdf',
      thumb_path: doc1.replace(/\.pdf$/, '.jpg'), created_at: ago(9 * DAY),
    },
  ]

  /* ---------- The Baden-Württemberg chat ---------- */
  const chat = [
    ['user:andres', 'Andrés P.', false, 4 * HOUR + 10, '¡Hola a todos! Acabo de mandar mi sobre al RP Stuttgart. ¿Cuánto tardó su acuse de recibo?'],
    ['user:valentina', 'Valentina G.', false, 3 * HOUR + 40, 'A mí me llegó en unas cinco semanas, por correo electrónico.'],
    ['user:equipo', 'Equipo MNL', true, 3 * HOUR + 5, 'Ahora mismo están tardando unas seis semanas. Si pasan ocho, escríbenos y lo revisamos contigo.'],
    ['user:mateo', 'Mateo S.', false, 1 * HOUR + 20, '¿Alguien de Freiburg para practicar alemán los sábados?'],
    ['user:lucia', 'Lucía A.', false, 35, '¡Yo! Estoy en Mannheim, pero puedo por videollamada.'],
  ] as const
  const communityPosts: Row[] = chat.map(([who, name, staff, minutes, body], i) => ({
    id: fakeId('chat:' + i), author_id: who === 'user:lucia' ? LUCIA.id : who === 'user:equipo' ? STAFF_ID : fakeId(who),
    author_name: name, is_staff: staff, body, created_at: ago(minutes), state: 'bw',
  }))

  return {
    tables: {
      profiles,
      checklist_templates: [{
        state: LUCIA.state, route: LUCIA.route, title: template.title,
        cover: template.cover, blocks: template.blocks, cards: template.cards,
      }],
      checklist_items: checklistItems,
      progress,
      client_item_settings: clientItemSettings,
      client_details: [{
        user_id: LUCIA.id, country: 'Perú',
        header_line: 'Médica · Título de Perú (2021) · Vive en Arequipa',
      }],
      client_dudas: [],
      expediente_seen: [],
      news_posts: newsPosts,
      news_attachments: newsAttachments,
      news_comments: newsComments,
      client_documents: clientDocuments,
      community_posts: communityPosts,
      cv_submissions: [],
    },
    files: [
      { bucket: 'news-files', path: photoPath, picture: 'photo-antrag' },
      { bucket: 'news-files', path: photoThumb, picture: 'photo-antrag-small' },
      { bucket: 'news-files', path: pdfPath, picture: 'pdf-antrag' },
      { bucket: 'news-files', path: pdfThumb, picture: 'pdf-antrag-preview' },
      { bucket: 'news-files', path: welcomePhoto, picture: 'photo-welcome' },
      { bucket: 'news-files', path: welcomeThumb, picture: 'photo-welcome-small' },
      { bucket: 'client-files', path: doc1, picture: 'pdf-lista' },
      { bucket: 'client-files', path: doc1.replace(/\.pdf$/, '.jpg'), picture: 'pdf-lista-preview' },
      { bucket: 'client-files', path: doc2, picture: 'pdf-plan' },
      { bucket: 'client-files', path: doc2.replace(/\.pdf$/, '.jpg'), picture: 'pdf-plan-preview' },
    ],
    expedienteNews: [{ item_id: steps.bw9, block: 1, updated_at: ago(2 * HOUR) }],
    steps,
    posts,
  }
}

/** A filled CV draft, as Mi currículum saves it in the browser. With
    `gap`, one stretch of months is left unexplained (the red check). */
export function cvDraft(gap: boolean): string {
  const per = [
    { desde: '2008-03', hasta: '2013-12', tipo: 'colegio', titulo: 'Bachillerato', donde: 'Colegio Nacional (ejemplo)', ciudad: 'Arequipa', detalle: '' },
    { desde: '2014-01', hasta: '2014-02', tipo: 'formacion', titulo: 'Curso preuniversitario', donde: 'Academia (ejemplo)', ciudad: 'Arequipa', detalle: '' },
    { desde: '2014-03', hasta: '2020-12', tipo: 'medicina', titulo: 'Medicina humana', donde: 'Universidad (ejemplo)', ciudad: 'Arequipa', detalle: '' },
    { desde: '2021-01', hasta: '2021-12', tipo: 'internado', titulo: 'Internado rotativo', donde: 'Hospital regional (ejemplo)', ciudad: 'Arequipa', detalle: '' },
    { desde: '2022-01', hasta: '2023-06', tipo: 'medico', titulo: 'Médica general', donde: 'Centro de salud (ejemplo)', ciudad: 'Cusco', detalle: 'Consulta externa y emergencias.' },
    ...(gap ? [] : [{ desde: '2023-07', hasta: '2023-12', tipo: 'idiomas', titulo: 'Curso de alemán A1–B1', donde: 'Instituto de idiomas (ejemplo)', ciudad: 'Arequipa', detalle: '' }]),
    { desde: '2024-01', hasta: '', tipo: 'medico', titulo: 'Médica general', donde: 'Clínica (ejemplo)', ciudad: 'Arequipa', detalle: 'Medicina interna, guardias nocturnas.' },
  ]
  return JSON.stringify({
    d: {
      nombre: 'Lucía Andrade Pérez', nac: '1996-05-12', lugar: 'Arequipa, Perú', nacion: 'peruana',
      dir: 'Calle de ejemplo 123, Arequipa', mail: LUCIA.email, tel: '+51 900 000 000',
    },
    per,
    c: {
      c1: 'Quiero trabajar en medicina interna en un hospital de Baden-Württemberg.',
      c2: 'Tengo tres años de experiencia en consulta externa y emergencias.',
      c3: '', c4: '', c5: '', c6: '',
    },
    base: null,
    changed: true,
  })
}
