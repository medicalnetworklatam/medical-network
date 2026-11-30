import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { supabase } from '../lib/supabase.ts'
import { CHECK_FAILED, dataErrorMessage, NOT_ALLOWED } from '../lib/dataErrors.ts'
import { initials } from '../lib/initials.ts'
import { linkify } from '../lib/linkify.tsx'
import { countChars, dbTrim, formatDateTime, MAX_CHARS } from '../lib/postText.ts'
import styles from './NewsComments.module.css'

/** One comment, as the page gets it (all plain text) */
interface Comment {
  id: string
  author_id: string
  author_name: string
  /** True when the author was an admin when they wrote it ("Equipo MNL").
      Set by the database only (migration 9). */
  is_staff: boolean
  body: string
  created_at: string
}

const COLUMNS = 'id, author_id, author_name, is_staff, body, created_at'
/** At most this many comments are loaded (oldest first); far more than a
    post is expected to get in the first version */
const LIMIT = 500
/** The counter under the writing box shows from this many characters on */
const COUNTER_FROM = 1800

/** Spanish message when the database refuses a new comment. (The speed
    limit has its own message in dataErrorMessage.) */
function publishErrorMessage(error: unknown): string {
  const code = (error as { code?: string } | null)?.code
  if (code === NOT_ALLOWED) return 'No tienes permiso para comentar esta novedad. Si crees que es un error, contáctanos.'
  if (code === CHECK_FAILED) return 'El comentario debe tener entre 1 y 2000 caracteres.'
  return dataErrorMessage(error)
}

/** The comments under a Novedades post (migration 9), on the full post's
    page (NovedadPost.tsx), in their own compact look, like comments on a
    social network (Ivan, 30 Nov 2026): a small "Comentarios (3)", the
    comments oldest first (a small initials circle, the name, "Equipo MNL",
    the date and "Eliminar" on one line, the text under it), then a slim
    writing box that grows as you type. Styles in NewsComments.module.css.

    Paid members and admins read and write; free members see a short
    message and nothing is asked of the database. The database (RLS)
    decides in the end: only comments on posts the reader can read, the
    author and the name set by the database, deleting only one's own
    (admins any). Nobody edits a comment.

    The page gives it a `key` (post and user), so another post or user
    always starts from nothing. */
