/* Tests for the CV and cover letter tool (src/lib/curriculum.ts, used by
   the page /curriculum).

   Run with:  npm test
   It needs no database and no internet. It ends with
   "ALL CURRICULUM TESTS PASSED", or lists what failed.

   Two things are checked:
   - the gap check: which months between the first period and today are
     not explained (overlaps, an open-ended period, a gap of one month,
     periods out of order…)
   - the produced text: EXACTLY the format of the owner's original tool
     (design-reference/curriculum-original.html), because the owner's
     Claude reads it. If one of these fails, the format changed.

   All data here is made up. "Today" is fixed (November 2026), so the
   tests give the same result on any day.

   Node.js 22 runs this TypeScript file directly. */

import { readFileSync } from 'node:fs'
import {
  ANSWER_MAX, CV_DATA_MAX, CV_TEXT_MAX, DETALLE_MAX, FIELD_MAX, TIPOS, DATO_KEYS, CARTA_KEYS,
  aNum, analiza, cartaDone, chooseOpening, cvText, cvTextLength, datosDone, deNum, emptyCv, enviarDone,
  formFromSent, jsonbTextBytes, meses, newPeriod, parseCv, parseDraft, periodosDone, storageKey,
  type CvData, type CvPeriod, type Draft,
} from '../src/lib/curriculum.ts'

let passed = 0
const failures: string[] = []

function same(name: string, actual: unknown, expected: unknown): void {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)]
  if (a === e) passed++
  else failures.push(`${name}\n    expected ${e}\n    got      ${a}`)
}

/** A month as the gap check counts it: "2020-03" → its number */
function m(ym: string): number {
  const n = aNum(ym)
  if (n === null) throw new Error('not a month: ' + ym)
  return n
}

/** A period with only the fields a test cares about */
function per(desde: string, hasta: string, more: Partial<CvPeriod> = {}): CvPeriod {
  return { ...newPeriod(), desde, hasta, ...more }
}

const HOY = m('2026-11')

/* ===========================================================================
   Dates
   =========================================================================== */

same('aNum: March 2019', aNum('2019-03'), 2019 * 12 + 2)
same('aNum: empty', aNum(''), null)
same('aNum: not a month', aNum('03/2019'), null)
same('deNum: back to MM/YYYY', deNum(aNum('2019-03')!), '03/2019')
same('deNum: December', deNum(aNum('2020-12')!), '12/2020')
same('meses: one', meses(1), '1 mes')
same('meses: several', meses(4), '4 meses')
same('17 period types', TIPOS.length, 17)
same('a new period is "Estudios de medicina"', newPeriod().tipo, 'medicina')

/* ===========================================================================
   The gap check
   =========================================================================== */

