import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import AdminLayout from './AdminLayout.tsx'
import { usePageTitle } from '../lib/usePageTitle.ts'
import { supabase } from '../lib/supabase.ts'
import { dataErrorMessage } from '../lib/dataErrors.ts'
import {
  groupNotifications, loadNotifications, markAllRead, markRead, NOTIFICATIONS_PAGE,
  type NotificationEvent, type NotificationRow,
} from '../lib/notifications.ts'
import styles from './Admin.module.css'
import own from './AdminNotificaciones.module.css'

type LoadResult =
  | { attempt: number; ok: true }
  | { attempt: number; ok: false; error: string }

/** /admin/notificaciones (DECISIONS.md, 13 Dec 2026, late night, "A
    notifications panel"; migration 13): what clients did, newest first,
    grouped by day in German time. Each row: the time, the client's name,
    what happened in plain Spanish, the start of a comment or message, and
    a link to the right admin page. A day's ticks, or "Mis dudas" saves, by
    one client are one row (src/lib/notifications.ts).

    "Read" is kept per admin, in the database: opening a row marks it read;
    "Marcar todo como leído" marks everything up to the newest event on
    screen, for this admin only. Unread rows carry a "Nuevo" chip (Para ti)
    and bold text, so the difference never rests on colour alone.

    No realtime: it loads when opened and on "Actualizar"; 50 events at a
    time, "Ver más" for older ones. Everything from the database is plain
    text, never HTML. The tab's title never holds a client's name. */
