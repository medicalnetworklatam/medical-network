/* Tests for the order of the Novedades list with pinned posts
   (src/lib/newsOrder.ts; DECISIONS.md, 13 Dec 2026, late night: "A pinned
   post"): pinned first, the newest pinned on top, then the rest newest
   first; and pinning never makes a post visible that wasn't.

   Run with:  npm test
   It needs no database and no internet: every post below is made up here.
   It ends with "ALL NEWS ORDER TESTS PASSED", or lists what failed.

   Node.js 22 runs this TypeScript file directly. */

import { readerOrder } from '../src/lib/newsOrder.ts'
import { visibleToClientOf } from '../src/lib/viewAs.ts'

let passed = 0
const failures: string[] = []

function same(name: string, actual: unknown, expected: unknown): void {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)]
  if (a === e) passed++
  else failures.push(`${name}\n    expected ${e}\n    got      ${a}`)
}

interface P { id: string; published_at: string; pinned?: boolean | null; published: boolean; state: string | null }
const post = (id: string, day: number, pinned = false, over: Partial<P> = {}): P =>
  ({ id, published_at: `2026-12-${String(day).padStart(2, '0')}T09:00:00.000Z`, pinned, published: true, state: 'by', ...over })
const ids = (list: readonly { id: string }[]) => list.map((p) => p.id)

same('no pinned posts: newest first',
  ids(readerOrder([post('a', 1), post('c', 3), post('b', 2)])), ['c', 'b', 'a'])
same('one pinned post: first, even when it is the oldest',
  ids(readerOrder([post('new', 10), post('old', 1, true), post('mid', 5)])), ['old', 'new', 'mid'])
same('several pinned: the newest pinned first, then the other pinned, then the rest',
  ids(readerOrder([post('p-old', 2, true), post('n-new', 12), post('p-new', 8, true), post('n-old', 4)])),
  ['p-new', 'p-old', 'n-new', 'n-old'])
same('pinned missing or null counts as not pinned',
  ids(readerOrder([{ id: 'x', published_at: '2026-12-01T00:00:00Z' }, { id: 'y', published_at: '2026-12-02T00:00:00Z', pinned: null },
    { id: 'z', published_at: '2026-11-01T00:00:00Z', pinned: true }])), ['z', 'y', 'x'])
same('the same moment: always the same order (by id)',
  ids(readerOrder([post('a', 5), post('b', 5)])), ids(readerOrder([post('b', 5), post('a', 5)])))
same('the list given is not changed', (() => {
  const list = [post('a', 1), post('b', 2, true)]
  readerOrder(list)
  return ids(list)
})(), ['a', 'b'])
same('an empty list', readerOrder([]), [])

/* Pinning changes only the order: the visibility filter still drops a
   pinned post that is hidden, scheduled or for another state */
const now = new Date('2026-12-13T20:00:00.000Z')
const shown = (list: P[], state: string) => ids(readerOrder(list.filter((p) => visibleToClientOf(p, state, now))))
const mixed = [
  post('visible', 3),
  post('pinned-visible', 1, true),
  post('pinned-hidden', 4, true, { published: false }),
  post('pinned-scheduled', 20, true),
  post('pinned-other-state', 5, true, { state: 'nw' }),
  post('pinned-all-states', 2, true, { state: null }),
]
same('a client of Bayern: only the posts they may see, pinned first',
  shown(mixed, 'by'), ['pinned-all-states', 'pinned-visible', 'visible'])
same('a client of Nordrhein-Westfalen: the other state\'s pinned post, and the one for all states',
  shown(mixed, 'nw'), ['pinned-other-state', 'pinned-all-states'])

if (failures.length > 0) {
  console.error(`${failures.length} NEWS ORDER TEST(S) FAILED:\n\n` + failures.join('\n\n'))
  process.exit(1)
}
console.log(`ALL NEWS ORDER TESTS PASSED (${passed} checks)`)