{
  const r = analiza([], HOY)
  same('no periods: nothing to check', r, { vacio: true, sinFecha: 0 })
}
{
  const r = analiza([per('', '2020-01')], HOY)
  same('only a period without a start: nothing to check, 1 without date', r, { vacio: true, sinFecha: 1 })
}
{
  /* overlapping periods: the months they share count once, no gap */
  const r = analiza([per('2015-01', '2016-06'), per('2016-01', '2018-12')], m('2018-12'))
  same('overlaps: no gaps', !r.vacio && r.huecos, [])
  same('overlaps: starts at the earliest month', !r.vacio && deNum(r.ini), '01/2015')
  same('overlaps: one bar block per month', !r.vacio && r.tramos.length, 48)
  same('overlaps: every month covered', !r.vacio && r.tramos.every(Boolean), true)
}
{
  /* a period with no "Hasta" runs up to today */
  const r = analiza([per('2020-01', '')], HOY)
  same('open-ended: no gaps', !r.vacio && r.huecos, [])
  same('open-ended: up to this month', !r.vacio && r.tramos.length, HOY - m('2020-01') + 1)
}
{
  /* a gap of exactly one month (June 2020) */
  const r = analiza([per('2020-01', '2020-05'), per('2020-07', '')], HOY)
  same('one month: the gap', !r.vacio && r.huecos, [[m('2020-06'), m('2020-06')]])
  same('one month: shown in the bar', !r.vacio && r.tramos.filter((c) => !c).length, 1)
}
{
  /* the same periods entered the other way round: the same result */
  const inOrder = analiza([per('2014-03', '2018-02'), per('2018-05', '2019-12'), per('2020-01', '')], HOY)
  const outOfOrder = analiza([per('2020-01', ''), per('2014-03', '2018-02'), per('2018-05', '2019-12')], HOY)
  same('out of order: same result', outOfOrder, inOrder)
  same('out of order: the gap', !outOfOrder.vacio && outOfOrder.huecos, [[m('2018-03'), m('2018-04')]])
  same('out of order: starts at the earliest', !outOfOrder.vacio && deNum(outOfOrder.ini), '03/2014')
}
{
  /* "Desde" after "Hasta": turned round */
  const r = analiza([per('2021-05', '2021-01'), per('2021-06', '')], HOY)
  same('dates the wrong way round: no gap', !r.vacio && r.huecos, [])
  same('dates the wrong way round: starts at the earlier date', !r.vacio && deNum(r.ini), '01/2021')
}
{
  /* the last period ended before today: the months since are a gap */
  const r = analiza([per('2020-01', '2020-12')], m('2021-03'))
  same('ended before today: gap up to today', !r.vacio && r.huecos, [[m('2021-01'), m('2021-03')]])
}
{
  /* several gaps, oldest first; a period without a start is counted apart */
  const r = analiza([per('2019-01', '2019-03'), per('2019-05', '2019-06'), per('2019-09', ''), per('', '')], HOY)
  same('several gaps', !r.vacio && r.huecos, [[m('2019-04'), m('2019-04')], [m('2019-07'), m('2019-08')]])
  same('several gaps: 1 without a start date', r.sinFecha, 1)
}
{
  /* months after today don't count */
  const r = analiza([per('2026-01', '2027-06')], HOY)
  same('future months ignored', !r.vacio && r.tramos.length, 11)
}

/* ===========================================================================
   The produced text: exactly the original's format
   =========================================================================== */

{
  same('empty form: the whole text', cvText(emptyCv(), HOY), [
    '=== DATOS PARA MI CURRICULUM ALEMAN ===',
    'Nombre completo: ',
    'Fecha de nacimiento: ',
    'Lugar y pais de nacimiento: ',
    'Nacionalidad: ',
    'Direccion actual: ',
    'Correo: ',
    'Telefono: ',
    '',
    '=== MIS PERIODOS, DEL MAS ANTIGUO AL MAS RECIENTE ===',
    '(ninguno)',
    '',
    '=== CONTROL DE HUECOS ===',
    'Sin periodos cargados.',
    '',
    '=== PARA MI CARTA DE PRESENTACION ===',
    '1. Por que estudie medicina:',
    '(sin contestar)',
    '',
    '2. Por que Alemania:',
    '(sin contestar)',
    '',
    '3. Que especialidad y por que:',
    '(sin contestar)',
    '',
    '4. Que se hacer con las manos:',
    '(sin contestar)',
    '',
    '5. Que busco en el puesto y que aporto:',
    '(sin contestar)',
    '',
    '6. Desde cuando puedo empezar y mi nivel de aleman:',
    '(sin contestar)',
    '',
  ].join('\n'))
}

/* A filled-in form, made up. Periods entered out of order, one without a
   start date, one gap of one month (03/2020), an open-ended period. */
