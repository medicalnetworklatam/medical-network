import { useEffect, useMemo, useState, type MouseEvent, type SyntheticEvent } from 'react'
import { Link, useLocation, useNavigate, useNavigationType, useParams } from 'react-router'
import ReaderFrame from './ReaderFrame.tsx'
import NewsMeta from './NewsMeta.tsx'
import NewsComments from './NewsComments.tsx'
import { usePageTitle } from '../lib/usePageTitle.ts'
import { useAuth } from '../lib/auth.ts'
import { authorName, useProfile } from '../lib/profile.ts'
import { useReader } from '../lib/reader.ts'
import { stateFilter, visibleToClientOf } from '../lib/viewAs.ts'
import { supabase } from '../lib/supabase.ts'
import { dataErrorMessage } from '../lib/dataErrors.ts'
import { linkify } from '../lib/linkify.tsx'
import { cameFromList } from '../lib/listScroll.ts'
import {
  altText, bucketOf, downloadUrl, fileRuns, sortAttachments, videoLabel, ATTACHMENT_COLUMNS, BUCKET, LINK_SECONDS, VIDEO_BUCKET,
  type Attachment,
} from '../lib/newsFiles.ts'
import styles from './Novedades.module.css'

/** One news post as this page gets it (title and body are plain text) */
interface NewsPost {
  id: string
  title: string
  body: string
  /** Asked for so the page can check it again (visibleToClientOf) */
  published: boolean
  published_at: string
  /** The Bundesland the post is for, or null for all states */
  state: string | null
  /** Pinned to the top of the list (migration 11): "Fijada" */
  pinned: boolean
  /** Its photos, PDFs and videos (only those the reader may see: the
      database decides) */
  news_attachments: Attachment[]
}

/** Signed links (file addresses that stop working after 1 hour), by path.
    A path missing here couldn't get a link. */
type Links = Record<string, string>

/** A post id: a uuid, the 36-character id format the database uses. The
    address is checked against this before asking the database, so a bad
    address never causes a database error. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/* The answer of one request. `key` says which request it answers (post +
   state + attempt), so an old answer is never shown for a new request.
   post: null = there is no such post for this reader. */
type PostResult =
  | { key: string; ok: true; post: NewsPost | null; links: Links }
  | { key: string; ok: false; error: string }

const NOT_FOUND = 'No encontramos esta novedad.'

/** One Novedades post, whole, on its own page (/novedades/<id>), inside the
    shared column with Novedades marked (DECISIONS.md, 18 Nov 2026,
    evening): "← Novedades", then the date and tag, the title, the full text
    with its links, the photos whole, the videos and the PDFs; below the
    post, its comments (NewsComments.tsx, migration 9).

    It asks for the post with the same filters as the list (published, date
    has come, the reader's state or all states), so admins see what a client
    sees; RLS decides what a client can really read. A post that doesn't
    exist, one the reader can't see, a reader without a state and an
    address that isn't a post id all show the same message, so nothing is
    given away.

    The same page draws "Ver como cliente" (DECISIONS.md, 13 Dec 2026, late
    night) at /admin/vista/<state>/novedades/<id>, with the address's state
    (useReader) and the view mode's banner (ReaderFrame). Admins may read
    every post, so the post is checked again (visibleToClientOf): a hidden
    or scheduled post, or one for another state, shows "No encontramos esta
    novedad.", and none of its files' links or comments are asked for. */
