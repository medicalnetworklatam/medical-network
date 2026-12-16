import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import SessionButton from './SessionButton.tsx'
import CalendarPreview from './CalendarPreview.tsx'
import { useProfile } from '../lib/profile.ts'
import { useAuth } from '../lib/auth.ts'
import { supabase } from '../lib/supabase.ts'
import { newsPath, type ExpedienteNews } from '../lib/expediente.ts'
import { loadNews, NewsContext, saveSeen } from '../lib/expedienteNews.ts'
import { MAP_SHAPES } from '../estados/mapShapes.ts'
import styles from './AreaLayout.module.css'
import ImpressumLink from './ImpressumLink.tsx'

/** Which page is open, so the column can mark it */
export type AreaPage = 'novedades' | 'expediente' | 'documentos' | 'curriculum' | 'chat' | 'calendario' | 'contacto'
  /* hidden for now (30 Nov 2026): no row, and /comunidad goes to /novedades */
  | 'comunidad'

/** The client area's frame, shared by Novedades, Mi expediente, Mis
    documentos, Mi currículum, Chat, Calendario and Contacto: the dark column on the left
    (on a phone, a bar with "Menú"),
    the page's own content on the right, and on a phone a floating link to
    the chat.

    Column order (DECISIONS.md, 18 Nov 2026, afternoon; Contacto added by
    Ivan on 20 Nov 2026, Mi expediente on 21 Nov 2026, Mis documentos on
    21 Nov 2026, night; Mi currículum added and Comunidad MNL hidden on
    30 Nov 2026): Mi perfil, Novedades, Mi expediente, Mis documentos, Mi
    currículum, Chat de <Bundesland>, Calendario, Contacto, Cerrar sesión.
    The current page is marked.

    Clients only: admins never see this column (DECISIONS.md, 13 Dec 2026,
    late night). Every page drawn inside it sends an admin to /admin
    (landing.ts, RequireLogin), and "Ver como cliente" draws Novedades and
    the chat in its own frame (ViewAsLayout.tsx). */
export default function AreaLayout({ current, children }: { current: AreaPage; children: ReactNode }) {
  const { profile } = useProfile()
  const firstName = profile?.first_name?.trim().split(/\s+/)[0] ?? ''
  /* German name of the user's own state, '' when none is chosen yet */
  const name = MAP_SHAPES.find((s) => s.id === profile?.main_state)?.name ?? ''

  /* The menu: open or closed on a phone (it starts closed). On larger
     screens the column is always open and the button is hidden. Each page
     has its own copy of this frame, so the menu is closed again after
     moving to another page. */
  const [menuOpen, setMenuOpen] = useState(false)

  /* The new-note dot (DECISIONS.md, 30 Nov 2026): one small question to
     the database per page, only for paid clients with a state (the
     database also checks the route and decides what is new). A failed
     question just shows no dot. */
  const { session } = useAuth()
  const userId = session?.user.id ?? null
  const askNews = !!supabase && !!userId && profile?.plan === 'paid' && !!profile.main_state
  const [news, setNews] = useState<ExpedienteNews | null>(null)
  /* Mi expediente marked it seen: no dot, and an answer arriving later is
     ignored (its effect is cleaned up) */
  const [seenNow, setSeenNow] = useState(false)
  useEffect(() => {
    if (!askNews || seenNow || !supabase) return
    let cancelled = false
    loadNews(supabase).then(
      (found) => { if (!cancelled) setNews(found) },
      () => { /* no dot */ },
    )
    return () => { cancelled = true }
  }, [askNews, userId, seenNow])
  const markSeen = useCallback(() => {
    if (seenNow || !supabase || !userId) return
    setSeenNow(true)
    // If saving fails, the dot simply comes back on the next page
    saveSeen(supabase, userId).catch(() => {})
  }, [seenNow, userId])
  const newsState = useMemo(
    () => ({ news: askNews && !seenNow ? news : null, markSeen }),
    [askNews, seenNow, news, markSeen],
  )
  const hasNews = newsState.news !== null

  /* The link to the state's chat: "Chat de Bayern", or just "Chat" */
  const chatLabel = name ? <>Chat de <span lang="de">{name}</span></> : 'Chat'
  /* The floating chat link: not on the chat itself */
  const showFab = current !== 'chat'

  /* A row of the column; the current page's row is marked */
  function row(page: AreaPage, to: string, label: ReactNode, dot = false) {
    const isCurrent = page === current
    return (
      <Link
        className={styles.row + (isCurrent ? ' ' + styles.isCurrent : '')}
        to={to} aria-current={isCurrent ? 'page' : undefined}
      >
        <span>{label}</span>
        {dot && <NewsDot />}
      </Link>
    )
  }

  return (
    <div className={styles.layout}>

      {/* Left: the column (on a phone, a bar with the menu below it) */}
      <nav className={styles.column + (menuOpen ? ' ' + styles.isOpen : '')} aria-label="Menú">
        <div className={styles.bar}>
          <Link className={styles.profile} to="/perfil">
            <span className={styles.label}>Mi perfil</span>
            <span className={styles.profileName}>{firstName}</span>
          </Link>
          <button
            type="button" className={styles.menuBtn}
            aria-expanded={menuOpen} aria-controls="area-menu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span>Menú</span>
            {hasNews && <NewsDot />}
            <span className={styles.menuBtnIcon} aria-hidden="true"></span>
          </button>
        </div>

        <div className={styles.menuBody} id="area-menu">
          {row('novedades', '/novedades', 'Novedades')}
          {/* With something new: straight to the newest changed step */}
          {row('expediente', newsState.news ? newsPath(newsState.news) : '/expediente', 'Mi expediente', hasNews)}
          {row('documentos', '/documentos', 'Mis documentos')}
          {/* Shown to the same people as Mis documentos: everyone; free
              accounts get the page's own message */}
          {row('curriculum', '/curriculum', 'Mi currículum')}
          {row('chat', '/chat', chatLabel)}

          {/* Calendar: it doesn't work yet; the whole box links to /calendario */}
          <CalendarPreview current={current === 'calendario'} />

          {row('contacto', '/contacto', 'Contacto')}

          <div className={styles.session}>
            <SessionButton />
          </div>

          {/* Last and small: the Impressum (16 Dec 2026). Phones only, inside
              the opened "Menú"; on larger screens clients find it in
              Contacto (DECISIONS.md, 16 Dec 2026, later) */}
          <ImpressumLink className={styles.legal} />
        </div>
      </nav>

      {/* Right: the page itself (its own <main>) */}
      <div className={styles.content + (showFab ? ' ' + styles.hasFab : '')}>
        <NewsContext.Provider value={newsState}>
          {children}
        </NewsContext.Provider>
      </div>

      {/* Phone only: floating link to the state's chat */}
      {showFab && (
        <Link className={styles.chatFab} to="/chat">
          <span className={styles.chatFabLabel}>{chatLabel}</span>
        </Link>
      )}
    </div>
  )
}

/** The new-note dot, in Para ti, with its words for screen readers (the dot
    is never the only signal) */
function NewsDot() {
  return (
    <>
      <span className={styles.newsDot} aria-hidden="true" />
      <span className="sr-only"> · Nueva nota del equipo</span>
    </>
  )
}