export default function NewsComments({ postId, userId, isAdmin, canRead, shownName }: {
  postId: string
  userId: string
  isAdmin: boolean
  /** Paid member or admin (the website's check; RLS has the last word) */
  canRead: boolean
  shownName: string
}) {
  /* ---------- List ---------- */
  const [comments, setComments] = useState<Comment[] | null>(null)  // null = not loaded yet
  const [loading, setLoading] = useState(canRead)
  const [listError, setListError] = useState('')
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  /* Short Spanish messages for screen readers ("Comentario publicado.") */
  const [announcement, setAnnouncement] = useState('')

  /* The comments are loaded once, when the page opens (no "Actualizar"
     button: Ivan, 30 Nov 2026). Reloading the page shows new ones. */
  useEffect(() => {
    if (!canRead || !supabase) return
    const db = supabase
    let cancelled = false
    async function load() {
      setLoading(true)
      let rows: Comment[] | null = null
      let error = ''
      try {
        const answer = await db
          .from('news_comments')
          .select(COLUMNS)
          .eq('post_id', postId)
          .order('created_at', { ascending: true })
          .order('id', { ascending: true })
          .limit(LIMIT)
          .returns<Comment[]>()
        if (answer.error) error = dataErrorMessage(answer.error)
        else rows = answer.data ?? []
      } catch (err) {
        error = dataErrorMessage(err)
      }
      if (cancelled) return
      setLoading(false)
      setListError(error)  // on an error, the comments already shown stay
      if (rows) setComments(rows)
    }
    void load()
    return () => { cancelled = true }
  }, [canRead, postId])

  /* ---------- Writing box ---------- */
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [formError, setFormError] = useState('')
  const textRef = useRef<HTMLTextAreaElement>(null)
  const body = dbTrim(draft)
  const count = countChars(body)
  const tooLong = count > MAX_CHARS
  const canPublish = body !== '' && !tooLong && !sending

  /* The field starts as one line and grows with the text up to its CSS
     max-height (about 4 lines), then scrolls. Its height is set from code
     (the DOM's style property), which the site's CSP allows; a
     style="..." attribute would be blocked. Empty, it stays one line
     (the CSS min-height), whatever the placeholder needs. */
  useLayoutEffect(() => {
    const el = textRef.current
    if (!el) return
    if (draft === '') { el.style.height = ''; return }
    el.style.height = 'auto'
    el.style.height = el.scrollHeight + 2 + 'px'  // + the two 1px borders
  }, [draft, canRead])

  async function onPublish(e: FormEvent) {
    e.preventDefault()
    if (!canPublish || !supabase) return
    setSending(true)
    setFormError('')
    setAnnouncement('')
    try {
      // Only the post and the text: the database sets the author, the name,
      // the date and the "Equipo MNL" mark
      const { data, error } = await supabase
        .from('news_comments')
        .insert({ post_id: postId, body })
        .select(COLUMNS)
        .single<Comment>()
      if (!mounted.current) return
      if (error || !data) {
        setFormError(publishErrorMessage(error)) // the text stays in the box
        textRef.current?.focus()
        return
      }
      setDraft('')
      // The newest comment goes at the end, once
      setComments((list) => [...(list ?? []).filter((c) => c.id !== data.id), data])
      setAnnouncement('Comentario publicado.')
    } catch (err) {
      if (!mounted.current) return
      setFormError(publishErrorMessage(err))
      textRef.current?.focus()
    } finally {
      if (mounted.current) setSending(false)
    }
  }

  /* ---------- Delete ---------- */
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<{ id: string; message: string } | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)

  async function onDelete(comment: Comment) {
    if (deletingId || !supabase) return
    setDeletingId(comment.id)
    setDeleteError(null)
    setAnnouncement('')
    let message = ''
    try {
      // Ask for the deleted row back: if the database refuses (RLS), nothing
      // is deleted and nothing comes back, without any error
      const { data, error } = await supabase
        .from('news_comments')
        .delete()
        .eq('id', comment.id)
        .select('id')
      if (error) message = dataErrorMessage(error)
      else if (!data?.length) {
        message = 'No se pudo eliminar. Puede que ya se haya eliminado: vuelve a cargar la página.'
      }
    } catch (err) {
      message = dataErrorMessage(err)
    }
    if (!mounted.current) return
    setDeletingId(null)
    if (message) {
      setDeleteError({ id: comment.id, message })
      return
    }
    setConfirmingId(null)
    setComments((list) => (list ?? []).filter((c) => c.id !== comment.id))
    setAnnouncement('Comentario eliminado.')
    headingRef.current?.focus()
  }

  const total = comments?.length ?? 0

  return (
    <section className={styles.comments} aria-labelledby="comments-heading" aria-busy={loading}>
      <span className="sr-only" role="status">{announcement}</span>
      <h2 className={styles.heading} id="comments-heading" ref={headingRef} tabIndex={-1}>
        Comentarios{comments && total > 0 ? ` (${total})` : ''}
      </h2>

      {!canRead ? (
        <p className={styles.note}>Los comentarios son para miembros con el paquete completo.</p>
      ) : (
        <>
          {listError && (
            <p className={styles.error} role="alert">No se pudieron cargar los comentarios. {listError}</p>
          )}

          {!comments ? (
            loading && <p className={styles.note} role="status">Cargando comentarios…</p>
          ) : comments.length === 0 ? (
            <p className={styles.note}>Todavía no hay comentarios. Escribe el primero.</p>
          ) : (
            <ul className={styles.list}>
              {comments.map((comment) => (
                <CommentItem
                  key={comment.id}
                  comment={comment}
                  canDelete={isAdmin || comment.author_id === userId}
                  confirming={confirmingId === comment.id}
                  deleting={deletingId === comment.id}
                  error={deleteError?.id === comment.id ? deleteError.message : ''}
                  onAsk={() => { setConfirmingId(comment.id); setDeleteError(null) }}
                  onCancel={() => { setConfirmingId(null); setDeleteError(null) }}
                  onConfirm={() => void onDelete(comment)}
                />
              ))}
            </ul>
          )}

          {/* The writing box at the end: the reader's initials, a slim field
              that grows, a small "Publicar" */}
          <form className={styles.form} onSubmit={onPublish} noValidate>
            <div className={styles.formRow}>
              <span className={styles.avatar} aria-hidden="true">{initials(shownName)}</span>
              <label className="sr-only" htmlFor="comment-body">
                Tu comentario. Los demás miembros verán tu nombre como «{shownName}».
              </label>
              <textarea
                ref={textRef} id="comment-body" className={styles.field}
                rows={1} value={draft} placeholder="Escribe un comentario…"
                onChange={(e) => { setDraft(e.target.value); setFormError('') }}
                aria-describedby={(count >= COUNTER_FROM ? 'comment-count' : '') + (formError ? ' comment-error' : '') || undefined}
                aria-invalid={tooLong}
              />
              <button type="submit" className={styles.publish} disabled={!canPublish}>
                {sending ? 'Publicando…' : 'Publicar'}
              </button>
            </div>
            {count >= COUNTER_FROM && (
              <p className={styles.counter + (tooLong ? ' ' + styles.isOver : '')} id="comment-count">
                {count} / {MAX_CHARS}
                <span className="sr-only"> caracteres</span>
              </p>
            )}
            <div className={styles.live} aria-live="polite">
              {tooLong && <p className={styles.note}>Puedes escribir como máximo 2000 caracteres.</p>}
            </div>
            <div className={styles.live} aria-live="assertive">
              {formError && <p className={styles.error} id="comment-error">{formError}</p>}
            </div>
          </form>
        </>
      )}
    </section>
  )
}

