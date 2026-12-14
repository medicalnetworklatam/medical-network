import { Audio, Series, staticFile } from 'remotion'
import { Scene } from './Scene.tsx'
import { GUION, type IntroProps } from './timing.ts'

/** The whole video: the 10 scenes of GUION.md, one after another, each
    with its voice file when there is one */
export function Intro({ scenes }: IntroProps) {
  return (
    <Series>
      {scenes.map((timing) => {
        const guion = GUION[timing.number - 1]
        return (
          <Series.Sequence key={timing.number} durationInFrames={timing.frames} name={'Escena ' + timing.number + ' · ' + guion.title}>
            <Scene guion={guion} frames={timing.frames} />
            {timing.voice && <Audio src={staticFile(timing.voice)} />}
          </Series.Sequence>
        )
      })}
    </Series>
  )
}
