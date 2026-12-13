/* The admins' notifications panel (DECISIONS.md, 13 Dec 2026, late night,
   "A notifications panel"; migration 13).

   The database records what clients do (triggers on their own rows) in
   notification_events, and which of those each admin has read in
   notification_reads. This file:
     - asks for them, through the four functions of migration 13
     - groups them for the panel: by day in German time, newest first;
       several ticks, or several "Mis dudas" saves, by the same client on
       the same German day become one row
     - writes each row's sentence in plain Spanish and picks its link

   Everything shown comes from the database and is drawn as plain text,
   never as HTML. The pure functions are tested by
   tests/notifications.test.ts (npm test). */

import type { SupabaseClient } from '@supabase/supabase-js'
import { utcToBerlin } from './berlinTime.ts'
import { isStateId, stateName, viewAsPaths } from './viewAs.ts'

/** What a client did (the kinds of migration 13) */
export type NotificationKind = 'comment' | 'chat' | 'dudas' | 'tick' | 'cv' | 'state' | 'name'

/** One event, as public.admin_notifications() returns it. The client's
    name, the post and the text are read live from their own tables. */
export interface NotificationEvent {
  id: number
  kind: NotificationKind
  created_at: string
  /** Read by the logged-in admin */
  is_read: boolean
  client_id: string
  first_name: string | null
  last_names: string | null
  email: string | null
  /** The client's state today (for a comment on an all-states post) */
  client_state: string | null
  /** A comment: its post, the post's title and state (null = all states) */
  post_id: string | null
  post_title: string | null
  post_state: string | null
  /** A chat message: its chat's state */
  message_state: string | null
  /** The start of a comment or message (at most 300 characters) */
  excerpt: string | null
  /** "eligió …": the state that was chosen */
  chosen_state: string | null
}

/** The part of an event the grouping and the count need */
export type GroupableEvent = Pick<NotificationEvent, 'id' | 'kind' | 'created_at' | 'client_id'>

/** Events per page of the panel ("Ver más" asks for the next one) */
export const NOTIFICATIONS_PAGE = 50

/** The most unread events the tile is told about (the function's limit) */
export const UNREAD_LIMIT = 1000

/** A piece of a sentence; `lang: 'de'` for a German state name */
export interface SentencePart {
  text: string
  lang?: 'de'
}

/** One row of the panel: one event, or a day's ticks or dudas saves of one
    client together */
export interface NotificationRow {
  /** Stable key for React */
  key: string
  kind: NotificationKind
  /** Every event in the row, newest first */
  ids: number[]
  /** The ones the admin hasn't read yet: opening the row marks these */
  unreadIds: number[]
  unread: boolean
  /** The newest event's moment */
  createdAt: string
  /** "14:05", German time */
  time: string
  clientId: string
  clientName: string
  sentence: SentencePart[]
  /** The admin page the row opens */
  link: string
  /** The start of the comment or message, or null */
  excerpt: string | null
}

/** One day of the panel */
export interface NotificationDay {
  /** "2026-12-13" (German date) */
  date: string
  /** "Hoy", "Ayer", "viernes 11 de diciembre", "lunes 29 de diciembre de 2025" */
  label: string
  rows: NotificationRow[]
}

/** The German date of a moment: "2026-12-13" ('' if it can't be read) */
export function berlinDate(iso: string): string {
  return utcToBerlin(iso).date
}

/** Which row an event belongs to: ticks and dudas saves share one per
    client and German day; every other event has its own. */
export function groupKey(event: GroupableEvent): string {
  if (event.kind === 'tick' || event.kind === 'dudas') {
    return event.kind + ':' + event.client_id + ':' + berlinDate(event.created_at)
  }
  return 'event:' + event.id
}

/** How many rows of the panel the unread events make (what the tile says) */
export function countRows(events: readonly GroupableEvent[]): number {
  return new Set(events.map(groupKey)).size
}

/** The tile's status line, in words: "Nada sin leer", "1 sin leer",
    "3 sin leer"; when the list was cut at UNREAD_LIMIT, "Más de 300 sin
    leer" (the count is a minimum then) */
export function unreadText(count: number, cut: boolean): string {
  if (count === 0) return 'Nada sin leer'
  return (cut ? 'Más de ' : '') + count + ' sin leer'
}

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** The day before a German date ("2026-12-01" → "2026-11-30") */
function dayBefore(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10)
}

/** A day's heading: "Hoy", "Ayer", "viernes 11 de diciembre", and the year
    too when it isn't this year: "lunes 29 de diciembre de 2025" */
export function dayLabel(date: string, nowMs: number): string {
  const today = utcToBerlin(nowMs).date
  if (date === today) return 'Hoy'
  if (date === dayBefore(today)) return 'Ayer'
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!match) return ''
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  const label = weekday + ' ' + d + ' de ' + MONTHS[m - 1]
  return date.slice(0, 4) === today.slice(0, 4) ? label : label + ' de ' + y
}

/** The client's name as the panel shows it: "Inés María García", else
    their email, else "Cliente sin nombre" */
export function eventClientName(event: Pick<NotificationEvent, 'first_name' | 'last_names' | 'email'>): string {
  const name = [event.first_name?.trim(), event.last_names?.trim()].filter(Boolean).join(' ')
  return name || event.email?.trim() || 'Cliente sin nombre'
}

/** A state's German name, marked German; or nothing for a code we don't know */
function statePart(code: string | null): SentencePart[] {
  const name = stateName(code)
  return name ? [{ text: name, lang: 'de' }] : []
}

/** What happened, in plain Spanish (after the client's name). `count`: how
    many events the row holds (the ticks). */