const ejemplo: CvData = {
  d: {
    nombre: 'Ana Prueba Ejemplo',
    nac: '01/02/1995',
    lugar: 'Cuenca, Ecuador',
    nacion: 'Ecuatoriana',
    dir: 'Calle Falsa 123, Cuenca, Ecuador',
    mail: 'ana@ejemplo.com',
    tel: '+593 00 000 0000',
  },
  per: [
    per('2019-09', '2020-02', { tipo: 'internado', titulo: 'Médica rural', donde: 'Centro de Salud Ejemplo', ciudad: 'Cuenca, Ecuador' }),
    per('2012-10', '2019-08', { tipo: 'medicina', titulo: 'Medicina', donde: 'Universidad Ejemplo', ciudad: 'Quito, Ecuador', detalle: 'Promoción 2019' }),
    per('2020-04', '', { tipo: 'medico' }),
    per('', '2011-06', { tipo: 'colegio', titulo: 'Bachillerato' }),
  ],
  c: {
    c1: '  Por vocación.\nMi madre es enfermera.  ',
    c2: '   ',
    c4: 'Suturas, guardias de urgencias.',
    c5: 'Un hospital universitario.',
    c6: 'Desde 2027, B2.',
  },
}

const textoEjemplo = cvText(ejemplo, HOY)
same('filled-in form: the whole text', textoEjemplo, [
  '=== DATOS PARA MI CURRICULUM ALEMAN ===',
  'Nombre completo: Ana Prueba Ejemplo',
  'Fecha de nacimiento: 01/02/1995',
  'Lugar y pais de nacimiento: Cuenca, Ecuador',
  'Nacionalidad: Ecuatoriana',
  'Direccion actual: Calle Falsa 123, Cuenca, Ecuador',
  'Correo: ana@ejemplo.com',
  'Telefono: +593 00 000 0000',
  '',
  '=== MIS PERIODOS, DEL MAS ANTIGUO AL MAS RECIENTE ===',
  '1) 10/2012 - 08/2019 | Estudios de medicina',
  '   Titulo o puesto: Medicina',
  '   Donde: Universidad Ejemplo',
  '   Ciudad y pais: Quito, Ecuador',
  '   Detalle: Promoción 2019',
  '2) 09/2019 - 02/2020 | Año práctico / internado / rural',
  '   Titulo o puesto: Médica rural',
  '   Donde: Centro de Salud Ejemplo',
  '   Ciudad y pais: Cuenca, Ecuador',
  '3) 04/2020 - actualidad | Trabajo como médico',
  '   Titulo o puesto: -',
  '   Donde: -',
  '   Ciudad y pais: -',
  '4) ?? - 06/2011 | Colegio / bachillerato',
  '   Titulo o puesto: Bachillerato',
  '   Donde: -',
  '   Ciudad y pais: -',
  '',
  '=== CONTROL DE HUECOS ===',
  'ATENCION: quedan meses sin explicar.',
  '  - 03/2020 (1 mes)',
  '',
  '=== PARA MI CARTA DE PRESENTACION ===',
  '1. Por que estudie medicina:',
  'Por vocación.\nMi madre es enfermera.',
  '',
  '2. Por que Alemania:',
  '', // only spaces: an empty line, as in the original (not "sin contestar")
  '',
  '3. Que especialidad y por que:',
  '(sin contestar)',
  '',
  '4. Que se hacer con las manos:',
  'Suturas, guardias de urgencias.',
  '',
  '5. Que busco en el puesto y que aporto:',
  'Un hospital universitario.',
  '',
  '6. Desde cuando puedo empezar y mi nivel de aleman:',
  'Desde 2027, B2.',
  '',
].join('\n'))

same('the text does not change the saved order', ejemplo.per[0].desde, '2019-09')

{
  /* several gaps, written with "a" and their length */
  const d: CvData = { d: {}, c: {}, per: [per('2018-01', '2018-02'), per('2018-04', '2018-04'), per('2018-09', '')] }
  const lines = cvText(d, HOY).split('\n')
  const i = lines.indexOf('=== CONTROL DE HUECOS ===')
  same('several gaps in the text', lines.slice(i, i + 4), [
    '=== CONTROL DE HUECOS ===',
    'ATENCION: quedan meses sin explicar.',
    '  - 03/2018 (1 mes)',
    '  - 05/2018 a 08/2018 (4 meses)',
  ])
}
{
  /* no gaps */
  const d: CvData = { d: {}, c: {}, per: [per('2013-03', '2020-02'), per('2020-03', '')] }
  const lines = cvText(d, HOY).split('\n')
  const i = lines.indexOf('=== CONTROL DE HUECOS ===')
  same('no gaps in the text', lines[i + 1], 'Sin huecos. Cubre desde 03/2013 hasta hoy.')
}
{
  /* an unknown period type is written as it is */
  const d: CvData = { d: {}, c: {}, per: [per('2020-01', '', { tipo: 'algo' }), per('2021-01', '', { tipo: '' })] }
  const lines = cvText(d, HOY).split('\n')
  same('unknown type', lines.includes('1) 01/2020 - actualidad | algo'), true)
  same('no type', lines.includes('2) 01/2021 - actualidad | Sin especificar'), true)
}

