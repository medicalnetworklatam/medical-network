import { useEffect, useRef, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase.ts'
import { CHECK_FAILED, dataErrorMessage, NOT_ALLOWED } from '../lib/dataErrors.ts'
import { initials } from '../lib/initials.ts'
import { countChars, dbTrim, MAX_CHARS } from '../lib/postText.ts'
import { PostCard, type Post } from './PostBoard.tsx'
import board from './Comunidad.module.css'
import styles from './Novedades.module.css'

/** One comment, as the page gets it (all plain text). The same fields as a
    community post, so it is drawn by the same card (PostCard). */
type Comment = Post

const COLUMNS = 'id, author_id, author_name, is_staff, body, created_at'
/** At most this many comments are loaded (oldest first); far more than a
    post is expected to get in the first version */
const LIMIT = 500

/** Spanish message when the database refuses a new comment. (The speed
    limit has its own message in dataErrorMessage.) */
function publishErrorMessage(error: unknown): string {
  const code = (error as { code?: string } | null)?.code
  if (code === NOT_ALLOWED) return 'No tienes permiso para comentar esta novedad. Si crees que es un error, contáctanos.'
  if (code === CHECK_FAILED) return 'El comentario debe tener entre 1 y 2000 caracteres.'
  return dataErrorMessage(error)
}

/** The comments under a Novedades post (migration 9), on the full post's
    page (NovedadPost.tsx): "Comentarios", the comments oldest first, then
    the writing box at the end. Each comment is a card like Comunidad's
    (initials, name, "Equipo MNL", date, the text with safe links, and
    "Eliminar" with an in-page confirmation in Alerta).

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
  const [attempt, setAttempt] = useState(0)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  /* Short Spanish messages for screen readers ("Comentario publicado.") */
  const [announcement, setAnnouncement] = useState('')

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
  }, [canRead, postId, attempt])

  /* ---------- Form ---------- */
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [formError, setFormError] = useState('')
  const textRef = useRef<HTMLTextAreaElement>(null)
  const body = dbTrim(draft)
  const count = countChars(body)
  const tooLong = count > MAX_CHARS
  const canPublish = body !== '' && !tooLong && !sending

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
        message = 'No se pudo eliminar. Puede que ya se haya eliminado: pulsa «Actualizar».'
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
      <div className={board.feedHead}>
        <h2 className={board.sectionTitle} id="comments-heading" ref={headingRef} tabIndex={-1}>
          Comentarios{comments && total > 0 ? ` (${total})` : ''}
        </h2>
        {canRead && (
          <button
            type="button" className={board.smallBtn}
            onClick={() => setAttempt((n) => n + 1)} disabled={loading}
          >
            {loading && comments ? 'Actualizando…' : 'Actualizar'}
          </button>
        )}
      </div>

      {!canRead ? (
        <p className={board.message}>Los comentarios son para miembros con el paquete completo.</p>
      ) : (
        <>
          {listError && (
            <div className={board.message + ' ' + board.isError} role="alert">
              <p>No se pudieron cargar los comentarios. {listError}</p>
            </div>
          )}

          {/* The comments, oldest first, one card each */}
          {!comments ? (
            loading && <p className={board.message} role="status">Cargando comentarios…</p>
          ) : comments.length === 0 ? (
            <p className={board.message}>Todavía no hay comentarios. Escribe el primero.</p>
          ) : (
            comments.map((comment) => (
              <PostCard
                key={comment.id}
                post={comment}
                confirmText="¿Eliminar este comentario?"
                canDelete={isAdmin || comment.author_id === userId}
                confirming={confirmingId === comment.id}
                deleting={deletingId === comment.id}
                error={deleteError?.id === comment.id ? deleteError.message : ''}
                onAsk={() => { setConfirmingId(comment.id); setDeleteError(null) }}
                onCancel={() => { setConfirmingId(null); setDeleteError(null) }}
                onConfirm={() => void onDelete(comment)}
              />
            ))
          )}

          {/* The writing box at the end, like the board's post box */}
          <div className={board.composer + ' ' + styles.commentsComposer}>
            <div className={board.composerHead}>
              <span className={board.avatar} aria-hidden="true">{initials(shownName)}</span>
              <div className={board.composerWho}>
                <p className={board.composerName}>{shownName}</p>
                <p className={board.composerIntro}>
                  Comenta esta novedad. Solo texto. Los demás miembros verán tu nombre como «{shownName}».
                </p>
              </div>
            </div>
            <form className={board.composerForm} onSubmit={onPublish} noValidate>
              <label className="sr-only" htmlFor="comment-body">Tu comentario</label>
              <textarea
                ref={textRef} id="comment-body" className={board.textarea + ' ' + board.composerText}
                rows={3} value={draft}
                onChange={(e) => { setDraft(e.target.value); setFormError('') }}
                aria-describedby={'comment-count' + (formError ? ' comment-error' : '')}
                aria-invalid={tooLong}
              />
              <div className={board.formRow}>
                <p className={board.counter + (tooLong ? ' ' + board.isOver : '')} id="comment-count">
                  {count} / {MAX_CHARS}
                  <span className="sr-only"> caracteres</span>
                </p>
                <button type="submit" className={board.primaryBtn} disabled={!canPublish}>
                  {sending ? 'Publicando…' : 'Comentar'}
                </button>
              </div>
              <div className={board.live} aria-live="polite">
                {tooLong && <p className={board.fieldNote}>Puedes escribir como máximo 2000 caracteres.</p>}
              </div>
              <div className={board.live} aria-live="assertive">
                {formError && <p className={board.error} id="comment-error">{formError}</p>}
              </div>
            </form>
          </div>
        </>
      )}
    </section>
  )
}
