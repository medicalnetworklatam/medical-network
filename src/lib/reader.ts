import { createContext, useContext } from 'react'
import { useProfile } from './profile.ts'
import { isStateId } from './viewAs.ts'

/* Who Novedades, the full post and the chat are drawn for:
   - a client: their own Bundesland (from their profile), in the dark
     column, at /novedades, /novedades/<id> and /chat;
   - an admin in "Ver como cliente" (DECISIONS.md, 13 Dec 2026, late
     night): the state in the address, in the view mode's frame
     (ViewAsLayout.tsx), at /admin/vista/<state>/… (ViewAs.tsx fills in
     ReaderContext). */

export interface Reader {
  /** The Bundesland whose posts and chat are shown, or null (none chosen) */
  stateId: string | null
  /** true in "Ver como cliente" */
  viewAs: boolean
  /** Where the list is, a post is and the chat is */
  listPath: string
  postPath: (id: string) => string
  chatPath: string
}

/** Filled in only inside "Ver como cliente" */
export const ReaderContext = createContext<Reader | null>(null)

/** The reader of the open page: the view mode's state, else the logged-in
    client's own one */
export function useReader(): Reader {
  const viewAs = useContext(ReaderContext)
  const { profile } = useProfile()
  if (viewAs) return viewAs
  const own = profile?.main_state
  return {
    stateId: isStateId(own) ? own : null,
    viewAs: false,
    listPath: '/novedades',
    postPath: (id) => '/novedades/' + id,
    chatPath: '/chat',
  }
}
