import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import AdminNewsPage, { type NewsPage } from './AdminNewsPage.tsx'
import { BigLinks } from './AdminLayout.tsx'
import { STATUS_CLASS } from './adminNewsStatus.ts'
import type { PublishedNotice } from './AdminNovedadNueva.tsx'
import { supabase } from '../lib/supabase.ts'
import { dataErrorMessage, NOT_ALLOWED } from '../lib/dataErrors.ts'
import { formatBerlinDateTime } from '../lib/berlinTime.ts'
import {
  NEWS_COLUMNS, NEWS_STATUS_LABEL, newsFilesText, newsStatus, stateName, type NewsPost,
} from '../lib/adminData.ts'
import {
  deleteNewsPost, deleteQuestion, type DeletedNotice, type DeleteSteps, type StoredFile,
} from '../lib/deleteNews.ts'
import type { SupabaseClient } from '@supabase/supabase-js'
import styles from './Admin.module.css'

type Files =
  | { postId: string; ok: true; photos: number; pdfs: number; videos: number }
  | { postId: string; ok: false; error: string }

/** /admin/novedades/<id> (and any other address under it): the post's title,
    its publication ("Ocultar" / "Volver a publicar", "Fijar" / "Quitar de
    fijadas"; DECISIONS.md, 13 Dec 2026, late night; "Eliminar novedad",
    13 Dec 2026, night, later) and two big buttons,
    "Texto y publicación" and "Fotos y PDF", each with a one-line status
    (DECISIONS.md, 21 Nov 2026, night, latest). Drawn only once the post is
    loaded (AdminNewsPage.tsx). */
export default function AdminNovedad() {
  return (
    <AdminNewsPage>
      {(page) => <NewsHub {...page} />}
    </AdminNewsPage>
  )
}

function NewsHub({ postId, post, setPost, loading }: NewsPage) {
  /* Only the number of photos, videos and PDF: no file names, no signed links */
  const [files, setFiles] = useState<Files | null>(null)
  useEffect(() => {
    if (!supabase) return
    const db = supabase
    let cancelled = false
    async function load() {
      let next: Files
      try {
        const count = async (kind: 'image' | 'pdf' | 'video') => {
          const { count, error } = await db.from('news_attachments')
            .select('id', { count: 'exact', head: true })
            .eq('post_id', postId).eq('kind', kind)
          if (error) throw error
          return count ?? 0
        }
        const [photos, pdfs, videos] = await Promise.all([count('image'), count('pdf'), count('video')])
        next = { postId, ok: true, photos, pdfs, videos }
      } catch (err) {
        next = { postId, ok: false, error: dataErrorMessage(err) }
      }
      if (!cancelled) setFiles(next)
    }
    void load()
    return () => { cancelled = true }
  }, [postId])
  const current = files?.postId === postId ? files : null  // null = loading
  const [now, setNow] = useState(() => Date.now())
  const state = stateName(post.state)

  return (
    <>
      <Publication post={post} setPost={setPost} loading={loading} now={now} setNow={setNow} />
      {current && !current.ok && (
        <div className={styles.message + ' ' + styles.isError} role="alert">
          <p>No se pudo cargar el resumen de la novedad. {current.error}</p>
        </div>
      )}
      <BigLinks
        label="Secciones de la novedad"
        items={[
          {
            to: `/admin/novedades/${postId}/texto`,
            title: 'Texto y publicación',
            // Everything from the database is plain text
            status: (
              <>
                {NEWS_STATUS_LABEL[newsStatus(post, now)]}
                {post.pinned && ' · Fijada'}
                {' · '}{formatBerlinDateTime(post.published_at)}
                {' · '}{post.state ? <span lang="de">{state || post.state}</span> : 'Todos los estados'}
                {' · '}{post.paid_only ? 'Solo de pago' : 'También gratis'}
              </>
            ),
          },
          {
            to: `/admin/novedades/${postId}/archivos`,
            title: 'Fotos y PDF',
            status: !current ? 'Cargando…' : current.ok ? newsFilesText(current.photos, current.pdfs, current.videos) : undefined,
          },
        ]}
      />
    </>
  )
}

/** Spanish message when the database refuses a change of the post */
function changeErrorMessage(error: unknown): string {
  if ((error as { code?: string } | null)?.code === NOT_ALLOWED) {
    return 'No tienes permiso para cambiar las novedades.'
  }
  return dataErrorMessage(error)
}

type Busy = null | 'hide' | 'show' | 'pin' | 'count' | 'delete'

