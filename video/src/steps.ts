import type { ScreenName } from './screens.ts'

/* One moment of a scene: which screenshot is shown, where the camera looks,
   what is highlighted, where the mouse pointer goes. A scene is a list of
   steps; `at` says when each one starts, as a share of the scene's length
   (0 = start, 0.5 = halfway), so the steps stretch with the scene when the
   voice makes it longer or shorter. */
export interface Step {
  /** When the step starts: 0 to 1 of the scene */
  at: number
  /** The screenshot (its file name in public/screens/) */
  shot: ScreenName
  /** How far the page is scrolled: pixels, or a box name (that box comes
      near the top of the window). Left out: as in the step before (same
      screenshot), else the top. */
  scroll?: number | string
  /** Boxes the camera zooms into, together. Left out: the whole window. */
  focus?: string[]
  /** The closest the camera may zoom (default 1.8) */
  maxZoom?: number
  /** Boxes outlined, with the rest of the window a little darker */
  highlight?: string[]
  /** A short Spanish label next to the highlight */
  label?: string
  /** The box the label sits next to (default: the first highlight) */
  labelAt?: string
  /** The box the mouse pointer moves to */
  pointer?: string
  /** The pointer clicks once it gets there */
  click?: boolean
}

export interface SceneDef {
  steps: Step[]
  /** Scene 1: the wordmark first, then the window slides in (until this
      share of the scene) */
  intro?: number
  /** Scene 10: from this share of the scene on, the window leaves and the
      wordmark comes back */
  outro?: number
  /** The moment "npm run stills" shows for this scene (share of the
      scene, default 0.5) */
  still?: number
}
