/* Tests for "Ver como cliente" (src/lib/viewAs.ts; DECISIONS.md,
   13 Dec 2026, late night): which posts a paid client of one Bundesland
   sees, the state codes accepted in the address, and the mode's addresses.

   Run with:  npm test
   It needs no database and no internet: every post below is made up here.
   It ends with "ALL VIEW-AS TESTS PASSED", or lists what failed.

   Node.js 22 runs this TypeScript file directly. */

import {
  isStateId, stateFilter, stateName, STATE_IDS, viewAsPaths, visibleToClientOf, type PostVisibility,
} from '../src/lib/viewAs.ts'

let passed = 0
const failures: string[] = []

function same(name: string, actual: unknown, expected: unknown): void {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)]
  if (a === e) passed++
  else failures.push(`${name}\n    expected ${e}\n    got      ${a}`)
}

const now = new Date('2026-12-13T20:00:00.000Z')
const past = '2026-12-01T09:00:00.000Z'
const future = '2026-12-14T09:00:00.000Z'

function post(over: Partial<PostVisibility>): PostVisibility {
  return { published: true, published_at: past, state: 'by', ...over }
}

/* ===========================================================================
   The filter: that state or all states, published, date come
   =========================================================================== */

same('this state, published, date come: shown', visibleToClientOf(post({}), 'by', now), true)
same('all states (state empty): shown', visibleToClientOf(post({ state: null }), 'by', now), true)
same('all states is shown for every Bundesland',
  STATE_IDS.every((id) => visibleToClientOf(post({ state: null }), id, now)), true)
same('another state: never', visibleToClientOf(post({ state: 'nw' }), 'by', now), false)
same('hidden (not published): never', visibleToClientOf(post({ published: false }), 'by', now), false)
same('hidden, for all states: never', visibleToClientOf(post({ published: false, state: null }), 'by', now), false)
same('scheduled (date to come): never', visibleToClientOf(post({ published_at: future }), 'by', now), false)
same('scheduled, for all states: never', visibleToClientOf(post({ published_at: future, state: null }), 'by', now), false)
same('hidden and scheduled: never', visibleToClientOf(post({ published: false, published_at: future }), 'by', now), false)
same('scheduled one millisecond from now: never',
  visibleToClientOf(post({ published_at: '2026-12-13T20:00:00.001Z' }), 'by', now), false)
same('dated exactly now: shown', visibleToClientOf(post({ published_at: now.toISOString() }), 'by', now), true)
same('a date with a time zone is read correctly (21:00 Berlin = 20:00 UTC)',
  visibleToClientOf(post({ published_at: '2026-12-13T21:00:00+01:00' }), 'by', now), true)
same('a date that cannot be read: never', visibleToClientOf(post({ published_at: 'mañana' }), 'by', now), false)
same('an empty date: never', visibleToClientOf(post({ published_at: '' }), 'by', now), false)
same('"published" must be exactly true',
  visibleToClientOf({ ...post({}), published: 'true' as unknown as boolean }, 'by', now), false)
same('a reader state that is not a Bundesland: never', visibleToClientOf(post({ state: null }), 'xx', now), false)
same('a post for state "BY" (capitals) is not Bayern', visibleToClientOf(post({ state: 'BY' }), 'by', now), false)

// A mixed list, as the page filters it: only the right ones stay, in order
const list: (PostVisibility & { id: string })[] = [
  { id: 'a', ...post({}) },
  { id: 'b', ...post({ state: null }) },
  { id: 'c', ...post({ state: 'th' }) },
  { id: 'd', ...post({ published: false }) },
  { id: 'e', ...post({ published_at: future }) },
  { id: 'f', ...post({ state: null, published: false }) },
  { id: 'g', ...post({ state: 'th', published_at: future }) },
]
same('a mixed list, as a client of Bayern', list.filter((p) => visibleToClientOf(p, 'by', now)).map((p) => p.id), ['a', 'b'])
same('the same list, as a client of Thüringen', list.filter((p) => visibleToClientOf(p, 'th', now)).map((p) => p.id), ['b', 'c'])

/* ===========================================================================
   The request's own filter, and the codes accepted in the address
   =========================================================================== */

same('request filter for Bayern', stateFilter('by'), 'state.is.null,state.eq.by')
let refused = false
try {
  stateFilter('by),published.eq.false')
} catch {
  refused = true
}
same('request filter refuses anything that is not a code', refused, true)

same('16 Bundesländer', STATE_IDS.length, 16)
same('every code is accepted', STATE_IDS.every(isStateId), true)
same('"by" is accepted', isStateId('by'), true)
same('"BY" is refused (codes are lowercase)', isStateId('BY'), false)
same('"bayern" is refused (codes, not names)', isStateId('bayern'), false)
same('empty is refused', isStateId(''), false)
same('not text is refused', isStateId(undefined), false)
same('German names', [stateName('by'), stateName('th'), stateName('nw')], ['Bayern', 'Thüringen', 'Nordrhein-Westfalen'])
same('no name for a wrong code', stateName('xx'), '')

/* ===========================================================================
   The mode's addresses: the state is in the address
   =========================================================================== */

const paths = viewAsPaths('th')
same('list address', paths.list, '/admin/vista/th/novedades')
same('post address', paths.post('9b2f1c3e-0000-4000-8000-000000000001'), '/admin/vista/th/novedades/9b2f1c3e-0000-4000-8000-000000000001')
same('chat address', paths.chat, '/admin/vista/th/chat')

/* =========================================================================== */

if (failures.length) {
  console.error(`${failures.length} FAILED, ${passed} passed\n`)
  for (const failure of failures) console.error('FAIL: ' + failure + '\n')
  process.exitCode = 1
} else {
  console.log(`ALL VIEW-AS TESTS PASSED (${passed} checks)`)
}
