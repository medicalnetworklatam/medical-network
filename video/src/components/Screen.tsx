import type { CSSProperties } from 'react'
import { Easing, Img, staticFile, useCurrentFrame } from 'remotion'
import { SCREENS, type Box, type ScreenInfo } from '../screens.ts'
import type { Step } from '../steps.ts'
import { COLORS, FONT } from '../theme.ts'
import { Pointer } from './Pointer.tsx'

/* The page area of the browser window: shows a scene's screenshots and
   moves through its steps (see steps.ts).

   Three layers of coordinates:
   - the page: the screenshot's own pixels (CSS pixels of the 1440 px wide
     site); a box from the screenshot script is in these
   - the screen: what a browser shows at a given scroll (the page moved up
     by the scroll; the dark column stays in place)
   - the view: the window's page area in the video, after the camera's
     zoom (W × H pixels) */

const W = 1440
const H = 900
/** How long the camera takes to move to a step (frames) */
const MOVE = 24
/** How long a new screenshot takes to fade in (frames) */
const FADE = 12
const DEFAULT_MAX_ZOOM = 1.8
/** The page is scrolled so a box named in `scroll` sits this far below the
    top */
const SCROLL_MARGIN = 120

interface Camera { cx: number; cy: number; z: number }
const WHOLE: Camera = { cx: W / 2, cy: H / 2, z: 1 }

interface Resolved {
  step: Step
  screen: ScreenInfo
  scroll: number
  camera: Camera
  start: number
  /** Where the pointer is during this step (screen coordinates), or null */
  pointer: { x: number; y: number } | null
}

function maxScroll(screen: ScreenInfo): number {
  return Math.max(0, screen.height - H)
}

/** A box in screen coordinates (page boxes move with the scroll) */
function screenBox(screen: ScreenInfo, name: string, scroll: number): Box {
  const fixed = screen.menuBoxes[name]
  if (fixed) return fixed
  const b = screen.boxes[name]
  if (!b) throw new Error(`The screen "${screen.image}" has no box "${name}". Run npm run screenshots, or check the name in scenes.ts.`)
  return { ...b, y: b.y - scroll }
}

function union(boxes: Box[]): Box {
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  const right = Math.max(...boxes.map((b) => b.x + b.width))
  const bottom = Math.max(...boxes.map((b) => b.y + b.height))
  return { x, y, width: right - x, height: bottom - y }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v))
}

/** The camera that shows these boxes as large as fits */
function cameraFor(boxes: Box[], maxZoom: number): Camera {
  const u = union(boxes)
  const pad = 48
  const z = clamp(Math.min((W * 0.92) / (u.width + pad * 2), (H * 0.86) / (u.height + pad * 2)), 1, maxZoom)
  const halfW = W / (2 * z)
  const halfH = H / (2 * z)
  return {
    cx: clamp(u.x + u.width / 2, halfW, W - halfW),
    cy: clamp(u.y + u.height / 2, halfH, H - halfH),
    z,
  }
}

function resolveSteps(steps: Step[], frames: number): Resolved[] {
  const out: Resolved[] = []
  steps.forEach((step, i) => {
    const screen = SCREENS[step.shot]
    const prev = out[i - 1]
    let scroll: number
    if (typeof step.scroll === 'number') scroll = step.scroll
    else if (typeof step.scroll === 'string') {
      const b = screen.boxes[step.scroll]
      if (!b) throw new Error(`The screen "${step.shot}" has no box "${step.scroll}" to scroll to.`)
      scroll = b.y - SCROLL_MARGIN
    } else scroll = prev && prev.step.shot === step.shot ? prev.scroll : 0
    scroll = clamp(scroll, 0, maxScroll(screen))
    const camera = step.focus
      ? cameraFor(step.focus.map((n) => screenBox(screen, n, scroll)), step.maxZoom ?? DEFAULT_MAX_ZOOM)
      : WHOLE
    let pointer: Resolved['pointer'] = null
    if (step.pointer) {
      const b = screenBox(screen, step.pointer, scroll)
      pointer = { x: b.x + b.width / 2, y: b.y + b.height / 2 }
    } else if (prev?.step.click && prev.pointer) {
      pointer = prev.pointer // stays where it clicked, then fades
    }
    out.push({ step, screen, scroll, camera, start: Math.round(step.at * frames), pointer })
  })
  return out
}

