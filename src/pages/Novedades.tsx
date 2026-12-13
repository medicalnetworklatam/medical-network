import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link, useLocation, useNavigationType } from 'react-router'
import ReaderFrame from './ReaderFrame.tsx'
import NewsMeta from './NewsMeta.tsx'
import { usePageTitle } from '../lib/usePageTitle.ts'
import { useReader } from '../lib/reader.ts'
import { stateFilter, stateName, visibleToClientOf } from '../lib/viewAs.ts'
import { supabase } from '../lib/supabase.ts'
import { dataErrorMessage } from '../lib/dataErrors.ts'
import {
  filesSummary, previewTiles, sortAttachments, tilePictures, BUCKET, LINK_SECONDS, type Attachment, type Tile,
} from '../lib/newsFiles.ts'
import { readListScroll, saveListScroll, type FromList } from '../lib/listScroll.ts'
import { commentsCount } from '../lib/postText.ts'
import { readerOrder } from '../lib/newsOrder.ts'
import styles from './Novedades.module.css'

/** What the list needs of a post's file: its kind, its path, its preview
    (thumb_path) and its place. The path is only used for photos: the
    mosaic shows a photo itself where its small copy would look blurry
    (newsFiles.ts, previewTiles). The list never loads a PDF or a video. */
type PreviewFile = Pick<Attachment, 'id' | 'kind' | 'path' | 'thumb_path' | 'sort_order' | 'created_at'>
const PREVIEW_FILE_COLUMNS = 'id, kind, path, thumb_path, sort_order, created_at'

/** One news post as the list gets it (title and body are plain text) */
interface NewsPost {
  id: string
  title: string
  body: string
  /** Asked for so the page can check it again (visibleToClientOf) */
  published: boolean
  published_at: string
  /** The Bundesland the post is for, or null for all states */
  state: string | null
  /** Pinned to the top (migration 11): only changes the order */
  pinned: boolean
  /** Its photos, PDFs and videos (only those the reader may see: the
      database decides) */
  news_attachments: PreviewFile[]
  /** How many comments the reader may see (migration 9), counted by the
      database in the same request: [{ count: 3 }]. Free members can't
      read comments, so for them it is always 0. */
  news_comments: { count: number }[]
}

/** Signed links (file addresses that stop working after 1 hour) of the
    mosaics' pictures, by path. A path missing here couldn't get a link. */
type Links = Record<string, string>

/* The answer of one news request. `key` says which request it answers
   (state + attempt), so an old answer is never shown for a new request. */
type NewsResult =
  | { key: string; ok: true; posts: NewsPost[]; links: Links }
  | { key: string; ok: false; error: string }

/** The user's state page: the news for their one Bundesland. In the new
    look (src/styles/redesign.css): the shared dark column on the left
    (AreaLayout.tsx: links, calendar preview, "Cerrar sesión") and the news
    on the light side, each post in its own ruled frame.

    Pinned posts come first, the newest pinned on top, with a "Fijada"
    chip (DECISIONS.md, 13 Dec 2026, late night; src/lib/newsOrder.ts).
    Each post is a preview (DECISIONS.md, 18 Nov 2026, evening): date, tag,
    title, the start of the text, and its files as a mosaic (DECISIONS.md,
    13 Dec 2026: "How Novedades shows a post's files: a mosaic"). The whole
    preview opens the full post, /novedades/<id> (NovedadPost.tsx). Going
    back returns the reader to where they were in the list.

    The same page draws "Ver como cliente" (DECISIONS.md, 13 Dec 2026, late
    night) at /admin/vista/<state>/novedades: the state comes from the
    address instead of the profile (useReader), and the frame is the view
    mode's banner instead of the dark column (ReaderFrame). */