/* ===========================================================================
   "Ivan" became "el equipo MNL", on the page and in the text
   =========================================================================== */

same('no "Ivan" in the text', /ivan/i.test(textoEjemplo), false)
{
  const page = readFileSync(new URL('../src/pages/Curriculum.tsx', import.meta.url), 'utf8')
  same('no "Ivan" on the page', /\bivan\b/i.test(page), false)
  for (const words of [
    'Mandárselo al equipo MNL',
    'Enviar mi información al equipo MNL',
    'Tienes cambios en este dispositivo que aún no has enviado.',
    'Reemplaza el texto que enviaste el',
    'Enviado al equipo MNL el',
    'Lo que ya enviaste se queda con el equipo MNL.',
    'Lo que escribas aquí se queda en este dispositivo hasta que lo envíes al equipo MNL.',
  ]) same('on the page: ' + words, page.includes(words), true)
  /* The WhatsApp copy flow is gone (30 Nov 2026) */
  same('no WhatsApp on the page', /whatsapp/i.test(page), false)
  same('no "Preparar mi texto" on the page', page.includes('Preparar mi texto'), false)
}

/* ===========================================================================
   Saving on this device
   =========================================================================== */

same('one key per account', storageKey('user-a') !== storageKey('user-b'), true)
same('the key has the user ID', storageKey('1234').endsWith('1234'), true)
same('nothing saved: empty', parseCv(null), emptyCv())
same('broken saved value: empty', parseCv('{not json'), emptyCv())
same('saved value of the wrong kind: empty', parseCv('[1,2]').per, [])
{
  const back = parseCv(JSON.stringify(ejemplo))
  same('a saved draft comes back the same text', cvText(back, HOY), textoEjemplo)
  const odd = parseCv(JSON.stringify({ d: { nombre: 5 }, per: [null, { desde: '2020-01', tipo: 7 }], c: { c1: 'hola' } }))
  same('only text is read back', [odd.d.nombre, odd.per.length, odd.per[0].tipo, odd.c.c1], ['', 1, '', 'hola'])
}

/* ===========================================================================
   The draft on this device and what was sent (30 Nov 2026)
   =========================================================================== */

const T1 = '2026-11-30T10:00:00.123456+00:00'   // a sent_at, as the database gives it
const T2 = '2026-11-30T12:30:00.654321+00:00'   // a later one
const draftData: CvData = { d: { nombre: 'En este dispositivo' }, per: [], c: {} }
const sentData: CvData = { d: { nombre: 'Lo enviado' }, per: [per('2020-01', '')], c: { c1: 'Sí' } }
const sentRow = (at: string, data: unknown = sentData) => ({ sent_at: at, data })
const draft = (base: string | null, changed: boolean): Draft => ({ data: draftData, base, changed })

