import { useLayoutEffect, useRef } from 'react'
import { Link, useNavigationType } from 'react-router'
import { usePageChrome } from './home/callBar.ts'
import { usePageTitle } from '../lib/usePageTitle.ts'
import home from './Home.module.css'
import styles from './Impressum.module.css'

/** The Impressum (/impressum, DECISIONS.md, 16 Dec 2026): public, no login,
    in the home page's look. The text is the owner's, word for word from the
    old website: German, with one Spanish sentence. Don't change a word
    without Ivan. */
export default function Impressum() {
  usePageTitle('Impressum · Medical Network LATAM')
  const headerRef = useRef<HTMLElement>(null)
  usePageChrome(headerRef)

  /* Reached by a link: open at the top, instantly (the home page sets
     smooth scrolling). Back and Forward ('POP') keep the browser's place. */
  const navigationType = useNavigationType()
  useLayoutEffect(() => {
    if (navigationType !== 'POP') window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [navigationType])

  return (
    <div className={home.page}>
      <header className={styles.header} ref={headerRef}>
        <div className={`${home.container} ${styles.headerInner}`}>
          <Link className={styles.back} to="/">
            <span aria-hidden="true">←</span> Volver a la página principal
          </Link>
        </div>
      </header>

      <main className={`${home.container} ${styles.main}`} lang="de">
        <h1 className={styles.title}>Impressum</h1>
        <p className={styles.block}>
          Ivan Bruckner Calahorrano<br />
          Medical Network LATAM<br />
          c/o Postflex PFX-069-107<br />
          Emsdettener Straße 10<br />
          48268 Greven<br />
          Deutschland
        </p>
        <p className={styles.block}>
          Tel.: <a href="tel:+491779030265">+491779030265</a><br />
          E-Mail: <a href="mailto:ivan.b@medicalnetworklatam.com">ivan.b@medicalnetworklatam.com</a>
        </p>
        <p className={styles.block}>Umsatzsteuerbefreit (Kleinunternehmerregelung)</p>
        <p className={styles.block}>
          Wir sind zur Teilnahme an einem Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle weder verpflichtet noch bereit.
        </p>
        <p className={styles.block}>
          An die im Impressum genannte Anschrift können keine Pakete oder Päckchen zugestellt werden.
        </p>
        <p className={styles.block} lang="es">
          A la dirección indicada en el aviso legal no se pueden entregar paquetes ni encomiendas.
        </p>
        <p className={styles.block}>Stand: 21. September 2026</p>
      </main>
    </div>
  )
}
