/* Subtitles: the "Voz" text of GUION.md, word for word, in short lines.

   Part 1 (now): each scene's lines are spread over the scene by their
   length (a line twice as long stays twice as long on screen), because
   there is no voice yet to time them by.

   Part 2 puts Whisper's timing here: see `timeCues` below. */

export interface Cue {
  text: string
  /** Frames from the start of the scene */
  from: number
  to: number
}

/** The longest line, in characters (one line at the video's size) */
const MAX_LINE = 66

/** Splits a scene's text into short lines. Short sentences that fit
    together share a line; a long sentence is cut into lines of about the
    same length, preferably right after a comma or a colon. */
export function splitLines(text: string, max = MAX_LINE): string[] {
  const sentences = text.match(/[^.!?…]+[.!?…]+[»"]?|[^.!?…]+$/g)?.map((s) => s.trim()).filter(Boolean) ?? []
  const out: string[] = []
  let pending = ''
  for (const sentence of sentences) {
    const joined = pending ? pending + ' ' + sentence : sentence
    if (joined.length <= max) {
      pending = joined
      continue
    }
    if (pending) out.push(pending)
    pending = ''
    if (sentence.length <= max) {
      pending = sentence
      continue
    }
    out.push(...balance(sentence, max))
  }
  if (pending) out.push(pending)
  return out
}

/** Cuts one long sentence into the fewest lines of at most `max`
    characters, each about as long as the others */
function balance(sentence: string, max: number): string[] {
  const words = sentence.split(' ')
  const lines: string[] = []
  let rest = words
  let count = Math.ceil(sentence.length / max)
  while (rest.join(' ').length > max && count > 1) {
    const target = rest.join(' ').length / count
    let best = 1
    let bestScore = Infinity
    for (let i = 1; i < rest.length; i++) {
      const line = rest.slice(0, i).join(' ')
      if (line.length > max) break
      // Never inside «quotes»
      if ((line.match(/«/g) ?? []).length !== (line.match(/»/g) ?? []).length) continue
      // Closer to the ideal length is better; right after a comma or colon
      // counts as if it were 16 characters closer
      const score = Math.abs(line.length - target) - (/[,:;]$/.test(rest[i - 1]) ? 16 : 0)
      if (score < bestScore) { bestScore = score; best = i }
    }
    lines.push(rest.slice(0, best).join(' '))
    rest = rest.slice(best)
    count--
  }
  lines.push(rest.join(' '))
  return lines
}

/** When each line is on screen, within a scene of `frames` frames.

    PART 2 (WHISPER): this is the one place to change. Whisper, run on the
    scene's voice file, gives the time of each word. Then each line starts
    at its first word's time and ends at its last word's (plus a moment),
    instead of the even spread below. Keep the lines themselves from
    splitLines(GUION.md's text): Whisper only gives the timing, never the
    words (DECISIONS.md, 14 Dec 2026). */
export function timeCues(lines: string[], frames: number, fps: number): Cue[] {
  const lead = Math.round(0.3 * fps) // a moment before the first line
  const tail = Math.round(0.4 * fps) // and after the last
  const usable = Math.max(1, frames - lead - tail)
  const total = lines.reduce((sum, l) => sum + l.length, 0) || 1
  const cues: Cue[] = []
  let at = lead
  for (const text of lines) {
    const length = Math.round((text.length / total) * usable)
    cues.push({ text, from: at, to: at + length })
    at += length
  }
  return cues
}
