/* Reads GUION.md (the script) into its scenes: number, title, placeholder
   length, the "On screen" note and the "Voz" text (the voice-over and the
   subtitles, word for word). GUION.md is the one place these live: change
   a sentence there and the subtitles follow. */

export interface GuionScene {
  /** 1 to 10 */
  number: number
  /** "Bienvenida", "Entrar"… */
  title: string
  /** The scene's length in the script ("0:12–0:27" → 15), used until the
      voice file exists */
  seconds: number
  onScreen: string
  voz: string
}

const HEADING = /^## Escena (\d+) · (.+?) \((?:about )?(\d+):(\d\d)–(\d+):(\d\d)\)\s*$/

export function parseGuion(markdown: string): GuionScene[] {
  const scenes: GuionScene[] = []
  let current: GuionScene | null = null
  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trim()
    const m = HEADING.exec(line)
    if (m) {
      const start = Number(m[3]) * 60 + Number(m[4])
      const end = Number(m[5]) * 60 + Number(m[6])
      current = { number: Number(m[1]), title: m[2], seconds: end - start, onScreen: '', voz: '' }
      scenes.push(current)
    } else if (current && line.startsWith('On screen:')) {
      current.onScreen = line.slice('On screen:'.length).trim()
    } else if (current && line.startsWith('Voz:')) {
      current.voz = line.slice('Voz:'.length).trim()
    }
  }
  scenes.forEach((s, i) => {
    if (s.number !== i + 1) throw new Error('GUION.md: the scenes must be numbered 1, 2, 3… in order.')
    if (!s.voz) throw new Error('GUION.md: scene ' + s.number + ' has no "Voz:" line.')
    if (s.seconds <= 0) throw new Error('GUION.md: scene ' + s.number + ' has no length (its times).')
  })
  return scenes
}
