/* "Ver como cliente" (DECISIONS.md, 13 Dec 2026, late night): an admin
   picks one of the 16 Bundesländer and sees Novedades (the list and the
   full post) and that state's chat as a paid client of that state sees
   them. The state lives in the address, never in the browser's storage:

     /admin/vista                          choose a state
     /admin/vista/<state>/novedades        the list
     /admin/vista/<state>/novedades/<id>   the full post
     /admin/vista/<state>/chat             the state's chat

   <state> is the map's short code ("by", "nw", "th"…).

   Admins may read every post (RLS), so the pages filter: the request asks
   only for what a client of the state may see, and visibleToClientOf()
   checks every post again before it is shown. Plain functions, so
   tests/viewAs.test.ts can check them without a browser or a database. */

import { MAP_SHAPES } from '../estados/mapShapes.ts'

/** The 16 Bundesländer's codes */
export const STATE_IDS: readonly string[] = MAP_SHAPES.map((s) => s.id)

/** True only for one of the 16 codes, exactly as the map writes it */
export function isStateId(value: unknown): value is string {
  return typeof value === 'string' && STATE_IDS.includes(value)
}

/** The German name of a state code, '' for anything else */
export function stateName(id: string | null): string {
  return MAP_SHAPES.find((s) => s.id === id)?.name ?? ''
}

/** The part of a news post the filter looks at */
export interface PostVisibility {
  published: boolean
  /** When it goes out (an ISO date); a later date = scheduled */
  published_at: string
  /** Its Bundesland, or null for all states */
  state: string | null
}

/** True when a paid client of `state` may see this post: it is published,
    its date has come (now or earlier), and it is for that state or for all
    states. Anything else, or a post with a date that can't be read, is
    false: hidden and scheduled posts never pass. */
export function visibleToClientOf(post: PostVisibility, state: string, now: Date): boolean {
  if (!isStateId(state)) return false
  if (post.published !== true) return false
  const at = Date.parse(post.published_at)
  if (Number.isNaN(at) || Number.isNaN(now.getTime()) || at > now.getTime()) return false
  return post.state === null || post.state === state
}

/** The request's own filter on the state, for the database's "or": posts
    for all states (state is empty) or for this one. Only called with one
    of the 16 codes, so nothing else can end up in the request. */
export function stateFilter(state: string): string {
  if (!isStateId(state)) throw new Error('not a Bundesland code: ' + state)
  return 'state.is.null,state.eq.' + state
}

/** The addresses of the mode for one state */
export function viewAsPaths(state: string): { list: string; post: (id: string) => string; chat: string } {
  const base = '/admin/vista/' + state
  return {
    list: base + '/novedades',
    post: (id) => base + '/novedades/' + id,
    chat: base + '/chat',
  }
}