/** The three steps of deleting a post (src/lib/deleteNews.ts), with Supabase */
function deleteSteps(db: SupabaseClient): DeleteSteps {
  return {
    async readFiles(postId) {
      const { data, error } = await db.from('news_attachments').select('kind, path, thumb_path')
        .eq('post_id', postId).returns<StoredFile[]>()
      return error ? { ok: false, error: dataErrorMessage(error) } : { ok: true, value: data ?? [] }
    },
    async deleteRow(postId) {
      const { data, error } = await db.from('news_posts').delete().eq('id', postId).select('id')
      if (error) return { ok: false, error: deleteErrorMessage(error) }
      if (!data || data.length === 0) {
        return { ok: false, error: 'No se eliminó. Puede que la novedad ya no exista: vuelve a «Novedades».' }
      }
      return { ok: true, value: undefined }
    },
    async removeFiles(bucket, paths) {
      const { data, error } = await db.storage.from(bucket).remove(paths)
      return error || (data ?? []).length < paths.length
        ? { ok: false, error: 'not removed' }
        : { ok: true, value: undefined }
    },
  }
}

/** Spanish message when the database refuses to delete the post */
function deleteErrorMessage(error: unknown): string {
  if ((error as { code?: string } | null)?.code === NOT_ALLOWED) {
    return 'No tienes permiso para eliminar novedades.'
  }
  return dataErrorMessage(error)
}

/** Count-only: how many rows of `table` belong to the post */
async function countOf(db: SupabaseClient, table: 'news_attachments' | 'news_comments', postId: string): Promise<number> {
  const { count, error } = await db.from(table).select('id', { count: 'exact', head: true }).eq('post_id', postId)
  if (error) throw error
  return count ?? 0
}

/** The post's publication, on its page: what clients see now, then
    - "Ocultar" (asks first, in the page; the confirmation is Alerta) or
      "Volver a publicar" (keeps the post's date: with a future date it is
      "Programada" again). The date itself is changed in "Texto y
      publicación".
    - "Fijar" / "Quitar de fijadas" (migration 11): pinned posts come first
      in Novedades. Pinning changes only the order, never who sees it.
    - "Eliminar novedad" (Alerta; asks first, in the page, with the counts
      of its files and comments): src/lib/deleteNews.ts runs the steps,
      then the admin lands on /admin/novedades with "Novedad eliminada."
    Each change sends only its one column. */