export default function Novedades() {
  const reader = useReader()
  const stateId = reader.stateId
  /* German name of the state, '' when none is chosen yet */
  const name = stateName(stateId)
  usePageTitle(reader.viewAs ? 'Vista de cliente · Administración' : (name || 'Novedades') + ' · Medical Network')


  /* ---------- News ---------- */
  const [attempt, setAttempt] = useState(0)
  const [news, setNews] = useState<NewsResult | null>(null)
  const newsKey = stateId + ':' + attempt
  useEffect(() => {
    // No state chosen: no request at all
    if (!stateId || !supabase) return
    const client = supabase
    const state = stateId
    const key = stateId + ':' + attempt
    let cancelled = false
    async function load() {
      let result: NewsResult
      try {
        // RLS already limits clients to their state (and paid_only). Asking
        // for the same here gives admins (who may read every post) the
        // same view as a client of this state: published, date has come,
        // this state or all states. Each post is then checked again
        // (visibleToClientOf), so a hidden or scheduled post is never shown,
        // and no picture is asked for one that was dropped.
        // Each post comes with its files' rows and the number of its
        // comments in the same request. The count is made under RLS
        // (migration 9): only comments this reader may read are counted.
        const now = new Date()
        const { data, error } = await client
          .from('news_posts')
          .select('id, title, body, published, published_at, state, pinned, news_attachments(' + PREVIEW_FILE_COLUMNS + '), news_comments(count)')
          .eq('published', true)
          .lte('published_at', now.toISOString())
          .or(stateFilter(state))
          .order('pinned', { ascending: false })
          .order('published_at', { ascending: false })
          .returns<NewsPost[]>()
        if (error) {
          result = { key, ok: false, error: dataErrorMessage(error) }
        } else {
          // Pinned first (newest pinned on top), then the rest, newest first
          const posts = readerOrder((data ?? []).filter((post) => visibleToClientOf(post, state, now)))
          result = { key, ok: true, posts, links: await thumbLinks(client, posts) }
        }
      } catch (err) {
        result = { key, ok: false, error: dataErrorMessage(err) }
      }
      if (!cancelled) setNews(result)
    }
    void load()
    return () => { cancelled = true }
  }, [stateId, attempt])
  const current = news?.key === newsKey ? news : null  // null = still loading

  /* ---------- Back from a post: return to the same place ---------- */
  /* (The router this site uses doesn't do it by itself.) On Back ("POP"),
     scroll to where the list was when the post was opened, once the posts
     are on screen. Only once per visit; anything else opens at the top. */
  const location = useLocation()
  const navigationType = useNavigationType()
  const restored = useRef(false)
  const postsShown = current?.ok === true && current.posts.length > 0
  useLayoutEffect(() => {
    if (restored.current || !postsShown) return
    restored.current = true
    if (navigationType !== 'POP') return
    const y = readListScroll(location.key)
    if (y !== null) window.scrollTo(0, y)
  }, [postsShown, navigationType, location.key])
  const listKey = location.key
  const rememberPlace = () => saveListScroll(listKey, window.scrollY)

  /* The title's size comes from its longest word ("Mecklenburg-" counts
     12, "Niedersachsen." 14), so it always fits its column; the CSS
     turns this number into a size. Set from code (React's style prop),
     never as a style="..." attribute: the site's CSP blocks those. */
  const titleWord = name ? name + '.' : 'novedades.'
  const titleParts = titleWord.split('-')
  const titleChars = Math.max(...titleParts.map((w, i) => w.length + (i < titleParts.length - 1 ? 1 : 0)))
  const titleStyle = { '--title-chars': titleChars } as CSSProperties

  return (
    <ReaderFrame current="novedades">
      {/* The news */}
      <main className={styles.main}>
        <header className={styles.head}>
          {/* Read as one heading: "Novedades de Bayern" / "Mis novedades" */}
          <h1 className={styles.title} style={titleStyle}>
            {name ? (
              <>
                <span className={styles.label}>Novedades de</span>{' '}
                <span className={styles.titleName} lang="de">{name}<span aria-hidden="true">.</span></span>
              </>
            ) : (
              <>
                <span className={styles.label}>Mis</span>{' '}
                <span className={styles.titleName}>novedades<span aria-hidden="true">.</span></span>
              </>
            )}
          </h1>
        </header>

        {!stateId ? (
          <div className={styles.message + ' ' + styles.isInverted}>
            <p className={styles.messageLead}>Elige tu estado para ver sus novedades.</p>
            <Link className={styles.messageBtn} to="/estados">Elegir mi estado</Link>
          </div>
        ) : !current ? (
          <p className={styles.message} role="status">Cargando novedades…</p>
        ) : !current.ok ? (
          <div className={styles.message + ' ' + styles.isInverted} role="alert">
            <p>No se pudieron cargar las novedades. {current.error}</p>
            <button type="button" className={styles.messageBtn} onClick={() => setAttempt((n) => n + 1)}>
              Reintentar
            </button>
          </div>
        ) : current.posts.length === 0 ? (
          <p className={styles.message}>
            Todavía no hay novedades para <span lang="de">{name}</span>.
          </p>
        ) : (
          <div className={styles.posts}>
            {current.posts.map((post) => (
              <Post
                key={post.id} post={post} to={reader.postPath(post.id)} readerState={stateId}
                links={current.links} onOpen={rememberPlace}
              />
            ))}
          </div>
        )}
      </main>
    </ReaderFrame>
  )
}