export function sentenceOf(event: Pick<NotificationEvent,
  'kind' | 'post_title' | 'message_state' | 'chosen_state'>, count = 1): SentencePart[] {
  switch (event.kind) {
    case 'comment': {
      const title = event.post_title?.trim()
      return title
        ? [{ text: 'comentó en «' + title + '»' }]
        : [{ text: 'comentó en una novedad' }]
    }
    case 'chat': {
      const state = statePart(event.message_state)
      return state.length
        ? [{ text: 'escribió en el chat de ' }, ...state]
        : [{ text: 'escribió en un chat' }]
    }
    case 'dudas':
      return [{ text: 'guardó sus dudas' }]
    case 'tick':
      return [{ text: 'marcó ' + count + (count === 1 ? ' paso' : ' pasos') + ' de su expediente' }]
    case 'cv':
      return [{ text: 'envió su currículum' }]
    case 'state': {
      const state = statePart(event.chosen_state)
      return state.length ? [{ text: 'eligió ' }, ...state] : [{ text: 'eligió su estado' }]
    }
    case 'name':
      return [{ text: 'completó su perfil' }]
  }
}

/** A sentence as one string (for tests and screen-reader names) */
export function sentenceText(parts: readonly SentencePart[]): string {
  return parts.map((p) => p.text).join('')
}

/** The admin page a row opens:
    - a comment: the post in "Ver como cliente", in the post's state (or,
      for a post for all states, the client's state); with neither, the
      post's admin page
    - a chat message: that state's chat in "Ver como cliente"
    - dudas and ticks: the client's Expediente page
    - the CV: the client's Currículum page
    - a state chosen, the name step: the client's hub */
export function linkOf(event: Pick<NotificationEvent,
  'kind' | 'client_id' | 'post_id' | 'post_state' | 'client_state' | 'message_state'>): string {
  const client = '/admin/clientes/' + event.client_id
  switch (event.kind) {
    case 'comment': {
      if (!event.post_id) return '/admin/novedades'
      const state = event.post_state ?? event.client_state
      return isStateId(state) ? viewAsPaths(state).post(event.post_id) : '/admin/novedades/' + event.post_id
    }
    case 'chat':
      return isStateId(event.message_state) ? viewAsPaths(event.message_state).chat : '/admin/vista'
    case 'dudas':
    case 'tick':
      return client + '/expediente'
    case 'cv':
      return client + '/curriculum'
    case 'state':
    case 'name':
      return client
  }
}

/** The panel's days and rows, from the events loaded so far (newest first,
    in any number of pages). A group takes the place of its newest event,
    and is unread when any of its events is. A group cut by a page's end
    joins up once the next page is loaded. */
export function groupNotifications(events: readonly NotificationEvent[], nowMs: number): NotificationDay[] {
  const sorted = [...events].sort((a, b) => b.id - a.id)
  const groups = new Map<string, NotificationEvent[]>()
  for (const event of sorted) {
    const key = groupKey(event)
    const group = groups.get(key)
    if (group) group.push(event)
    else groups.set(key, [event])
  }

  const days = new Map<string, NotificationDay>()
  for (const [key, group] of groups) {
    const newest = group[0]
    const unreadIds = group.filter((e) => !e.is_read).map((e) => e.id)
    const row: NotificationRow = {
      key,
      kind: newest.kind,
      ids: group.map((e) => e.id),
      unreadIds,
      unread: unreadIds.length > 0,
      createdAt: newest.created_at,
      time: utcToBerlin(newest.created_at).time,
      clientId: newest.client_id,
      clientName: eventClientName(newest),
      sentence: sentenceOf(newest, group.length),
      link: linkOf(newest),
      excerpt: (newest.kind === 'comment' || newest.kind === 'chat') && newest.excerpt?.trim()
        ? newest.excerpt.trim() : null,
    }
    const date = berlinDate(newest.created_at)
    const day = days.get(date)
    if (day) day.rows.push(row)
    else days.set(date, { date, label: dayLabel(date, nowMs), rows: [row] })
  }
  return [...days.values()]
}

/* ---------------------------------------------------------------------------
   Requests (migration 13's functions; each runs with the admin's own rights)
   --------------------------------------------------------------------------- */

/** A page of events, newest first: the newest ones, or those before
    `beforeId` ("Ver más") */
export async function loadNotifications(db: SupabaseClient, beforeId: number | null): Promise<NotificationEvent[]> {
  const { data, error } = await db.rpc('admin_notifications', { before_id: beforeId })
  if (error) throw error
  return (data ?? []) as NotificationEvent[]
}

/** The number of unread rows for the tile on /admin; `cut`: there were
    more unread events than the function gives at once */
export async function loadUnreadCount(db: SupabaseClient): Promise<{ count: number; cut: boolean }> {
  const { data, error } = await db.rpc('admin_unread_notifications')
  if (error) throw error
  const events = (data ?? []) as GroupableEvent[]
  return { count: countRows(events), cut: events.length >= UNREAD_LIMIT }
}

/** Marks these events read, for the logged-in admin only */
export async function markRead(db: SupabaseClient, ids: readonly number[]): Promise<void> {
  if (ids.length === 0) return
  const { error } = await db.rpc('mark_notifications_read', { ids })
  if (error) throw error
}

/** "Marcar todo como leído": every event up to `upTo` (the newest one on
    screen), for the logged-in admin only */
export async function markAllRead(db: SupabaseClient, upTo: number): Promise<void> {
  const { error } = await db.rpc('mark_all_notifications_read', { up_to: upTo })
  if (error) throw error
}
