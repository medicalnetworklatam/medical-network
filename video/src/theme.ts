import { continueRender, delayRender } from 'remotion'
import albert400 from '../../src/assets/fonts/albert-sans-latin-400-normal.woff2'
import albert500 from '../../src/assets/fonts/albert-sans-latin-500-normal.woff2'
import albert600 from '../../src/assets/fonts/albert-sans-latin-600-normal.woff2'
import albert700 from '../../src/assets/fonts/albert-sans-latin-700-normal.woff2'

/* The video's look: the home page's teal and cream.

   The colours are the home page's own tokens (the --home-… custom
   properties in src/pages/Home.module.css), copied here because the video
   is a separate project and can't read the site's CSS. If the home page's
   colours change, change them here too. */
export const COLORS = {
  teal: '#113b40', // --home-teal
  tealDark: '#0f1f1c', // --home-teal-dark
  cream: '#f6f0df', // --home-cream
  muted: '#4a7875', // --home-muted (decoration only)
  mint: '#33db95', // --home-mint
  card: '#1a2e2b', // --home-card
  white: '#fff', // --home-white
  black: '#000', // --home-black
}

/** Albert Sans, the home page's font, from the site's own files
    (src/assets/fonts, SIL Open Font License) */
export const FONT = '"Albert Sans", system-ui, sans-serif'

const waitForFonts = delayRender('Loading Albert Sans')
Promise.all(
  ([[albert400, '400'], [albert500, '500'], [albert600, '600'], [albert700, '700']] as const).map(([url, weight]) =>
    new FontFace('Albert Sans', `url(${url}) format("woff2")`, { weight }).load().then((face) => {
      document.fonts.add(face)
    })),
).then(() => continueRender(waitForFonts), (err: unknown) => {
  console.error(err)
  continueRender(waitForFonts)
})
