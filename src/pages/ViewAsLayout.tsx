import type { ReactNode } from 'react'
import { Link } from 'react-router'
import SessionButton from './SessionButton.tsx'
import { stateName } from '../lib/viewAs.ts'
import type { Reader } from '../lib/reader.ts'
import styles from './ViewAs.module.css'

/** The frame of "Ver como cliente" (DECISIONS.md, 13 Dec 2026, late
    night), instead of the dark column: no personal pages, so no column.
    - A dark banner: "Estás viendo la plataforma como un cliente de
      <Bundesland>", "Salir" (back to /admin) and "Cerrar sesión".
    - Under it, two tabs: "Novedades" and "Chat de <Bundesland>", the
      open one marked.
    - Then the page itself (its own <main>).
    The banner uses the admin top bar's dark colours, none of the five
    colours with a meaning. */
export default function ViewAsLayout({ current, reader, children }: {
  current: 'novedades' | 'chat'
  reader: Reader
  children: ReactNode
}) {
  const name = stateName(reader.stateId)

  function tab(page: 'novedades' | 'chat', to: string, label: ReactNode) {
    const isCurrent = page === current
    return (
      <Link
        className={styles.tab + (isCurrent ? ' ' + styles.isCurrent : '')}
        to={to} aria-current={isCurrent ? 'page' : undefined}
      >
        {/* one box, so the space in "Chat de <Bundesland>" stays */}
        <span>{label}</span>
      </Link>
    )
  }

  return (
    <div className={styles.page}>
      <header className={styles.banner}>
        <p className={styles.bannerText}>
          Estás viendo la plataforma como un cliente de <span lang="de">{name}</span>
        </p>
        <div className={styles.bannerBtns}>
          <Link className={styles.chip} to="/admin">Salir</Link>
          {/* always the full words: "Salir" here means leaving this view */}
          <SessionButton className={styles.chip} />
        </div>
      </header>

      <nav className={styles.tabs} aria-label="Vista de cliente">
        {tab('novedades', reader.listPath, 'Novedades')}
        {tab('chat', reader.chatPath, <>Chat de <span lang="de">{name}</span></>)}
      </nav>

      <div className={styles.content}>
        {children}
      </div>
    </div>
  )
}
