import { Composition } from 'remotion'
import { Intro } from './Intro.tsx'
import { VIDEO } from './layout.ts'
import { calculateIntroMetadata, FPS, placeholderTimings } from './timing.ts'

export function Root() {
  const scenes = placeholderTimings()
  return (
    <Composition
      id="Intro"
      component={Intro}
      width={VIDEO.width}
      height={VIDEO.height}
      fps={FPS}
      durationInFrames={scenes.reduce((sum, s) => sum + s.frames, 0)}
      defaultProps={{ scenes }}
      calculateMetadata={calculateIntroMetadata}
    />
  )
}
