import { createHash } from 'node:crypto'

/* Made-up IDs that are always the same for the same name, so every run of
   the screenshot script gives the same pages (and the same addresses). They
   have the shape of a real database ID (a "UUID"), which the site checks. */
export function fakeId(name: string): string {
  const h = createHash('sha256').update('mnl-video:' + name).digest('hex')
  return [h.slice(0, 8), h.slice(8, 12), '4' + h.slice(13, 16), '8' + h.slice(17, 20), h.slice(20, 32)].join('-')
}