const ease = Easing.bezier(0.45, 0, 0.2, 1)

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function mixCamera(a: Camera, b: Camera, t: number): Camera {
  // Zoom moves evenly in "how many times larger", so it never feels jumpy
  return { cx: mix(a.cx, b.cx, t), cy: mix(a.cy, b.cy, t), z: Math.exp(mix(Math.log(a.z), Math.log(b.z), t)) }
}

/** A screenshot at a scroll, with the dark column in place */
function Shot({ screen, scroll, camera, opacity }: { screen: ScreenInfo; scroll: number; camera: Camera; opacity: number }) {
  const transform = `translate(${W / 2}px, ${H / 2}px) scale(${camera.z}) translate(${-camera.cx}px, ${-camera.cy}px)`
  return (
    <div style={{ position: 'absolute', inset: 0, opacity, overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, transform, transformOrigin: '0 0', overflow: 'hidden' }}>
        <Img src={staticFile(screen.image)} style={{ position: 'absolute', left: 0, top: -scroll, width: screen.width, height: screen.height }} />
        {screen.menu && (
          <Img
            src={staticFile(screen.menu.image)}
            style={{ position: 'absolute', left: screen.menu.box.x, top: screen.menu.box.y, width: screen.menu.box.width, height: screen.menu.box.height }}
          />
        )}
      </div>
    </div>
  )
}

