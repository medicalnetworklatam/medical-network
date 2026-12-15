import { useRef } from 'react'
import { Link } from 'react-router'
import CallLink from './home/CallLink.tsx'
import Carousel from './home/Carousel.tsx'
import YearRow from './home/YearRow.tsx'
import { Rich } from './home/Rich.tsx'
import { useFadeUp } from './home/fadeUp.ts'
import { usePageChrome } from './home/callBar.ts'
import VideoFacade from './vsl/VideoFacade.tsx'
import { useNoIndex, useVslCallBar } from './vsl/vslChrome.ts'
import { useAuth } from '../lib/auth.ts'
import { useHomePath } from '../lib/useHomePath.ts'
import { usePageTitle } from '../lib/usePageTitle.ts'
import { vsl } from '../content/vsl.ts'
import type { HomePhoto } from '../content/home.ts'
import guia2015 from '../assets/home-guia-2015.webp'
import hoy from '../assets/hoy.jpg'
import portrait from '../assets/home-portrait.webp'
import approbation from '../assets/home-approbation-2017.webp'
import aerztekammer from '../assets/home-aerztekammer.webp'
import fasePlanificacion from '../assets/home-fase-planificacion.webp'
import faseDocumentacion from '../assets/home-fase-documentacion.webp'
import faseEjecucion from '../assets/home-fase-ejecucion.webp'
import streak from '../assets/home-streak.webp'
import grain from '../assets/home-grain.webp'
import styles from './Home.module.css'
import ImpressumLink from './ImpressumLink.tsx'
import own from './Vsl.module.css'

/* The draft video sales page (/video; DECISIONS.md, "Changes on 11 Dec
   2026"). Not linked from anywhere, and kept out of search engines
   (noindex) while it is a draft. The video doesn't exist yet: a
   placeholder (vsl/VideoFacade.tsx) stands in its place.

   The home page's look, reused without changing it: its CSS classes
   (Home.module.css, as `styles`), its colours and font on <body>
   (usePageChrome), its Calendly button, carousel, year cards and
   fade-ins. This page's own pieces are in Vsl.module.css (`own`). Every
   text comes from src/content/vsl.ts.

   Sections: top bar → video and Calendly button → Quién es tu guía → Las
   3 fases → Qué incluye and qué no incluye → Para quién es / no es →
   Andrea → Precio → Qué pasa en la llamada → Preguntas → final call →
   footer, plus the phone's bottom bar with the Calendly button. */

/** The site's photos by name, with their size (so the page doesn't jump
    while they load): the same as in Home.tsx */
const PHOTOS: Record<HomePhoto, { src: string; width: number; height: number; position?: string }> = {
  portrait: { src: portrait, width: 781, height: 767 },
  approbation: { src: approbation, width: 640, height: 1115, position: '50% 35%' },
  aerztekammer: { src: aerztekammer, width: 700, height: 928, position: '69% 50%' },
  guia2015: { src: guia2015, width: 640, height: 412 },
  hoy: { src: hoy, width: 564, height: 776 },
  fasePlanificacion: { src: fasePlanificacion, width: 800, height: 427 },
  faseDocumentacion: { src: faseDocumentacion, width: 700, height: 733 },
  faseEjecucion: { src: faseEjecucion, width: 700, height: 740 },
}

function Photo({ name, alt, className }: { name: HomePhoto; alt: string; className?: string }) {
  const p = PHOTOS[name]
  return (
    <img
      className={className}
      src={p.src}
      alt={alt}
      width={p.width}
      height={p.height}
      loading="lazy"
      decoding="async"
      style={p.position ? { objectPosition: p.position } : undefined}
    />
  )
}