{
  /* no draft on this device */
  same('no draft, nothing sent: an empty form, not changed',
    chooseOpening(null, null), { draft: { data: emptyCv(), base: null, changed: false }, replace: false })
  const o = chooseOpening(null, sentRow(T1))
  same('no draft: what was sent (through the draft checks)', o.draft.data, parseCv(JSON.stringify(sentData)))
  same('no draft: based on the sent version, not changed', [o.draft.base, o.draft.changed, o.replace], [T1, false, false])
  same('no draft, broken sent data: an empty form',
    chooseOpening(null, sentRow(T1, [1, 2])).draft.data, emptyCv())
  same('no draft, sent data that is not an object: an empty form',
    chooseOpening(null, sentRow(T1, 'texto')).draft.data, emptyCv())
  same('sent data: only text is read back',
    formFromSent({ d: { nombre: 5, mail: 'a@b.c' }, per: [null, { desde: 7 }], c: { c1: ['x'] } }),
    { d: { nombre: '', nac: '', lugar: '', nacion: '', dir: '', mail: 'a@b.c', tel: '' },
      per: [{ desde: '', hasta: '', tipo: '', titulo: '', donde: '', ciudad: '', detalle: '' }],
      c: { c1: '', c2: '', c3: '', c4: '', c5: '', c6: '' } })
}
{
  /* a draft based on the current sent version */
  same('draft on the current version, unchanged: the draft',
    chooseOpening(draft(T1, false), sentRow(T1)), { draft: draft(T1, false), replace: false })
  same('draft on the current version, changed: the draft, still changed (the message shows)',
    chooseOpening(draft(T1, true), sentRow(T1)), { draft: draft(T1, true), replace: false })
  same('draft based on nothing, nothing sent: the draft',
    chooseOpening(draft(null, true), null), { draft: draft(null, true), replace: false })
}
{
  /* the database's sent_at differs from the draft's base */
  const later = chooseOpening(draft(T1, true), sentRow(T2))
  same('sent again from another device: what was sent replaces the draft',
    [later.draft.data.d.nombre, later.draft.base, later.draft.changed, later.replace], ['Lo enviado', T2, false, true])
  const deleted = chooseOpening(draft(T1, false), null)
  same('deleted by an admin: an empty form replaces the draft', deleted, { draft: { data: emptyCv(), base: null, changed: false }, replace: true })
  const firstSend = chooseOpening(draft(null, true), sentRow(T1))
  same('draft based on nothing, but something was sent (from another device): replaced',
    [firstSend.draft.base, firstSend.replace], [T1, true])
}
{
  /* drafts saved on the device */
  same('nothing saved: no draft', parseDraft(null), null)
  same('broken saved value: no draft', parseDraft('{not json'), null)
  same('a saved list: no draft', parseDraft('[1]'), null)
  const saved = JSON.stringify({ ...draftData, base: T1, changed: false })
  same('a saved draft keeps its base and mark', [parseDraft(saved)?.base, parseDraft(saved)?.changed], [T1, false])
  same('a saved draft keeps its form', parseDraft(saved)?.data.d.nombre, 'En este dispositivo')
  const none = JSON.stringify({ ...draftData, base: null, changed: false })
  same('a saved draft based on nothing', [parseDraft(none)?.base, parseDraft(none)?.changed], [null, false])
  /* drafts from before 30 Nov 2026: changed, based on nothing */
  const old = parseDraft(JSON.stringify(draftData))
  same('an old draft (no base) counts as changed, based on nothing', [old?.base, old?.changed], [null, true])
  same('an old draft, nothing sent: shown, with the message',
    chooseOpening(old, null), { draft: { data: old!.data, base: null, changed: true }, replace: false })
  same('an old draft, something sent: replaced by what was sent',
    [chooseOpening(old, sentRow(T1)).replace, chooseOpening(old, sentRow(T1)).draft.data.d.nombre], [true, 'Lo enviado'])
  /* after a send and after "Borrar todo" (what the page saves) */
  const afterSend = parseDraft(JSON.stringify({ ...draftData, base: T2, changed: false }))
  same('after a send: based on the new sent_at, not changed, shown as it is',
    chooseOpening(afterSend, sentRow(T2)).draft, { data: afterSend!.data, base: T2, changed: false })
  same('after a send: the step is finished', enviarDone(T2, false), true)
  const cleared = parseDraft(JSON.stringify({ ...emptyCv(), base: T2, changed: true }))
  const reopened = chooseOpening(cleared, sentRow(T2))
  same('after "Borrar todo": the empty draft stays (what was sent does not come back)',
    [reopened.draft.data, reopened.draft.changed, reopened.replace], [parseCv(JSON.stringify(emptyCv())), true, false])
}