export default function AdminNotificaciones() {
  usePageTitle('Notificaciones · Administración · Medical Network')

  /* Every event loaded so far, newest first; null = not loaded yet */
  const [events, setEvents] = useState<NotificationEvent[] | null>(null)
  /* More to load: the last page was full */
  const [more, setMore] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<LoadResult | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [marking, setMarking] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  /* The first page, on opening and on "Actualizar" */
  useEffect(() => {
    if (!supabase) return
    const db = supabase
    let cancelled = false
    async function load() {
      try {
        const page = await loadNotifications(db, null)
        if (cancelled) return
        setEvents(page)
        setMore(page.length >= NOTIFICATIONS_PAGE)
        setNow(Date.now())
        setResult({ attempt, ok: true })
      } catch (err) {
        if (!cancelled) setResult({ attempt, ok: false, error: dataErrorMessage(err) })
      }
    }
    void load()
    return () => { cancelled = true }
  }, [attempt])
  const loading = result?.attempt !== attempt
  const loadError = result && !result.ok && !loading ? result.error : ''

  const days = useMemo(() => groupNotifications(events ?? [], now), [events, now])
  const newestId = events && events.length ? Math.max(...events.map((e) => e.id)) : null

  function refresh() {
    setError('')
    setStatus('')
    setAttempt((n) => n + 1)
  }

  /* "Ver más": the 50 events before the oldest one loaded */
  async function loadMore() {
    if (!supabase || !events || loadingMore) return
    setLoadingMore(true)
    setError('')
    setStatus('')
    try {
      const oldest = Math.min(...events.map((e) => e.id))
      const page = await loadNotifications(supabase, oldest)
      if (!mounted.current) return
      setEvents((loaded) => {
        const known = new Set((loaded ?? []).map((e) => e.id))
        return [...(loaded ?? []), ...page.filter((e) => !known.has(e.id))]
      })
      setMore(page.length >= NOTIFICATIONS_PAGE)
      setStatus(page.length ? 'Cargadas más notificaciones.' : 'No hay más notificaciones.')
    } catch (err) {
      if (mounted.current) setError('No se pudieron cargar más. ' + dataErrorMessage(err))
    } finally {
      if (mounted.current) setLoadingMore(false)
    }
  }

  /* Opening a row marks its unread events read: shown at once, saved in
     the background (the page changes straight away). If saving fails, the
     row is unread again next time. */
  function open(row: NotificationRow) {
    if (!supabase || row.unreadIds.length === 0) return
    const ids = new Set(row.unreadIds)
    setEvents((loaded) => loaded && loaded.map((e) => ids.has(e.id) ? { ...e, is_read: true } : e))
    void markRead(supabase, row.unreadIds).catch(() => undefined)
  }

  async function markAll() {
    if (!supabase || newestId === null || marking) return
    const upTo = newestId
    setMarking(true)
    setError('')
    setStatus('')
    try {
      await markAllRead(supabase, upTo)
      if (!mounted.current) return
      setEvents((loaded) => loaded && loaded.map((e) => e.id <= upTo ? { ...e, is_read: true } : e))
      setStatus('Todo marcado como leído.')
    } catch (err) {
      if (mounted.current) setError('No se pudo marcar como leído. ' + dataErrorMessage(err))
    } finally {
      if (mounted.current) setMarking(false)
    }
  }

  const anyUnread = days.some((d) => d.rows.some((r) => r.unread))

  return (
    <AdminLayout title="Notificaciones">
      <section className={styles.list} aria-labelledby="notif-heading" aria-busy={loading}>
        {/* Like the Novedades list: the buttons in the list's head (on a
            phone, under its title) */}
        <div className={styles.listHead + ' ' + own.head}>
          <h2 className={styles.sectionTitle} id="notif-heading">Lo que hicieron tus clientes</h2>
          <div className={own.buttons}>
            <button type="button" className={styles.smallBtn} onClick={refresh} disabled={loading || !supabase}>
              {loading && events ? 'Actualizando…' : 'Actualizar'}
            </button>
            {events && events.length > 0 && (
              <button
                type="button" className={styles.smallBtn}
                onClick={() => void markAll()} disabled={marking || loading || !anyUnread && !more}
              >
                {marking ? 'Marcando…' : 'Marcar todo como leído'}
              </button>
            )}
          </div>
        </div>

        <div className={styles.live} aria-live="assertive">
          {error && <p className={styles.error + ' ' + own.cellMessage}>{error}</p>}
        </div>
        <div className={styles.live} role="status">
          {status && <p className={styles.notice + ' ' + own.cellMessage}>{status}</p>}
        </div>

        {loadError && (
          <div className={styles.message + ' ' + styles.isError} role="alert">
            <p>No se pudieron cargar las notificaciones. {loadError}</p>
          </div>
        )}

        {!events ? (
          loading && <p className={styles.message} role="status">Cargando notificaciones…</p>
        ) : events.length === 0 ? (
          <p className={styles.message}>Todavía no hay notificaciones.</p>
        ) : (
          <>
            {days.map((day) => (
              <section key={day.date} className={own.day} aria-labelledby={'notif-day-' + day.date}>
                <h3 className={own.dayTitle} id={'notif-day-' + day.date}>{day.label}</h3>
                <ul className={own.rows}>
                  {day.rows.map((row) => (
                    <li key={row.key}>
                      <Row row={row} onOpen={() => open(row)} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {more && (
              <div className={own.more}>
                <button type="button" className={styles.smallBtn} onClick={() => void loadMore()} disabled={loadingMore}>
                  {loadingMore ? 'Cargando…' : 'Ver más'}
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </AdminLayout>
  )
}

/** One row: the whole cell is the link. Unread: the "Nuevo" chip and bold
    text. Everything is plain text. */
function Row({ row, onOpen }: { row: NotificationRow; onOpen: () => void }) {
  return (
    <Link
      to={row.link}
      className={own.row + (row.unread ? ' ' + own.isUnread : '')}
      onClick={onOpen}
    >
      <time className={own.time} dateTime={row.createdAt}>{row.time}</time>
      <span className={own.what}>
        {row.unread && <span className={own.chip}>Nuevo</span>}
        <span className={own.line}>
          <span className={own.name}>{row.clientName}</span>
          {' '}
          <span className={own.sentence}>
            {row.sentence.map((part, i) => part.lang
              ? <span key={i} lang={part.lang}>{part.text}</span>
              : <span key={i}>{part.text}</span>)}
          </span>
        </span>
        {row.excerpt && <span className={own.excerpt}>{row.excerpt}</span>}
      </span>
      <span className={own.arrow} aria-hidden="true">→</span>
    </Link>
  )
}
