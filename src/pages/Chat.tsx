import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import PostBoard from './PostBoard.tsx'
import ReaderFrame from './ReaderFrame.tsx'
import { usePageTitle } from '../lib/usePageTitle.ts'
import { useAuth } from '../lib/auth.ts'
import { authorName, useProfile } from '../lib/profile.ts'
import { useReader } from '../lib/reader.ts'
import { stateName } from '../lib/viewAs.ts'
import board from './Comunidad.module.css'
import styles from './Chat.module.css'

/** The chat of one Bundesland. It is the community board's list and form
    (PostBoard.tsx) asking for one state's messages, and it looks for new
    ones by itself every 20 seconds.
    - Paid member with a state: their state's chat.
    - Paid member without a state: "Elige tu estado".
    - Free member: the same message as on the board, and no request.
    - Admin: only in "Ver como cliente" (DECISIONS.md, 13 Dec 2026, late
      night), at /admin/vista/<state>/chat: the address's state, in the
      view mode's banner (ReaderFrame). They read and write there as
      "Equipo MNL" (the database sets that) and keep their "Eliminar" on
      every message. Admins are sent away from /chat itself (landing.ts).
    The database (RLS) decides in the end what each person reads and posts. */
export default function Chat() {
  const { session } = useAuth()
  const { profile } = useProfile()
  const userId = session?.user.id ?? null
  const isAdmin = profile?.is_admin === true
  const canRead = profile?.plan === 'paid' || isAdmin
  const reader = useReader()
  const stateId = reader.stateId
  /* German name of the state, '' when there is none */
  const name = stateName(stateId)
  usePageTitle(reader.viewAs ? 'Vista de cliente · Administración' : (name ? 'Chat de ' + name : 'Chat') + ' · Medical Network')


  /* The title's size comes from its longest word ("Mecklenburg-" counts
     12, "Niedersachsen." 14), as on Novedades. Set from code (React's style
     prop), never as a style="..." attribute: the site's CSP blocks those. */
  const titleWord = name ? name + '.' : 'chat.'
  const titleParts = titleWord.split('-')
  const titleChars = Math.max(...titleParts.map((w, i) => w.length + (i < titleParts.length - 1 ? 1 : 0)))
  const titleStyle = { '--title-chars': titleChars } as CSSProperties

  return (
    <ReaderFrame current="chat">
      <main className={board.main}>
        <div className={board.head}>
          {/* Read as one heading: "Chat de Bayern" / "Chat" */}
          {name ? (
            <h1 className={board.pageTitle + ' ' + styles.title} style={titleStyle}>
              <span className={board.label}>Chat de</span>{' '}
              <span className={styles.titleName} lang="de">{name}<span aria-hidden="true">.</span></span>
            </h1>
          ) : (
            <>
              <p className={board.label}>tu</p>
              <h1 className={board.pageTitle} style={titleStyle}>
                Chat<span aria-hidden="true">.</span>
              </h1>
            </>
          )}
        </div>

        {!canRead || !userId || !profile ? (
          <p className={board.message}>La comunidad es para miembros con el paquete completo.</p>
        ) : (
          <div className={board.board}>
            {stateId ? (
              <PostBoard
                key={userId + ':' + stateId}
                userId={userId}
                isAdmin={isAdmin}
                shownName={authorName(profile.first_name ?? '', profile.last_names ?? '')}
                state={stateId}
              />
            ) : (
              <div className={board.message + ' ' + board.isInverted + ' ' + styles.choose}>
                <p>Elige tu estado para entrar en su chat.</p>
                <Link className={styles.chooseLink} to="/estados">Elegir mi estado</Link>
              </div>
            )}
          </div>
        )}
      </main>
    </ReaderFrame>
  )
}
