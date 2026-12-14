import { parseMedia } from '@remotion/media-parser'
import { getStaticFiles, staticFile, type CalculateMetadataFunction } from 'remotion'
import guionText from '../GUION.md'
import { parseGuion, type GuionScene } from './guion.ts'

/* How long each scene lasts.

   Until the voice exists, each scene lasts the time GUION.md gives it.
   Part 2: when public/voz/escena-NN.m4a (or .mp3, or .wav) exists, scene NN
   lasts as long as that recording, plus a short pause. Nothing else needs
   to change: the animations stretch to the scene's length.

   The voice files are never committed (video/public/voz/ is in .gitignore). */

export const FPS = 30
/** Silence after each recording, before the next scene starts */
const PAUSE_SECONDS = 0.6
const VOICE_ENDINGS = ['m4a', 'mp3', 'wav']

export const GUION: GuionScene[] = parseGuion(guionText)

export interface SceneTiming {
  number: number
  frames: number
  /** The voice file (as a public/ path), or null while there is none */
  voice: string | null
}

export interface IntroProps extends Record<string, unknown> {
  scenes: SceneTiming[]
}

const pad = (n: number): string => String(n).padStart(2, '0')

/** The placeholder timing: GUION.md's lengths, no voice */
export function placeholderTimings(): SceneTiming[] {
  return GUION.map((s) => ({ number: s.number, frames: Math.round(s.seconds * FPS), voice: null }))
}

/** The recording's length in seconds */
async function voiceSeconds(path: string): Promise<number> {
  const result = await parseMedia({
    src: staticFile(path),
    fields: { slowDurationInSeconds: true },
    acknowledgeRemotionLicense: true,
  })
  return result.slowDurationInSeconds
}

/** Runs before the video is drawn (in Studio and when rendering): finds the
    voice files and sets each scene's length and the video's total length. */
export const calculateIntroMetadata: CalculateMetadataFunction<IntroProps> = async () => {
  const files = new Set(getStaticFiles().map((f) => f.name))
  const scenes: SceneTiming[] = []
  for (const s of placeholderTimings()) {
    const name = VOICE_ENDINGS.map((ending) => 'voz/escena-' + pad(s.number) + '.' + ending).find((n) => files.has(n))
    if (!name) {
      scenes.push(s)
      continue
    }
    const seconds = await voiceSeconds(name)
    scenes.push({ number: s.number, frames: Math.ceil((seconds + PAUSE_SECONDS) * FPS), voice: name })
  }
  return {
    durationInFrames: scenes.reduce((sum, s) => sum + s.frames, 0),
    props: { scenes },
  }
}
