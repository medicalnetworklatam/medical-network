/* Tests for the admins' notifications panel (src/lib/notifications.ts;
   DECISIONS.md, 13 Dec 2026, late night; migration 13): the grouping by
   German day, the ticks and dudas saves of one client on one day as one
   row, read and unread, the Spanish sentences, the links and the count on
   the /admin tile.

   Run with:  npm test
   It needs no database and no internet: every event below is made up here.
   It ends with "ALL NOTIFICATIONS TESTS PASSED", or lists what failed.

   Node.js 22 runs this TypeScript file directly. */

import {
  countRows, dayLabel, eventClientName, groupKey, groupNotifications, linkOf, sentenceOf, sentenceText,
  unreadText, type NotificationEvent,
} from '../src/lib/notifications.ts'

let passed = 0
const failures: string[] = []

function same(name: string, actual: unknown, expected: unknown): void {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)]
  if (a === e) passed++
  else failures.push(`${name}\n    expected ${e}\n    got      ${a}`)
}

/* "Now": Sunday 13 Dec 2026, 21:00 in Germany (20:00 UTC, winter time) */
const now = Date.parse('2026-12-13T20:00:00.000Z')
const INES = '11111111-1111-4111-8111-111111111111'
const JOSE = '22222222-2222-4222-8222-222222222222'
const POST = '33333333-3333-4333-8333-333333333333'

let nextId = 1
function ev(over: Partial<NotificationEvent>): NotificationEvent {
  return {
    id: nextId++, kind: 'name', created_at: '2026-12-13T10:00:00.000Z', is_read: false,
    client_id: INES, first_name: 'Inés María', last_names: 'García López', email: 'ines@example.invalid',
    client_state: 'by', post_id: null, post_title: null, post_state: null, message_state: null,
    excerpt: null, chosen_state: null,
    ...over,
  }
}

/* ===========================================================================
   The Spanish sentences
   =========================================================================== */

const say = (over: Partial<NotificationEvent>, count = 1) => sentenceText(sentenceOf(ev(over), count))

same('comment', say({ kind: 'comment', post_title: 'Nueva tasa de la FSP' }), 'comentó en «Nueva tasa de la FSP»')
same('comment: the title trimmed', say({ kind: 'comment', post_title: '  Hola  ' }), 'comentó en «Hola»')
same('comment without a title', say({ kind: 'comment', post_title: null }), 'comentó en una novedad')
same('chat', say({ kind: 'chat', message_state: 'be' }), 'escribió en el chat de Berlin')
same('chat: the state name is German',
  sentenceOf(ev({ kind: 'chat', message_state: 'be' })), [{ text: 'escribió en el chat de ' }, { text: 'Berlin', lang: 'de' }])
same('chat of an unknown state', say({ kind: 'chat', message_state: 'xx' }), 'escribió en un chat')
same('dudas', say({ kind: 'dudas' }), 'guardó sus dudas')
same('dudas: the same words for several saves', say({ kind: 'dudas' }, 4), 'guardó sus dudas')
same('one tick', say({ kind: 'tick' }, 1), 'marcó 1 paso de su expediente')
same('three ticks', say({ kind: 'tick' }, 3), 'marcó 3 pasos de su expediente')
same('cv', say({ kind: 'cv' }), 'envió su currículum')
same('state chosen', say({ kind: 'state', chosen_state: 'bw' }), 'eligió Baden-Württemberg')
same('state chosen: German',
  sentenceOf(ev({ kind: 'state', chosen_state: 'th' })), [{ text: 'eligió ' }, { text: 'Thüringen', lang: 'de' }])
same('state chosen, unknown code', say({ kind: 'state', chosen_state: null }), 'eligió su estado')
same('name step', say({ kind: 'name' }), 'completó su perfil')

same('client name: first name and last names', eventClientName(ev({})), 'Inés María García López')
same('client name: only the first name', eventClientName(ev({ last_names: ' ' })), 'Inés María')
same('client name: no name, the email', eventClientName(ev({ first_name: null, last_names: null })), 'ines@example.invalid')
same('client name: nothing at all',
  eventClientName(ev({ first_name: '', last_names: null, email: null })), 'Cliente sin nombre')

