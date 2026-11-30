import { createContext, useContext } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ExpedienteNews } from './expediente.ts'

/* The new-note dot (DECISIONS.md, 30 Nov 2026; migration 10).

   AreaLayout.tsx asks the database once per page (expediente_news(), no
   arguments: it always answers about the logged-in user only) and shares
   the answer here, so Mi expediente can mark it as seen once it has shown
   the step. The database decides what counts as new. */

export interface NewsState {
  /** The newest unseen change, or null (nothing new, not asked, or not
      loaded yet) */
  news: ExpedienteNews | null
  /** Mi expediente has shown the step: save "seen" and hide the dot */
  markSeen: () => void
}

export const NewsContext = createContext<NewsState>({ news: null, markSeen: () => {} })

export function useExpedienteNews(): NewsState {
  return useContext(NewsContext)
}

/** The newest unseen change of the logged-in client, or null */
export async function loadNews(db: SupabaseClient): Promise<ExpedienteNews | null> {
  const { data, error } = await db.rpc('expediente_news')
  if (error) throw error
  const rows = (Array.isArray(data) ? data : []) as ExpedienteNews[]
  return rows[0] ?? null
}

/** Saves "seen now" for the logged-in client. The database sets the date
    itself (seen_at = now()), whatever is sent. Only seen_at may be changed
    (migration 10): change the row, or add it the first time. */
export async function saveSeen(db: SupabaseClient, userId: string): Promise<void> {
  const update = () => db.from('expediente_seen')
    .update({ seen_at: new Date().toISOString() })  // replaced by now() in the database
    .eq('user_id', userId).select('user_id').maybeSingle()
  let result = await update()
  if (!result.error && !result.data) {
    const inserted = await db.from('expediente_seen').insert({ user_id: userId }).select('user_id').single()
    // Added meanwhile from another device: change it instead
    result = inserted.error?.code === '23505' ? await update() : inserted
  }
  if (result.error) throw result.error
}
