import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import AreaLayout from './AreaLayout.tsx'
import { usePageTitle } from '../lib/usePageTitle.ts'
import board from './Comunidad.module.css'
import contacto from './Contacto.module.css'

/** The calendar's page (/calendario, DECISIONS.md, 12 Dec 2026): the whole
    calendar box in the column links here. Open to every logged-in user,
    like Contacto, in Contacto's layout. The calendar doesn't work yet, so
    this page only says so and points to Contacto. It loads and stores
    nothing. */
export default function Calendario() {
  usePageTitle('Calendario · Medical Network')

  /* The title's size comes from its length ("calendario." = 11), set from
     code (React's style prop): the site's CSP blocks style="..." attributes */
  const titleStyle = { '--title-chars': 11 } as CSSProperties

  return (
    <AreaLayout current="calendario">
      <main className={board.main}>
        <div className={board.head}>
          <p className={board.label}>tu</p>
          <h1 className={board.pageTitle} style={titleStyle}>
            Calendario<span aria-hidden="true">.</span>
          </h1>
        </div>

        <p className={contacto.intro}>
          En el futuro, aquí podrás agendar tus citas y ver tus reuniones y webinars.
        </p>
        <p className={contacto.web}>
          Mientras tanto, para coordinar una cita, escríbenos desde{' '}
          <Link className={contacto.webLink} to="/contacto">Contacto</Link>.
        </p>
      </main>
    </AreaLayout>
  )
}