/* ===========================================================================
   The links
   =========================================================================== */

const link = (over: Partial<NotificationEvent>) => linkOf(ev(over))

same('comment on a state\'s post: that state in Ver como cliente',
  link({ kind: 'comment', post_id: POST, post_state: 'nw', client_state: 'by' }), '/admin/vista/nw/novedades/' + POST)
same('comment on an all-states post: the client\'s state',
  link({ kind: 'comment', post_id: POST, post_state: null, client_state: 'be' }), '/admin/vista/be/novedades/' + POST)
same('comment on an all-states post, client without a state: the post\'s admin page',
  link({ kind: 'comment', post_id: POST, post_state: null, client_state: null }), '/admin/novedades/' + POST)
same('comment without a post: the news list', link({ kind: 'comment', post_id: null }), '/admin/novedades')
same('chat: that state\'s chat', link({ kind: 'chat', message_state: 'be' }), '/admin/vista/be/chat')
same('chat of an unknown state: choose a state', link({ kind: 'chat', message_state: 'x/y' }), '/admin/vista')
same('dudas: the client\'s Expediente', link({ kind: 'dudas' }), '/admin/clientes/' + INES + '/expediente')
same('tick: the client\'s Expediente', link({ kind: 'tick' }), '/admin/clientes/' + INES + '/expediente')
same('cv: the client\'s Currículum', link({ kind: 'cv' }), '/admin/clientes/' + INES + '/curriculum')
same('state: the client\'s hub', link({ kind: 'state', chosen_state: 'bw' }), '/admin/clientes/' + INES)
same('name: the client\'s hub', link({ kind: 'name' }), '/admin/clientes/' + INES)

/* ===========================================================================
   Day headings (German time)
   =========================================================================== */

same('today', dayLabel('2026-12-13', now), 'Hoy')
same('yesterday', dayLabel('2026-12-12', now), 'Ayer')
same('earlier this year', dayLabel('2026-12-11', now), 'viernes 11 de diciembre')
same('another year: with the year', dayLabel('2025-12-29', now), 'lunes 29 de diciembre de 2025')
same('yesterday across a month', dayLabel('2026-11-30', Date.parse('2026-12-01T10:00:00.000Z')), 'Ayer')
same('yesterday across a year', dayLabel('2026-12-31', Date.parse('2027-01-01T10:00:00.000Z')), 'Ayer')
/* 23:30 UTC on 13 Dec is already 14 Dec in Germany */
same('today is the German day', dayLabel('2026-12-14', Date.parse('2026-12-13T23:30:00.000Z')), 'Hoy')
same('not a date', dayLabel('nada', now), '')

/* ===========================================================================
   Grouping
   =========================================================================== */

nextId = 100
const sample: NotificationEvent[] = [
  // In the order the database adds them (oldest first, ids 100 to 109).
  // 22:30 UTC on 12 Dec = 23:30 in Germany: yesterday
  ev({ kind: 'tick', created_at: '2026-12-12T22:30:00.000Z' }),
  ev({ kind: 'chat', created_at: '2026-12-12T22:45:00.000Z', message_state: 'by', excerpt: 'Hola a todos' }),
  // 23:10 UTC on 12 Dec = 00:10 on 13 Dec in Germany: today
  ev({ kind: 'cv', created_at: '2026-12-12T23:10:00.000Z', is_read: true }),
  // Today (13 Dec, German time)
  ev({ kind: 'tick', created_at: '2026-12-13T08:00:00.000Z', is_read: true }),
  ev({ kind: 'comment', created_at: '2026-12-13T08:30:00.000Z', post_id: POST, post_title: 'Tasas', post_state: 'by',
    excerpt: '  ¿Esto vale para mí?  ' }),
  ev({ kind: 'tick', created_at: '2026-12-13T09:00:00.000Z' }),
  ev({ kind: 'tick', created_at: '2026-12-13T09:05:00.000Z', client_id: JOSE, first_name: 'José', last_names: 'Pérez' }),
  ev({ kind: 'dudas', created_at: '2026-12-13T09:10:00.000Z', is_read: true }),
  ev({ kind: 'tick', created_at: '2026-12-13T09:30:00.000Z', is_read: true }),
  ev({ kind: 'dudas', created_at: '2026-12-13T09:40:00.000Z', is_read: true }),
]
/* the database gives them newest first */
const days = groupNotifications([...sample].reverse(), now)

