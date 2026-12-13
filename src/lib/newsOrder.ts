/* The order of the Novedades list (DECISIONS.md, 13 Dec 2026, late night:
   "A pinned post"), for clients and for "Ver como cliente": pinned posts
   first, the newest pinned one at the top; then every other post, newest
   first. Several posts may be pinned.

   Pinning changes only the order, never who sees a post: the request and
   visibleToClientOf() (src/lib/viewAs.ts) still decide that, and the
   database (RLS) for clients. Tested by tests/newsOrder.test.ts. */

export interface Orderable {
  id: string
  published_at: string
  /** Pinned to the top (migration 11). Missing = not pinned. */
  pinned?: boolean | null
}

/** The posts in the reader's order: pinned first, each group newest first
    (by publish date, then by id for the very same moment, so the order
    never jumps between two loads) */
export function readerOrder<T extends Orderable>(posts: readonly T[]): T[] {
  return [...posts].sort((a, b) =>
    Number(b.pinned === true) - Number(a.pinned === true)
    || Date.parse(b.published_at) - Date.parse(a.published_at)
    || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
}
