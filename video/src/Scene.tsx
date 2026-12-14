import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion'
import { BrowserWindow } from './components/BrowserWindow.tsx'
import { Screen } from './components/Screen.tsx'
import { Subtitles } from './components/Subtitles.tsx'
import { Wordmark } from './components/Wordmark.tsx'
import { WINDOW } from './layout.ts'
import { SCENES } from './scenes.ts'
import { SCREENS } from './screens.ts'
import { COLORS, FONT } from './theme.ts'
import type { GuionScene } from './guion.ts'

const ease = Easing.bezier(0.45, 0, 0.2, 1)

/** One scene: the teal background, the small wordmark and the scene's
    title on the left, the browser window, the subtitles */
export function Scene({ guion, frames }: { guion: GuionScene; frames: number }) {
  const frame = useCurrentFrame()
  const def = SCENES[guion.number]
  if (!def) throw new Error('scenes.ts has no scene ' + guion.number)

  // Scene 1: the big wordmark first, then the window slides in.
  // Scene 10: the window slides away and the big wordmark comes back.
  let windowIn = 1
  let big = 0
  if (def.intro) {
    const end = def.intro * frames
    windowIn = interpolate(frame, [end * 0.55, end], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease })
    big = interpolate(frame, [0, 12, end * 0.5, end * 0.7], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  }
  if (def.outro) {
    const start = def.outro * frames
    windowIn = interpolate(frame, [start, start + 20], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease })
    big = interpolate(frame, [start + 14, start + 30], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  }
  const bigRise = (1 - big) * 30
  const corner = windowIn

  // The address bar shows the address of the screenshot on screen
  const current = [...def.steps].reverse().find((s) => frame >= Math.round(s.at * frames)) ?? def.steps[0]

  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 20% 10%, ${COLORS.teal}, ${COLORS.tealDark} 85%)` }}>
      {/* The small wordmark and the scene's title, in the left margin */}
      <div style={{ position: 'absolute', left: 44, top: 44, width: WINDOW.x - 70, opacity: corner }}>
        <Wordmark size={46} subtitle="" />
        <p style={{ margin: '26px 0 0', fontFamily: FONT, fontSize: 24, lineHeight: 1.25, fontWeight: 600, color: COLORS.cream, opacity: 0.8 }}>
          {guion.title}
        </p>
      </div>

      {/* Under the window, so the window covers them while it slides in */}
      <Subtitles text={guion.voz} frames={frames} />

      {windowIn > 0 && (
        <BrowserWindow address={SCREENS[current.shot].address} translateY={(1 - windowIn) * 420} opacity={Math.min(1, windowIn * 2)}>
          <Screen steps={def.steps} frames={frames} />
        </BrowserWindow>
      )}

      {big > 0 && (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', opacity: big }}>
          <div style={{ transform: `translateY(${bigRise}px)`, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 46 }}>
            <Wordmark size={170} />
            {def.outro && (
              <p style={{ margin: 0, fontFamily: FONT, fontSize: 64, fontWeight: 600, color: COLORS.mint }}>
                Nos vemos en Alemania
              </p>
            )}
          </div>
        </AbsoluteFill>
      )}

    </AbsoluteFill>
  )
}