/* ===========================================================================
   When a step is finished (the step bar's Hecho)
   =========================================================================== */
{
  const all = Object.fromEntries(DATO_KEYS.map((k) => [k, 'x']))
  same('Paso 1: all seven fields', datosDone(all), true)
  same('Paso 1: one missing', datosDone({ ...all, tel: '' }), false)
  same('Paso 1: only spaces do not count', datosDone({ ...all, mail: '   ' }), false)
  same('Paso 2: no periods', periodosDone([], HOY), false)
  same('Paso 2: no gaps', periodosDone([per('2013-03', '2020-02'), per('2020-03', '')], HOY), true)
  same('Paso 2: a gap', periodosDone([per('2013-03', '2020-01'), per('2020-03', '')], HOY), false)
  same('Paso 2: a period without a start date', periodosDone([per('2013-03', ''), per('', '2014-01')], HOY), false)
  const answers = Object.fromEntries(CARTA_KEYS.map((k) => [k, 'respuesta']))
  same('Paso 3: all six answers', cartaDone(answers), true)
  same('Paso 3: one missing', cartaDone({ ...answers, c6: ' ' }), false)
  same('Paso 4: nothing sent', enviarDone(null, false), false)
  same('Paso 4: sent, no changes', enviarDone(T1, false), true)
  same('Paso 4: sent, changed since', enviarDone(T1, true), false)
}

/* ===========================================================================
   Sizes, as the database counts them (migration 10)
   =========================================================================== */
{
  same('the limits', [FIELD_MAX, DETALLE_MAX, ANSWER_MAX, CV_TEXT_MAX, CV_DATA_MAX], [200, 500, 4000, 100000, 300000])
  same('text length: trimmed, in characters', cvTextLength('  \n é😀 \t'), 2)
  /* jsonb's text form: ": " after keys and ", " between items; these
     byte counts were checked against Postgres 16 (octet_length(x::jsonb::text)) */
  same('jsonb bytes: empty object', jsonbTextBytes({}), 2)
  same('jsonb bytes: object and list', jsonbTextBytes({ a: '1', b: ['x', 'y'] }), '{"a": "1", "b": ["x", "y"]}'.length)
  same('jsonb bytes: accents are 2 bytes, emoji 4', jsonbTextBytes({ n: 'é😀' }), '{"n": ""}'.length + 6)
  same('jsonb bytes: escapes', jsonbTextBytes({ n: 'a"b\n' }), '{"n": "a\\"b\\n"}'.length)
  /* the longest text with the field limits: about 59 full periods reach 100,000 */
  const full = (n: number): CvData => ({
    d: Object.fromEntries(DATO_KEYS.map((k) => [k, 'x'.repeat(FIELD_MAX)])),
    c: Object.fromEntries(CARTA_KEYS.map((k) => [k, 'x'.repeat(ANSWER_MAX)])),
    per: Array.from({ length: n }, (_, i) => ({
      desde: (1970 + i) + '-01', hasta: (1970 + i) + '-06', tipo: 'internado',
      titulo: 'x'.repeat(FIELD_MAX), donde: 'x'.repeat(FIELD_MAX), ciudad: 'x'.repeat(FIELD_MAX),
      detalle: 'x'.repeat(DETALLE_MAX),
    })),
  })
  same('58 full periods fit the text limit', cvTextLength(cvText(full(58), HOY)) <= CV_TEXT_MAX, true)
  same('60 full periods do not', cvTextLength(cvText(full(60), HOY)) <= CV_TEXT_MAX, false)
  same('the data of a text at the limit fits the data limit', jsonbTextBytes(full(58)) <= CV_DATA_MAX, true)
}

/* ===========================================================================
   Result
   =========================================================================== */

if (failures.length) {
  console.error(`${failures.length} CURRICULUM TEST(S) FAILED:\n`)
  for (const f of failures) console.error('  ✗ ' + f + '\n')
  process.exit(1)
}
console.log(`ALL CURRICULUM TESTS PASSED (${passed} checks)`)