/** One signed link for every picture the mosaics may show (photos and
    their small copies, PDFs' first pages and videos' frames, all in
    news-files; at most 4 tiles per post), all made in ONE request. A link
    costs nothing until its picture is loaded, and the browser loads only
    the one each tile shows. The storage service makes a link only for a
    file the reader may read (migrations 5, 6 and 12). If the request
    fails, the posts are still shown and their tiles show "Foto", "PDF" or
    "Vídeo". */
async function thumbLinks(client: NonNullable<typeof supabase>, posts: NewsPost[]): Promise<Links> {
  const paths = posts.flatMap((p) =>
    previewTiles(sortAttachments(p.news_attachments ?? [])).tiles.flatMap(tilePictures))
  if (paths.length === 0) return {}
  try {
    const { data, error } = await client.storage.from(BUCKET).createSignedUrls(paths, LINK_SECONDS)
    if (error || !data) return {}
    const links: Links = {}
    for (const item of data) {
      if (item.path && item.signedUrl && !item.error) links[item.path] = item.signedUrl
    }
    return links
  } catch {
    return {}
  }
}

/** One news post as a preview, in its own frame: the date and the tag in
    one cell; in the other, the title, the start of the text (plain text,
    no links: the whole preview is one link already), when the post has
    files, one wide block with all of them (the mosaic, on every screen
    size; see previewTiles in newsFiles.ts), and the number of comments
    when there are any.

    The title is the only link (its accessible name is the title); CSS
    stretches its ::after layer over the whole frame, above every other part
    of the card, so clicking or tapping anywhere opens the post. */
function Post({ post, to, readerState, links, onOpen }: {
  post: NewsPost
  /** The full post's address (/novedades/<id>, or the view mode's) */
  to: string
  /** The reader's own Bundesland, for the colour of the date cell */
  readerState: string | null
  links: Links
  onOpen: () => void
}) {
  const files = useMemo(() => sortAttachments(post.news_attachments ?? []), [post.news_attachments])
  const mosaic = useMemo(() => previewTiles(files), [files])
  const tiles = mosaic.tiles
  const comments = commentsCount(post.news_comments?.[0]?.count ?? 0)
  const state: FromList = { fromList: true }
  return (
    <article className={styles.post + ' ' + styles.isPreview}>
      <NewsMeta
        publishedAt={post.published_at} state={post.state} readerState={readerState} pinned={post.pinned === true}
      />
      <div className={styles.preview}>
        <h2 className={styles.postTitle}>
          <Link className={styles.postLink} to={to} state={state} onClick={onOpen}>
            {post.title}
          </Link>
        </h2>
        {post.body && <PreviewText text={post.body} />}
        {tiles.length > 0 && (
          <>
            {/* Screen readers hear "Archivos: 3 fotos y 1 PDF" instead */}
            <div className={styles.mosaic + ' ' + MOSAIC_LAYOUT[tiles.length]} aria-hidden="true">
              {tiles.map((tile, i) => (
                <TileCell key={i} tile={tile} links={links} more={i === tiles.length - 1 ? mosaic.more : 0} />
              ))}
            </div>
            <p className="sr-only">{filesSummary(files)}</p>
          </>
        )}
        {comments && <p className={styles.previewComments}>{comments}</p>}
      </div>
    </article>
  )
}