function Publication({ post, setPost, loading, now, setNow }: {
  post: NewsPost
  setPost: (post: NewsPost) => void
  loading: boolean
  now: number
  setNow: (now: number) => void
}) {
  const location = useLocation()
  /* Set by the new-post screen when it opens this page (AdminNovedadNueva.tsx) */
  const fromComposer = (location.state as Partial<PublishedNotice> | null)?.published === true
    ? location.state as PublishedNotice : null
  const navigate = useNavigate()
  const [busy, setBusy] = useState<Busy>(null)
  /* Which in-page question is open: null, "Ocultar" or "Eliminar novedad"
     (with its question, counts included) */
  const [asking, setAsking] = useState<null | 'hide' | { question: string }>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(() => !fromComposer ? ''
    : fromComposer.scheduledAt
      ? `Programada: «${post.title}». Los clientes la verán desde el ${formatBerlinDateTime(fromComposer.scheduledAt)}.`
      : `Publicada: «${post.title}». Los clientes ya la ven.`)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const mainRef = useRef<HTMLButtonElement>(null)
  const deleteRef = useRef<HTMLButtonElement>(null)
  /* After a change, the focus goes back to the main button (its words
     change), or to "Eliminar novedad" after its question is cancelled */
  const refocus = useRef<null | 'main' | 'delete'>(null)
  useEffect(() => {
    if (asking) cancelRef.current?.focus()
  }, [asking])
  useEffect(() => {
    if (!refocus.current || busy) return
    const target = refocus.current === 'delete' ? deleteRef : mainRef
    refocus.current = null
    target.current?.focus()
  }, [busy, post, asking])

  const status = newsStatus(post, now)
  const waiting = busy !== null || loading || !supabase

  async function change(kind: Exclude<Busy, null>, fields: { published: boolean } | { pinned: boolean }, done: string) {
    if (waiting || !supabase) return
    setBusy(kind)
    setError('')
    setNotice('')
    try {
      const { data, error } = await supabase.from('news_posts').update(fields).eq('id', post.id)
        .select(NEWS_COLUMNS).maybeSingle<NewsPost>()
      if (error || !data) {
        setError(error ? changeErrorMessage(error) : 'No se guardó. Puede que la novedad ya no exista: vuelve a «Novedades».')
        return
      }
      setNow(Date.now())
      setPost(data)
      setAsking(null)
      setNotice(done)
      if (kind !== 'pin') refocus.current = 'main'
    } catch (err) {
      setError(changeErrorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  /* "Eliminar novedad": first the counts (count-only), then the question */
  async function askDelete() {
    if (waiting || !supabase) return
    const db = supabase
    setBusy('count')
    setError('')
    setNotice('')
    try {
      const [files, comments] = await Promise.all([
        countOf(db, 'news_attachments', post.id), countOf(db, 'news_comments', post.id),
      ])
      setAsking({ question: deleteQuestion(post.title, files, comments) })
    } catch (err) {
      setError(dataErrorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  async function confirmDelete() {
    if (waiting || !supabase) return
    setBusy('delete')
    setError('')
    setNotice('')
    try {
      const outcome = await deleteNewsPost(deleteSteps(supabase), post.id)
      if (outcome.kind === 'not-deleted') {
        setError(outcome.error)
        return
      }
      const state: DeletedNotice = { deleted: true, filesLeft: outcome.filesLeft }
      navigate('/admin/novedades', { state })
    } finally {
      setBusy(null)
    }
  }

  const what = status === 'published' ? 'Los clientes la ven.'
    : status === 'scheduled' ? `Los clientes la verán desde el ${formatBerlinDateTime(post.published_at)}.`
    : 'Los clientes no la ven.'

  return (
    <section className={styles.card} aria-labelledby="publication-heading">
      <h2 className={styles.sectionTitle} id="publication-heading">Publicación</h2>
      <p className={styles.note}>
        <span className={styles.status + ' ' + STATUS_CLASS[status]}>{NEWS_STATUS_LABEL[status]}</span>
        {post.pinned && <>{' '}<span className={styles.status}>Fijada</span></>}
        {' '}{what}
        {post.pinned && (status === 'draft' ? ' Cuando vuelva a publicarse, saldrá la primera.' : ' Sale la primera en Novedades.')}
      </p>

      {asking && asking !== 'hide' ? (
        <div className={styles.confirm}>
          {/* The title is plain text (React never reads it as HTML) */}
          <p className={styles.confirmText}>{asking.question}</p>
          <div className={styles.confirmBtns}>
            <button type="button" className={styles.primaryBtn} disabled={waiting}
              onClick={() => void confirmDelete()}>
              {busy === 'delete' ? 'Eliminando…' : 'Sí, eliminar'}
            </button>
            <button type="button" className={styles.smallBtn} ref={cancelRef} disabled={waiting}
              onClick={() => { setAsking(null); refocus.current = 'delete' }}>
              Cancelar
            </button>
          </div>
        </div>
      ) : asking ? (
        <div className={styles.confirm}>
          <p className={styles.confirmText}>
            ¿Ocultar «{post.title}»? Los clientes dejarán de verla. Podrás volver a publicarla.
          </p>
          <div className={styles.confirmBtns}>
            <button type="button" className={styles.primaryBtn} disabled={waiting}
              onClick={() => void change('hide', { published: false }, 'Oculta: los clientes ya no la ven.')}>
              {busy === 'hide' ? 'Ocultando…' : 'Sí, ocultar'}
            </button>
            <button type="button" className={styles.smallBtn} ref={cancelRef} disabled={waiting}
              onClick={() => { setAsking(null); refocus.current = 'main' }}>
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.formBtns}>
          {post.published ? (
            <button type="button" className={styles.smallBtn} ref={mainRef} disabled={waiting}
              onClick={() => { setAsking('hide'); setError(''); setNotice('') }}>
              Ocultar
            </button>
          ) : (
            <button type="button" className={styles.primaryBtn} ref={mainRef} disabled={waiting}
              onClick={() => void change('show', { published: true },
                Date.parse(post.published_at) > Date.now()
                  ? `Programada de nuevo: los clientes la verán desde el ${formatBerlinDateTime(post.published_at)}.`
                  : 'Publicada de nuevo: los clientes ya la ven.')}>
              {busy === 'show' ? 'Publicando…' : 'Volver a publicar'}
            </button>
          )}
          <button type="button" className={styles.primaryBtn + ' ' + styles.isAlerta} ref={deleteRef}
            disabled={waiting} onClick={() => void askDelete()}>
            {busy === 'count' ? 'Comprobando…' : 'Eliminar novedad'}
          </button>
          <button type="button" className={styles.smallBtn} disabled={waiting}
            onClick={() => void change('pin', { pinned: !post.pinned },
              post.pinned ? 'Quitada de fijadas: sale por su fecha.' : 'Fijada: sale la primera en Novedades.')}>
            {busy === 'pin' ? 'Guardando…' : post.pinned ? 'Quitar de fijadas' : 'Fijar'}
          </button>
        </div>
      )}
      {!post.published && (
        <p className={styles.hint}>
          «Volver a publicar» mantiene su fecha ({formatBerlinDateTime(post.published_at)}). Para cambiarla, abre
          «Texto y publicación».
        </p>
      )}

      <div className={styles.live} aria-live="assertive">
        {error && <p className={styles.error}>{error}</p>}
      </div>
      <div className={styles.live} role="status">
        {notice && <p className={styles.notice}>{notice}</p>}
      </div>
    </section>
  )
}
