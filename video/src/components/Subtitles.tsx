import { useCurrentFrame, useVideoConfig } from 'remotion'
import { SUBTITLE_TOP, VIDEO } from '../layout.ts'
import { splitLines, timeCues } from '../subtitles.ts'
import { COLORS, FONT } from '../theme.ts'

/** The scene's subtitles, under the window, one short line at a time */
export function Subtitles({ text, frames }: { text: string; frames: number }) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const cues = timeCues(splitLines(text), frames, fps)
  const cue = cues.find((c) => frame >= c.from && frame < c.to)
  if (!cue) return null
  const fade = Math.min(1, (frame - cue.from) / 4, (cue.to - frame) / 4)
  return (
    <div
      style={{
        position: 'absolute', left: 0, width: VIDEO.width, top: SUBTITLE_TOP, height: VIDEO.height - SUBTITLE_TOP,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      <p
        style={{
          margin: 0, fontFamily: FONT, fontSize: 38, fontWeight: 500, color: COLORS.cream, opacity: fade,
          textAlign: 'center', textShadow: '0 2px 8px rgb(0 0 0 / .45)', maxWidth: 1600,
        }}
      >
        {cue.text}
      </p>
    </div>
  )
}