/** One comment: the author's initials in a small circle; on one line the
    name, "Equipo MNL" when an admin wrote it, the date and, when allowed,
    "Eliminar"; the text under it (plain text with its web addresses as
    links, built by linkify, never HTML; CSS keeps its line breaks). The
    delete question stays small, inside the comment. */
function CommentItem({ comment, canDelete, confirming, deleting, error, onAsk, onCancel, onConfirm }: {
  comment: Comment
  canDelete: boolean
  confirming: boolean
  deleting: boolean
  error: string
  onAsk: () => void
  onCancel: () => void
  onConfirm: () => void
}) {
  // Found once per comment, not again on every key press in the form
  const text = useMemo(() => linkify(comment.body), [comment.body])
  const deleteRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  // Move the focus only after a click here, not when the comment first appears
  const moved = useRef(false)
  useEffect(() => {
    if (!moved.current) return
    if (confirming) cancelRef.current?.focus(); else deleteRef.current?.focus()
  }, [confirming])

  function ask() { moved.current = true; onAsk() }
  function cancel() { moved.current = true; onCancel() }
  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape' && !deleting) cancel()
  }

  return (
    <li className={styles.comment}>
      <span className={styles.avatar} aria-hidden="true">{initials(comment.author_name)}</span>
      <div className={styles.body}>
        <p className={styles.meta}>
          <span className={styles.name}>{comment.author_name}</span>
          {/* Marked by the database on comments written by an admin */}
          {comment.is_staff && <span className={styles.staff}>Equipo MNL</span>}
          <time className={styles.when} dateTime={comment.created_at}>{formatDateTime(comment.created_at)}</time>
          {canDelete && !confirming && (
            <button type="button" className={styles.textBtn} ref={deleteRef} onClick={ask}>
              Eliminar
            </button>
          )}
        </p>
        <p className={styles.text}>{text}</p>
        {canDelete && confirming && (
          <div className={styles.confirm} role="group" aria-label="Confirmar eliminación" onKeyDown={onKeyDown}>
            <p className={styles.confirmText}>¿Eliminar este comentario?</p>
            <button type="button" className={styles.danger} onClick={onConfirm} disabled={deleting}>
              {deleting ? 'Eliminando…' : 'Sí, eliminar'}
            </button>
            <button type="button" className={styles.cancel} ref={cancelRef} onClick={cancel} disabled={deleting}>
              Cancelar
            </button>
          </div>
        )}
        <div className={styles.live} aria-live="assertive">
          {error && <p className={styles.error}>{error}</p>}
        </div>
      </div>
    </li>
  )
}
