import { useState, type ReactNode } from 'react'
import styles from '../Vsl.module.css'

/** The video on /video, as a "facade": a light stand-in that looks like a
    player (a 16:9 box with a poster area) and loads the real player only
    when the visitor clicks it, so nothing from a video host loads before.

    Today there is no video: without `play` it is a plain picture with the
    note under the play symbol ("Video próximamente · 7 min · con
    subtítulos"), not a button, because a button that does nothing
    confuses keyboard and screen-reader users.

    When the video exists, pass `play`: the box becomes a button with that
    label, and a click swaps it for `player()` (the real player). A video
    on an outside host also needs its address in public/_headers. */
export default function VideoFacade({ note, play }: {
  /** The line under the play symbol */
  note: string
  /** Only once the video exists: the button's label and the real player */
  play?: { label: string; player: () => ReactNode }
}) {
  const [playing, setPlaying] = useState(false)

  if (play && playing) return <div className={styles.video}>{play.player()}</div>

  const inner = (
    <>
      <span className={styles.videoPlay} aria-hidden="true">
        <svg viewBox="0 0 24 24" width="28" height="28" focusable="false">
          <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
        </svg>
      </span>
      <span className={styles.videoNote}>{note}</span>
    </>
  )

  return play ? (
    <button type="button" className={`${styles.video} ${styles.videoPoster}`} aria-label={play.label} onClick={() => setPlaying(true)}>
      {inner}
    </button>
  ) : (
    <div className={`${styles.video} ${styles.videoPoster}`}>{inner}</div>
  )
}
