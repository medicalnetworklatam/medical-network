import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { bundle } from '@remotion/bundler'
import { renderStill, selectComposition } from '@remotion/renderer'
import { readMarkdownAsText } from '../src/webpack.ts'

/* npm run stills

   Renders one picture per scene into out/stills/escena-NN.png, to check
   the scenes without rendering the whole video. Which moment of a scene
   is shown: `still` in src/scenes.ts (default: halfway). The scenes' order
   and lengths are the video's own (with the voice files, when they exist).

   npm run stills -- 60 2400
   renders those frames instead (30 frames = 1 second), as
   out/stills/frame-60.png and so on. */

const root = fileURLToPath(new URL('../', import.meta.url))
const out = root + 'out/stills/'
mkdirSync(out, { recursive: true })

// Remotion's own browser, or the one named in REMOTION_BROWSER (optional)
const browserExecutable = process.env.REMOTION_BROWSER || null

console.log('Preparing the video code…')
const serveUrl = await bundle({
  entryPoint: root + 'src/index.ts',
  publicDir: root + 'public',
  webpackOverride: readMarkdownAsText,
})
const composition = await selectComposition({ serveUrl, id: 'Intro', browserExecutable })
const asked = process.argv.slice(2).map(Number).filter((n) => Number.isInteger(n) && n >= 0)
for (const frame of asked) {
  const file = out + 'frame-' + frame + '.png'
  await renderStill({ composition, serveUrl, output: file, frame, browserExecutable, overwrite: true })
  console.log('  ' + file.slice(root.length))
}
if (asked.length > 0) process.exit(0)

const { SCENES } = await import('../src/scenes.ts')
const scenes = (composition.props as { scenes: { number: number; frames: number }[] }).scenes
let start = 0
for (const scene of scenes) {
  const at = SCENES[scene.number]?.still ?? 0.5
  const frame = start + Math.round(scene.frames * at)
  const file = out + 'escena-' + String(scene.number).padStart(2, '0') + '.png'
  await renderStill({ composition, serveUrl, output: file, frame, browserExecutable, overwrite: true })
  console.log('  ' + file.slice(root.length) + ' (frame ' + frame + ')')
  start += scene.frames
}