export default function NovedadPost() {
  const { id = '' } = useParams()
  const validId = UUID.test(id)
  const postId = id.toLowerCase()
  const { session } = useAuth()
  const { profile } = useProfile()
  const reader = useReader()
  const stateId = reader.stateId
  const userId = session?.user.id ?? null
  const isAdmin = profile?.is_admin === true
  // Comments: paid members and admins. The database (RLS) decides in the
  // end; this only avoids useless requests.
  const canComment = profile?.plan === 'paid' || isAdmin
  const location = useLocation()
  const navigate = useNavigate()
  const navigationType = useNavigationType()

  /* Opened from a link (not Back or Forward): start at the top. The router
     this site uses keeps the list's scroll position otherwise. */
  useEffect(() => {
    if (navigationType !== 'POP') window.scrollTo(0, 0)
  }, [postId, navigationType])

  /* ---------- The post ---------- */
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<PostResult | null>(null)
  const askDatabase = validId && stateId !== null && supabase !== null
  const key = postId + ':' + stateId + ':' + attempt
  useEffect(() => {
    if (!askDatabase || !supabase || !stateId) return
    const client = supabase
    const requestKey = postId + ':' + stateId + ':' + attempt
    const state = stateId
    let cancelled = false
    async function load() {
      let next: PostResult
      try {
        const now = new Date()
        const { data, error } = await client
          .from('news_posts')
          .select('id, title, body, published, published_at, state, pinned, news_attachments(' + ATTACHMENT_COLUMNS + ')')
          .eq('id', postId)
          .eq('published', true)
          .lte('published_at', now.toISOString())
          .or(stateFilter(state))
          .maybeSingle<NewsPost>()
        if (error) {
          next = { key: requestKey, ok: false, error: dataErrorMessage(error) }
        } else {
          // Checked again: a post that fails is "not found", and no link
          // to its files is made (its comments are only drawn for a post)
          const post = data && visibleToClientOf(data, state, now) ? data : null
          next = { key: requestKey, ok: true, post, links: post ? await fileLinks(client, post) : {} }
        }
      } catch (err) {
        next = { key: requestKey, ok: false, error: dataErrorMessage(err) }
      }
      if (!cancelled) setResult(next)
    }
    void load()
    return () => { cancelled = true }
  }, [askDatabase, postId, stateId, attempt])

  /* null = still loading; a bad address or no state = not found at once */
  const current: PostResult | null = !askDatabase
    ? { key, ok: true, post: null, links: {} }
    : result?.key === key ? result : null
  const post = current?.ok ? current.post : null

  usePageTitle(
    reader.viewAs ? 'Vista de cliente · Administración'
      : post ? post.title + ' · Medical Network'
      : current?.ok ? 'Novedad no encontrada · Medical Network'
        : 'Novedades · Medical Network',
  )

  /* "← Novedades": like the browser's Back button when the page before
     this one, in this tab, is the list (so the list opens where the reader
     was). Opened any other way (a shared link, a new tab), it goes to
     the list (/novedades, or the view mode's). A click with Ctrl, Cmd, Shift or the middle button keeps
     the browser's own behaviour (e.g. open in a new tab). */
  const fromList = cameFromList(location.state)
  function onBack(e: MouseEvent<HTMLAnchorElement>) {
    if (!fromList || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    void navigate(-1)
  }

  return (
    <ReaderFrame current="novedades">
      <main className={styles.main}>
        <div className={styles.back}>
          <Link className={styles.backLink} to={reader.listPath} onClick={onBack}>
            <span aria-hidden="true">←{' '}</span>Novedades
          </Link>
        </div>

        {!current ? (
          <p className={styles.message} role="status">Cargando novedad…</p>
        ) : !current.ok ? (
          <div className={styles.message + ' ' + styles.isInverted} role="alert">
            <p>No se pudo cargar la novedad. {current.error}</p>
            <button type="button" className={styles.messageBtn} onClick={() => setAttempt((n) => n + 1)}>
              Reintentar
            </button>
          </div>
        ) : !current.post ? (
          <div className={styles.message + ' ' + styles.isInverted}>
            <h1 className={styles.messageLead}>{NOT_FOUND}</h1>
            <Link className={styles.messageBtn} to={reader.listPath}>Ver novedades</Link>
          </div>
        ) : (
          <div className={styles.posts}>
            <FullPost post={current.post} readerState={stateId} links={current.links} />
            {userId && profile && (
              <NewsComments
                key={current.post.id + ':' + userId}
                postId={current.post.id}
                userId={userId}
                isAdmin={isAdmin}
                canRead={canComment}
                shownName={authorName(profile.first_name ?? '', profile.last_names ?? '')}
              />
            )}
          </div>
        )}
      </main>
    </ReaderFrame>
  )
}

/** One signed link (valid 1 hour) for each of this post's files: ONE
    request for the full photos, the PDFs, the PDFs' first pages (their
    cards' pictures) and the videos' preview frames (bucket news-files,
    migration 12: the player's poster), and one for the
    videos (bucket news-videos, migration 9), sent together. The storage
    service makes a link only for a file the reader may read (migrations 5,
    9 and 12). If a request fails, the post is still shown and each of its
    files says it couldn't be loaded (a video without its poster still
    plays, a PDF without its picture shows the dark "PDF" square). */
async function fileLinks(client: NonNullable<typeof supabase>, post: NewsPost): Promise<Links> {
  const files = post.news_attachments ?? []
  const posters = files.flatMap((a) => (a.kind !== 'image' && a.thumb_path ? [a.thumb_path] : []))
  const inBucket = (bucket: string) => [
    ...files.filter((a) => bucketOf(a.kind) === bucket).map((a) => a.path),
    ...(bucket === BUCKET ? posters : []),
  ]
  const parts = await Promise.all([BUCKET, VIDEO_BUCKET].map(async (bucket): Promise<Links> => {
    const paths = inBucket(bucket)
    if (paths.length === 0) return {}
    try {
      const { data, error } = await client.storage.from(bucket).createSignedUrls(paths, LINK_SECONDS)
      if (error || !data) return {}
      const links: Links = {}
      for (const item of data) {
        if (item.path && item.signedUrl && !item.error) links[item.path] = item.signedUrl
      }
      return links
    } catch {
      return {}
    }
  }))
  return Object.assign({}, ...parts)
}

/** The whole post, in the same frame as the list: the date and the tag in
    one cell, the title (the page's heading), the full text and the files in
    the other. Title and body are plain text only (never HTML); web
    addresses in the body become links (linkify, built as React elements).
    The files come after the text, in the admin's order; PDFs next to each
    other in that order share one wrapping row of small cards (fileRuns). */
function FullPost({ post, readerState, links }: {
  post: NewsPost
  /** The reader's own Bundesland, for the colour of the date cell */
  readerState: string | null
  links: Links
}) {
  const text = useMemo(() => linkify(post.body), [post.body])
  const runs = useMemo(() => fileRuns(sortAttachments(post.news_attachments ?? [])), [post.news_attachments])
  return (
    <article className={styles.post}>
      <NewsMeta publishedAt={post.published_at} state={post.state} readerState={readerState} pinned={post.pinned === true} />
      <div className={styles.postBody}>
        {/* Line breaks kept by CSS */}
        <h1 className={styles.postTitle}>{post.title}</h1>
        {post.body && <p className={styles.postText}>{text}</p>}
        {runs.length > 0 && (
          <div className={styles.postFiles}>
            {runs.map((run) => run.kind === 'one' ? (
              <PostFile
                key={run.file.id} file={run.file} url={links[run.file.path]} title={post.title}
                poster={run.file.kind === 'video' && run.file.thumb_path ? links[run.file.thumb_path] : undefined}
              />
            ) : (
              <div key={run.files[0].id} className={styles.pdfRow}>
                {run.files.map((file) => (
                  <PostFile
                    key={file.id} file={file} url={links[file.path]} title={post.title}
                    poster={file.thumb_path ? links[file.thumb_path] : undefined}
                  />
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </article>
  )
}

/** One file of a post. Photos and PDFs open in a new tab, from the storage
    service's own address (never inside this site, never as HTML).
    - a photo: shown whole, never taller than the screen and never cropped
      (design-hero/DESIGN-RULES.md); tapping it opens it full size
    - a video: the browser's own player (VideoFile), with its preview frame
      as the poster when it has one
    - a PDF: a small card (PdfCard) */
function PostFile({ file, url, title, poster }: {
  file: Attachment
  url: string | undefined
  title: string
  /** A video's preview frame, or a PDF's first page (signed link) */
  poster?: string
}) {
  if (!url) {
    return (
      <p className={styles.fileMissing}>
        {file.kind === 'pdf'
          ? <>No se pudo cargar el PDF «{file.file_name}».</>
          : file.kind === 'video' ? 'No se pudo cargar este vídeo.' : 'No se pudo cargar esta foto.'}{' '}
        Vuelve a cargar la página para intentarlo de nuevo.
      </p>
    )
  }
  if (file.kind === 'image') {
    return (
      <a className={styles.photo} href={url} target="_blank" rel="noopener noreferrer">
        <img className={styles.photoImg} src={url} alt={altText(file.description, title)} loading="lazy" decoding="async" />
        <span className="sr-only"> (se abre en tamaño completo en una pestaña nueva)</span>
      </a>
    )
  }
  if (file.kind === 'video') return <VideoFile url={url} title={title} poster={poster} />
  return <PdfCard name={file.file_name} url={url} picture={poster} />
}

/** A PDF as a small card (DECISIONS.md, 15 Dec 2026, late night): on top a
    square picture of the top of its first page with the "PDF" chip (or,
    without a preview or when the picture doesn't load, the dark "PDF"
    square), then its name (plain text, at most 2 lines on screen). The
    picture and the name are one link that opens the PDF in a new tab;
    "Descargar", a second link next to it (never inside it), saves the file
    under its real name, from the same signed link (downloadUrl). */
function PdfCard({ name, url, picture }: { name: string; url: string; picture?: string }) {
  const [broken, setBroken] = useState(false)
  const showPicture = picture !== undefined && !broken
  return (
    <div className={styles.pdfCard}>
      <a className={styles.pdfCardOpen} href={url} target="_blank" rel="noopener noreferrer">
        <span className={styles.pdfCardPicture + (showPicture ? '' : ' ' + styles.isEmpty)}>
          {showPicture ? (
            <>
              <img
                className={styles.pdfCardImg} src={picture} alt="" loading="lazy" decoding="async"
                onError={() => setBroken(true)}
              />
              <span className={styles.tileMark} aria-hidden="true">PDF</span>
            </>
          ) : (
            <span aria-hidden="true">PDF</span>
          )}
        </span>
        <span className={styles.pdfCardName}>{name}</span>
        <span className="sr-only"> (se abre en una pestaña nueva)</span>
      </a>
      <a className={styles.pdfCardDownload} href={downloadUrl(url, name)}>
        Descargar<span className="sr-only"> {name}</span>
      </a>
    </div>
  )
}

/** A video, in the browser's own player: controls, never autoplay, only
    its first details loaded until the reader presses play (preload
    "metadata"), and on iPhone played inside the page (playsinline), never
    full screen by itself. Shown whole, like a photo: never wider than the
    cell, never taller than the screen.

    With a preview frame (migration 12), the player shows it as its
    "poster" until the reader presses play; without one, the browser shows
    the video's first frame or a dark box, as before.

    Some browsers can't play every video: an iPhone's "Alta eficiencia"
    (HEVC) .mov plays on Apple devices but often not on Windows or Android.
    The browser then either reports an error or finds no picture in it
    (width 0, sound only). Either way, the player is replaced by a short
    message with "Abrir vídeo", which opens it in a new tab (the device may
    play or download it there). */
function VideoFile({ url, title, poster }: { url: string; title: string; poster?: string }) {
  const [unplayable, setUnplayable] = useState(false)
  function onMetadata(e: SyntheticEvent<HTMLVideoElement>) {
    if (e.currentTarget.videoWidth === 0) setUnplayable(true)
  }
  if (unplayable) {
    return (
      <div className={styles.videoFallback}>
        <p className={styles.videoFallbackText}>Este vídeo no se puede reproducir en este navegador.</p>
        <a className={styles.videoOpen} href={url} target="_blank" rel="noopener noreferrer">
          Abrir vídeo<span className="sr-only"> (se abre en una pestaña nueva)</span>
        </a>
      </div>
    )
  }
  return (
    <video
      className={styles.video} src={url} poster={poster} controls preload="metadata" playsInline
      aria-label={videoLabel(title)}
      onError={() => setUnplayable(true)} onLoadedMetadata={onMetadata}
    >
      {/* Only browsers without any video player show this */}
      <a href={url} target="_blank" rel="noopener noreferrer">Abrir vídeo</a>
    </video>
  )
}