same('two days, newest first', days.map((d) => d.label), ['Hoy', 'Ayer'])
same('rows of today, newest first',
  days[0].rows.map((r) => r.kind + ':' + r.clientName),
  ['dudas:Inés María García López', 'tick:Inés María García López', 'tick:José Pérez', 'comment:Inés María García López',
    'cv:Inés María García López'])
same('rows of yesterday', days[1].rows.map((r) => r.kind), ['chat', 'tick'])

const inesTicks = days[0].rows[1]
same('Inés\'s three ticks of today: one row', inesTicks.ids, [108, 105, 103])
same('…counted in the sentence', sentenceText(inesTicks.sentence), 'marcó 3 pasos de su expediente')
same('…unread, because one tick is unread', inesTicks.unread, true)
same('…opening it marks only the unread one', inesTicks.unreadIds, [105])
same('…in the place and time of the newest tick (German time)', inesTicks.time, '10:30')

same('José\'s tick stays apart from Inés\'s', days[0].rows[2].ids, [106])
same('…"1 paso"', sentenceText(days[0].rows[2].sentence), 'marcó 1 paso de su expediente')

const dudas = days[0].rows[0]
same('two dudas saves of one day: one row', dudas.ids, [109, 107])
same('…both read: the row is read', dudas.unread, false)
same('…no events to mark', dudas.unreadIds, [])
same('…the sentence', sentenceText(dudas.sentence), 'guardó sus dudas')

same('a tick of yesterday (23:30 German time) isn\'t joined with today\'s', days[1].rows[1].ids, [100])
same('00:10 German time belongs to today', days[0].rows[4].time, '00:10')

same('a comment keeps its text, trimmed', days[0].rows[3].excerpt, '¿Esto vale para mí?')
same('a chat message keeps its text', days[1].rows[0].excerpt, 'Hola a todos')
same('other rows have no text', days[0].rows[0].excerpt, null)
same('the comment\'s link', days[0].rows[3].link, '/admin/vista/by/novedades/' + POST)
same('the comment\'s sentence', sentenceText(days[0].rows[3].sentence), 'comentó en «Tasas»')

/* The same events, loaded in two pages: the result is the same */
const newestFirst = [...sample].reverse()
same('two pages give the same rows as one',
  JSON.stringify(groupNotifications([...newestFirst.slice(0, 4), ...newestFirst.slice(4)], now)),
  JSON.stringify(days))
/* Only the first page loaded: Inés's ticks of today not all there yet */
const firstPage = groupNotifications(newestFirst.slice(0, 5), now)
same('a group cut by the page\'s end shows what is loaded', firstPage[0].rows.find((r) => r.kind === 'tick'
  && r.clientId === INES)?.ids, [108, 105])

same('nothing loaded: no days', groupNotifications([], now), [])

/* ===========================================================================
   The count on the tile
   =========================================================================== */

same('group key: ticks of one client and German day share one',
  groupKey(sample[3]) === groupKey(sample[5]), true)
same('group key: another day, another row', groupKey(sample[3]) === groupKey(sample[0]), false)
same('group key: dudas and ticks never share', groupKey(sample[7]) === groupKey(sample[3]), false)
same('group key: every comment has its own', groupKey(sample[4]) === groupKey(ev({ kind: 'comment' })), false)
const unread = sample.filter((e) => !e.is_read)
same('the unread rows are counted as the panel shows them', countRows(unread), 5)
same('no unread', countRows([]), 0)

same('tile: nothing', unreadText(0, false), 'Nada sin leer')
same('tile: one', unreadText(1, false), '1 sin leer')
same('tile: several', unreadText(12, false), '12 sin leer')
same('tile: more than were loaded', unreadText(300, true), 'Más de 300 sin leer')

/* =========================================================================== */

if (failures.length) {
  console.error(`${failures.length} NOTIFICATIONS TEST(S) FAILED:\n\n` + failures.join('\n\n'))
  process.exit(1)
}
console.log(`ALL NOTIFICATIONS TESTS PASSED (${passed} checks)`)