/** The start of a post's text: about 4 lines (5 on a phone), set by CSS.
    When the text is longer than that, it fades out at the bottom: this
    measures whether the text is cut (a ResizeObserver tells when the box
    changes size, e.g. on turning the iPad) and adds the class that fades
    it. Short texts show whole, with no fade. */
function PreviewText({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  const [long, setLong] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setLong(el.scrollHeight > el.clientHeight + 1)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [text])
  return (
    <p ref={ref} className={styles.previewText + (long ? ' ' + styles.isLong : '')}>{text}</p>
  )
}

/** The mosaic's layout by the number of tiles (previewTiles gives 1 to 4):
    one tile filling the block, two side by side, one large and two small,
    or the 2×2 grid */
const MOSAIC_LAYOUT: Record<number, string> = {
  1: styles.mosaicOne,
  2: styles.mosaicTwo,
  3: styles.mosaicThree,
  4: styles.mosaicFour,
}

/** Phones: the small tiles there are small enough for a photo's 480 px
    small copy (the same width as the phone layout in Novedades.module.css) */
const PHONE = '(max-width: 700px)'

/** One tile of the mosaic: a picture cropped to fill its tile, with a small
    "PDF" mark on a PDF's first page and a play mark on a video's frame
    (migration 12); "FOTO", "PDF" or "VÍDEO" for a file without a preview
    (or whose link failed). The last tile of a post with more than 4 files
    gets a dark "+N" on top. Decoration only: the summary is read instead.

    Which picture of a photo (so no tile looks blurry on a sharp screen):
    a large tile always shows the photo itself (at most 2000 px); a small
    tile shows the photo itself too, except on phones, where it is small
    enough for the 480 px small copy (a <picture> lets the browser pick). */
function TileCell({ tile, links, more }: { tile: Tile; links: Links; more: number }) {
  const extra = more > 0 ? <span className={styles.tileMore}>+{more}</span> : null
  if (tile.kind === 'photo' && tile.thumb && (links[tile.thumb] || links[tile.full])) {
    const full = links[tile.full]
    const thumb = links[tile.thumb]
    const img = (src: string) => <img className={styles.tileImg} src={src} alt="" loading="lazy" decoding="async" />
    return (
      <span className={styles.tile}>
        {!full ? img(thumb) : tile.large || !thumb ? img(full) : (
          <picture className={styles.tilePicture}>
            <source media={PHONE} srcSet={thumb} />
            {img(full)}
          </picture>
        )}
        {extra}
      </span>
    )
  }
  if ((tile.kind === 'pdf' || tile.kind === 'video') && tile.path && links[tile.path]) {
    return (
      <span className={styles.tile}>
        <img
          className={styles.tileImg + (tile.kind === 'pdf' ? ' ' + styles.isPage : '')}
          src={links[tile.path]} alt="" loading="lazy" decoding="async"
        />
        {tile.kind === 'pdf'
          ? <span className={styles.tileMark}>PDF</span>
          : <span className={styles.tileMark + ' ' + styles.isPlay} />}
        {extra}
      </span>
    )
  }
  const word = tile.kind === 'photo' ? ['Foto', styles.tileWord]
    : tile.kind === 'pdf' ? ['PDF', styles.tilePdf]
      : ['Vídeo', styles.tileVideo]
  return <span className={styles.tile + ' ' + word[1]}>{word[0]}{extra}</span>
}