export default function Vsl() {
  usePageTitle('Medical Network')
  useNoIndex()
  const { session, loading } = useAuth()
  /* "Mi área": /admin for admins, /novedades for clients */
  const area = useHomePath()

  const rootRef = useRef<HTMLDivElement>(null)
  const headerRef = useRef<HTMLElement>(null)
  const topRef = useRef<HTMLElement>(null)
  const priceRef = useRef<HTMLElement>(null)
  const finalRef = useRef<HTMLElement>(null)
  const barRef = useRef<HTMLDivElement>(null)

  usePageChrome(headerRef)
  useFadeUp(rootRef)
  const barShown = useVslCallBar(topRef, priceRef, finalRef, barRef)

  const { topBar, hero, about, phases, includes, notIncluded, forWhom, testimonial, price, call, faq, final, footer } = vsl

  return (
    <div className={styles.page} ref={rootRef}>
      {/* 1. Top bar: the name (plain text: no way off the page) and the
          way into the client area */}
      <header className={styles.header} ref={headerRef}>
        <div className={styles.headerInner}>
          <p className={styles.brand}>{topBar.name}</p>
          {loading ? null : session ? (
            area && (
              <Link className={own.enter} to={area}>
                <span className={own.enterMain}>{topBar.myArea}</span>
              </Link>
            )
          ) : (
            <Link className={own.enter} to="/iniciar-sesion">
              <span className={own.enterAsk}>{topBar.question}</span>{' '}
              <span className={own.enterMain}>{topBar.login}</span>
            </Link>
          )}
        </div>
      </header>

      <main>
        {/* 2–3. Hero: eyebrow, headline, the line with the owner's name,
            the video, then the Calendly button and the price line */}
        <section className={`${styles.dark} ${own.top}`} ref={topRef} aria-labelledby="vsl-title">
          <img className={styles.heroBg} src={grain} alt="" width={2000} height={1318} />
          <div className={`${styles.container} ${own.topInner}`}>
            <p className={own.eyebrow}>{hero.eyebrow}</p>
            <h1 className={own.title} id="vsl-title"><Rich text={hero.title} className={styles.hl} /></h1>
            <p className={own.byline}><Rich text={hero.byline} /></p>
            <VideoFacade note={hero.videoNote} />
            <div className={styles.call}>
              <CallLink className={`${styles.btn} ${styles.btnPrimary}`} />
              <p className={styles.callNote}>{hero.callNote}</p>
              <p className={own.priceLine}><Rich text={hero.priceLine} /></p>
            </div>
          </div>
        </section>

        {/* 4. Quién es tu guía: the owner's years as cards */}
        <section className={`${styles.dark} ${styles.about}`} aria-labelledby="quien-soy-title">
          <span className={styles.aboutLine} aria-hidden="true"></span>
          <div className={styles.container}>
            <div className={styles.aboutHead} data-fade>
              <h2 className={styles.aboutTitle} id="quien-soy-title"><Rich text={about.title} className={styles.hl} /></h2>
              <p className={styles.aboutSub}>{about.subtitle}</p>
            </div>
            <div data-fade>
              <YearRow label={about.label}>
                {about.cards.map((c) => (
                  <li key={c.year} className={styles.yearCard}>
                    <Photo name={c.photo} alt={c.alt} className={styles.yearPhoto} />
                    <div className={styles.yearText}>
                      <span className={styles.yearNum}>{c.year}</span>
                      <span className={styles.yearLine}><Rich text={c.text} /></span>
                    </div>
                  </li>
                ))}
              </YearRow>
            </div>
            <p className={styles.aboutText} data-fade><Rich text={about.paragraph} className={styles.hl} /></p>
          </div>
        </section>

        {/* 5. Las 3 fases */}
        <section className={`${styles.light} ${styles.lightA}`} aria-labelledby="fases-title">
          <div className={styles.container}>
            <h2 className={styles.h2} id="fases-title" data-fade><Rich text={phases.title} className={styles.hl} /></h2>
            <div data-fade>
              <Carousel label={phases.label}>
                {phases.cards.map((p) => (
                  <article key={p.num} className={styles.offer}>
                    <Photo name={p.photo} alt="" className={styles.offerPhoto} />
                    <div className={styles.offerBody}>
                      <p className={styles.offerTag}>{p.num}</p>
                      <h3 className={styles.offerTitle}>{p.title}</h3>
                      <p><Rich text={p.intro} /></p>
                      {p.items.length > 0 && (
                        <ul className={styles.offerList}>
                          {p.items.map((item) => <li key={item}><Rich text={item} /></li>)}
                        </ul>
                      )}
                      <div className={styles.offerResult}>
                        <p className={styles.offerResultLabel}>{phases.resultLabel}</p>
                        <p><Rich text={p.result} /></p>
                      </div>
                    </div>
                  </article>
                ))}
              </Carousel>
            </div>
          </div>
        </section>

        {/* 6. Qué incluye, then qué no incluye */}
        <section className={`${styles.light} ${styles.lightB}`} aria-labelledby="incluye-title">
          <div className={styles.container}>
            <div className={styles.secHead} data-fade>
              <h2 className={styles.h2} id="incluye-title"><Rich text={includes.title} className={styles.hl} /></h2>
              <p className={styles.secSub}>{includes.subtitle}</p>
            </div>
            <div data-fade>
              <Carousel label={includes.label}>
                {includes.cards.map((c) => (
                  <article key={c.title} className={`${styles.offer} ${styles.offerShort}`}>
                    <div className={styles.offerBody}>
                      <h3 className={styles.offerTitle}>{c.title}</h3>
                      <p className={styles.offerTag}>{c.tag}</p>
                      <p><Rich text={c.text} /></p>
                    </div>
                  </article>
                ))}
              </Carousel>
            </div>
            <p className={styles.total} data-fade><Rich text={includes.total} className={styles.hl} /></p>

            <div className={`${own.box} ${own.notIncluded}`} data-fade>
              <h3 className={own.boxTitle}><Rich text={notIncluded.title} className={own.boxHl} /></h3>
              <ul className={`${own.list} ${own.listNo}`}>
                {notIncluded.items.map((t) => <li key={t}><Rich text={t} /></li>)}
              </ul>
            </div>
          </div>
        </section>

        {/* 7. Para quién es / para quién no es: two cards side by side from
            768px, one under the other on phones */}
        <section className={`${styles.light} ${styles.lightA}`} aria-labelledby="para-quien-si para-quien-no">
          <div className={`${styles.container} ${own.forWhom}`}>
            <div className={own.box} data-fade>
              <h2 className={own.boxTitle} id="para-quien-si"><Rich text={forWhom.yesTitle} className={own.boxHl} /></h2>
              <ul className={`${own.list} ${own.listYes}`}>
                {forWhom.yes.map((t) => <li key={t}><Rich text={t} /></li>)}
              </ul>
            </div>
            <div className={own.box} data-fade>
              <h2 className={own.boxTitle} id="para-quien-no"><Rich text={forWhom.noTitle} className={own.boxHl} /></h2>
              <ul className={`${own.list} ${own.listNo}`}>
                {forWhom.no.map((t) => <li key={t}><Rich text={t} /></li>)}
              </ul>
            </div>
          </div>
        </section>

        {/* 8. Andrea's quote: the home page's testimonial card, on its own */}
        <section className={styles.rays}>
          <div className={styles.container}>
            <figure className={`${styles.story} ${own.story}`} data-fade>
              <div className={styles.storyTop}>
                <span className={styles.storyMark} aria-hidden="true">“</span>
              </div>
              <div className={styles.storyBody}>
                <blockquote className={styles.storyQuote}>
                  <p><Rich text={testimonial.quote} /></p>
                </blockquote>
                <figcaption className={styles.storyBy}>
                  <span className={styles.storyName}>{testimonial.name}</span>
                  <span className={styles.storyRole}><Rich text={testimonial.role} /></span>
                </figcaption>
              </div>
            </figure>
          </div>
        </section>

        {/* 9. Precio: the home page's price section. The phone's bar hides
            while it is on screen (it has its own button). */}
        <section className={`${styles.dark} ${styles.price}`} ref={priceRef} aria-labelledby="precio-title">
          <img className={styles.priceBg} src={streak} alt="" width={1366} height={768} loading="lazy" />
          <div className={`${styles.container} ${styles.priceGrid}`}>
            <figure className={styles.pricePhoto}>
              <Photo name="portrait" alt="" />
            </figure>
            <div className={styles.priceText} data-fade>
              <h2 className={styles.priceTitle} id="precio-title"><Rich text={price.title} /></h2>
              <p className={styles.priceSub}>{price.subtitle}</p>
              <p className={styles.pricePill}>
                <span className={styles.pricePillSmall}>{price.pillSmall}</span>{' '}
                <span className={styles.pricePillBig}>{price.pillBig}</span>
              </p>
              <p className={styles.priceText2}><Rich text={price.paragraph} /></p>
              <p className={styles.priceLine}>{price.line}</p>
              <div className={styles.call}>
                <CallLink className={`${styles.btn} ${styles.btnPrimary}`} />
                <p className={styles.callNote}>{price.callNote}</p>
              </div>
              <p className={styles.signoff}>{price.signoff}</p>
            </div>
          </div>
        </section>

        {/* 10. Qué pasa en la llamada: three numbered steps */}
        <section className={`${styles.light} ${styles.lightB}`} aria-labelledby="llamada-title">
          <div className={styles.container}>
            <h2 className={styles.h2} id="llamada-title" data-fade><Rich text={call.title} className={styles.hl} /></h2>
            <ol className={own.steps} data-fade>
              {call.steps.map((s, i) => (
                <li key={s} className={own.step}>
                  <span className={own.stepNum} aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                  <p><Rich text={s} /></p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 11. Preguntas frecuentes: the browser's own open/close rows */}
        <section className={styles.rays} aria-labelledby="preguntas-title">
          <div className={styles.container}>
            <h2 className={styles.h2} id="preguntas-title" data-fade><Rich text={faq.title} className={styles.hl} /></h2>
            <div className={styles.faqList} data-fade>
              {faq.items.map((f) => (
                <details key={f.q} className={styles.faqItem}>
                  <summary className={styles.faqQ}>
                    <span>{f.q}</span>
                    <span className={styles.faqSign} aria-hidden="true"></span>
                  </summary>
                  <p className={styles.faqA}><Rich text={f.a} /></p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* 12. The final call, on the home page's grain and overlay */}
        <section className={styles.client} ref={finalRef} aria-labelledby="final-title">
          <img className={styles.clientBg} src={grain} alt="" width={2000} height={1318} loading="lazy" />
          <div className={`${styles.container} ${styles.clientInner}`} data-fade>
            <h2 className={`${styles.clientTitle} ${own.finalTitle}`} id="final-title">{final.line}</h2>
            <div className={styles.call}>
              <CallLink className={`${styles.btn} ${styles.btnPrimary}`} />
              <p className={styles.callNote}>{final.callNote}</p>
            </div>
            <p className={styles.signoff}>{final.signoff}</p>
          </div>
        </section>
      </main>

      {/* The home page's footer, without its section links */}
      <footer className={styles.footer}>
        <div className={styles.container}>
          <p className={own.copyright}>{footer.copyright}</p>
          <p className={styles.footerLegal}><ImpressumLink /></p>
        </div>
      </footer>

      {/* Phones only: the call bar at the bottom of the screen */}
      <div className={`${styles.callBar} ${barShown ? styles.isShown : ''}`} ref={barRef}>
        <CallLink className={`${styles.btn} ${styles.btnPrimary} ${styles.callBarBtn}`} />
      </div>
    </div>
  )
}