export function Screen({ steps, frames }: { steps: Step[]; frames: number }) {
  const frame = useCurrentFrame()
  const resolved = resolveSteps(steps, frames)
  let i = 0
  while (i + 1 < resolved.length && frame >= resolved[i + 1].start) i++
  const cur = resolved[i]
  const prev = resolved[i - 1] ?? cur
  const next = resolved[i + 1]
  const room = (next ? next.start : frames) - cur.start
  const move = Math.max(1, Math.min(MOVE, room))
  const t = ease(clamp((frame - cur.start) / move, 0, 1))

  const camera = mixCamera(prev.camera, cur.camera, t)
  const sameShot = prev.step.shot === cur.step.shot
  const scroll = sameShot ? mix(prev.scroll, cur.scroll, t) : cur.scroll
  const fadeIn = sameShot ? 1 : clamp((frame - cur.start) / FADE, 0, 1)

  /* ---------- From screen to view ---------- */
  const toView = (b: Box): Box => ({
    x: (b.x - camera.cx) * camera.z + W / 2,
    y: (b.y - camera.cy) * camera.z + H / 2,
    width: b.width * camera.z,
    height: b.height * camera.z,
  })
  const boxNow = (name: string) => toView(screenBox(cur.screen, name, scroll))

  /* ---------- Highlights and label: once the camera has arrived ---------- */
  // The same highlight and label as the step before (e.g. the screenshot
  // changes under it): they simply stay, without fading out and in again
  const steady = prev !== cur
    && (prev.step.highlight ?? []).join() === (cur.step.highlight ?? []).join()
    && prev.step.label === cur.step.label
  const shown = steady ? 1 : clamp((frame - cur.start - move * 0.55) / 8, 0, 1)
  const fadeOutPrev = clamp(1 - (frame - cur.start) / 6, 0, 1)
  const highlights = (cur.step.highlight ?? []).map(boxNow)
  const prevHighlights = i > 0 && prev !== cur && !steady && frame - cur.start < 6
    ? (prev.step.highlight ?? []).map((n) => toView(screenBox(prev.screen, n, sameShot ? scroll : prev.scroll)))
    : []

  /* ---------- Pointer ---------- */
  let pointer: { x: number; y: number; opacity: number; pressed: number; ripple: number } | null = null
  if (cur.pointer) {
    const to = cur.pointer
    const from = prev.pointer && prev !== cur ? prev.pointer : { x: to.x + 140, y: to.y + 180 }
    const travel = cur.step.pointer ? t : 1
    const p = { x: mix(from.x, to.x, travel), y: mix(from.y, to.y, travel) }
    const v = toView({ x: p.x, y: p.y, width: 0, height: 0 })
    const arrived = cur.start + move
    const clickAge = frame - arrived - 2
    const leaving = !cur.step.pointer ? clamp(1 - (frame - cur.start - 10) / 14, 0, 1) : 1
    const appearing = prev.pointer && prev !== cur ? 1 : clamp((frame - cur.start) / 8, 0, 1)
    pointer = {
      x: v.x, y: v.y, opacity: Math.min(leaving, appearing),
      pressed: cur.step.click && clickAge >= 0 && clickAge < 8 ? 1 : 0,
      ripple: cur.step.click ? clickAge / 16 : -1,
    }
  }

  /* ---------- Label ---------- */
  let label: { text: string; style: CSSProperties } | null = null
  const anchorName = cur.step.labelAt ?? cur.step.highlight?.[0] ?? cur.step.pointer ?? cur.step.focus?.[0]
  if (cur.step.label && anchorName) {
    const a = boxNow(anchorName)
    const above = a.y > 90
    const centerX = clamp(a.x + a.width / 2, 200, W - 200)
    label = {
      text: cur.step.label,
      style: {
        left: centerX,
        top: above ? a.y - 18 : a.y + a.height + 18,
        transform: `translate(-50%, ${above ? '-100%' : '0'}) translateY(${(1 - shown) * 10}px)`,
        opacity: shown,
      },
    }
  }

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: COLORS.cream }}>
      {!sameShot && <Shot screen={prev.screen} scroll={prev.scroll} camera={camera} opacity={1} />}
      <Shot screen={cur.screen} scroll={scroll} camera={camera} opacity={fadeIn} />

      <Spotlight boxes={highlights} opacity={shown} />
      {prevHighlights.length > 0 && <Spotlight boxes={prevHighlights} opacity={fadeOutPrev} />}

      {label && (
        <div
          style={{
            position: 'absolute', ...label.style,
            background: COLORS.teal, color: COLORS.cream, fontFamily: FONT, fontWeight: 600,
            fontSize: 30, lineHeight: 1.15, padding: '12px 22px', borderRadius: 999, whiteSpace: 'nowrap',
            boxShadow: '0 10px 30px -8px rgb(0 0 0 / .45)', border: `3px solid ${COLORS.mint}`,
          }}
        >
          {label.text}
        </div>
      )}

      {pointer && <Pointer {...pointer} />}
    </div>
  )
}

/** Outlines the boxes and darkens the rest of the window a little */
function Spotlight({ boxes, opacity }: { boxes: Box[]; opacity: number }) {
  if (boxes.length === 0 || opacity <= 0) return null
  const pad = 8
  const grown = boxes.map((b) => ({ x: b.x - pad, y: b.y - pad, width: b.width + pad * 2, height: b.height + pad * 2 }))
  const id = 'hole-' + boxes.map((b) => Math.round(b.x) + '-' + Math.round(b.y)).join('_')
  return (
    <svg width={W} height={H} style={{ position: 'absolute', inset: 0, opacity }}>
      <defs>
        <mask id={id}>
          <rect width={W} height={H} fill="white" />
          {grown.map((b, k) => <rect key={k} x={b.x} y={b.y} width={b.width} height={b.height} rx={10} fill="black" />)}
        </mask>
      </defs>
      <rect width={W} height={H} fill={COLORS.tealDark} fillOpacity={0.38} mask={`url(#${id})`} />
      {grown.map((b, k) => (
        <g key={k}>
          <rect x={b.x - 3} y={b.y - 3} width={b.width + 6} height={b.height + 6} rx={13} fill="none" stroke={COLORS.teal} strokeWidth={2} />
          <rect x={b.x} y={b.y} width={b.width} height={b.height} rx={10} fill="none" stroke={COLORS.mint} strokeWidth={5} />
        </g>
      ))}
    </svg>
  )
}

/** For the scenes: the size of the window's page area */
export const SCREEN_SIZE = { width: W, height: H }
