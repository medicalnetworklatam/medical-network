/* Tests for the previews of files (src/lib/filePreview.ts, migration 12):
   where a video's frame is taken, how much a PDF page is scaled, the
   preview's size, and that pdf.js stays exactly as planned:
     - pinned to version 6.5.438 (no "^" in package.json)
     - its two fallback decoders in public/pdfjs/ are the same files as in
       the installed pdfjs-dist (copy them again after an update)
     - public/_headers still forbids eval and WebAssembly, and allows
       "blob:" for videos only

   Making the pictures themselves needs a browser (pdf.js, the video
   player, a canvas), so it is checked on the preview site, not here.

   Run with:  npm test
   It needs no database, no internet and no browser. It ends with
   "ALL PREVIEW TESTS PASSED", or lists what failed.

   Node.js 22 runs this TypeScript file directly. */

import { readFileSync } from 'node:fs'
import { canPreview, frameTime, pdfScale, NEWS_PREVIEW_SIDE, NO_PREVIEW, PREVIEW_QUALITY, PREVIEW_SIDE } from '../src/lib/filePreview.ts'
import { fitSize } from '../src/lib/newsFiles.ts'

let passed = 0
const failures: string[] = []

function check(name: string, got: unknown, want: unknown): void {
  const [a, e] = [JSON.stringify(got), JSON.stringify(want)]
  if (a === e) passed++
  else failures.push(`${name}\n    expected ${e}\n    got      ${a}`)
}

const root = new URL('../', import.meta.url)
const read = (path: string) => readFileSync(new URL(path, root))

/* ---------- The video's frame ---------- */
check('a 3-second video: 1 second in', frameTime(3), 1)
check('a long video: 1 second in', frameTime(600), 1)
check('a 1.5-second video: 1 second in', frameTime(1.5), 1)
check('exactly 1 second: the first frame', frameTime(1), 0)
check('a very short video: the first frame', frameTime(0.4), 0)
check('no length known (NaN): the first frame', frameTime(Number.NaN), 0)
check('endless (a stream): the first frame', frameTime(Number.POSITIVE_INFINITY), 0)
check('length 0: the first frame', frameTime(0), 0)

/* ---------- The PDF page ---------- */
check('A4 portrait (595 × 842 points): the height becomes 480 px', Math.round(842 * pdfScale(595, 842)), 480)
check('A4 portrait: the width keeps the proportions', Math.round(595 * pdfScale(595, 842)), 339)
check('A4 landscape: the width becomes 480 px', Math.round(842 * pdfScale(842, 595)), 480)
check('a small page is made bigger to 480 px', pdfScale(240, 120), 2)
check('a page with no size is drawn as it is', pdfScale(0, 0), 1)

/* ---------- The picture ---------- */
check('previews are 480 px on the longest side', PREVIEW_SIDE, 480)
check('JPEG quality 0.8, like the photos\' small copies', PREVIEW_QUALITY, 0.8)
check('a video frame of 1920 × 1080 becomes 480 × 270', fitSize(1920, 1080, PREVIEW_SIDE), { width: 480, height: 270 })
check('news PDFs\' and videos\' previews are as big as a photo, 2000 px (the mosaic)', NEWS_PREVIEW_SIDE, 2000)
check('a news video frame of 1920 × 1080 stays 1920 × 1080', fitSize(1920, 1080, NEWS_PREVIEW_SIDE), { width: 1920, height: 1080 })
check('a news A4 page: the height becomes 2000 px', Math.round(842 * pdfScale(595, 842, NEWS_PREVIEW_SIDE)), 2000)
check('a news A4 page: about 1413 px wide, twice a large tile of about 750 px',
  Math.round(595 * pdfScale(595, 842, NEWS_PREVIEW_SIDE)), 1413)
check('every kind of file can have a preview', (['image', 'pdf', 'video'] as const).map(canPreview), [true, true, true])
check('the quiet notice', NO_PREVIEW, 'No se pudo crear la vista previa. El archivo se ve como hasta ahora.')

/* ---------- pdf.js, exactly as approved ---------- */
const pkg = JSON.parse(read('package.json').toString()) as { dependencies: Record<string, string> }
check('pdfjs-dist is pinned to exactly 6.5.438 (no "^")', pkg.dependencies['pdfjs-dist'], '6.5.438')
let installed = ''
try {
  installed = (JSON.parse(read('node_modules/pdfjs-dist/package.json').toString()) as { version: string }).version
} catch {
  installed = 'not installed (run npm install)'
}
check('the installed pdfjs-dist is 6.5.438', installed, '6.5.438')
for (const name of ['openjpeg_nowasm_fallback.js', 'jbig2_nowasm_fallback.js']) {
  let same = false
  try {
    same = read('public/pdfjs/' + name).equals(read('node_modules/pdfjs-dist/wasm/' + name))
  } catch {
    same = false
  }
  check(`public/pdfjs/${name} is the installed pdf.js's own file`, same, true)
}

/* ---------- The security headers ---------- */
const csp = /^\s+Content-Security-Policy: (.*)$/m.exec(read('public/_headers').toString())?.[1] ?? ''
const directive = (name: string) => csp.split(';').map((d) => d.trim()).find((d) => d.startsWith(name + ' ')) ?? ''
check('scripts: our own site only (no eval, no WebAssembly)', directive('script-src'), "script-src 'self'")
check('no worker-src (workers follow script-src)', directive('worker-src'), '')
check('videos: our site, blob: and Supabase', directive('media-src'),
  "media-src 'self' blob: https://hxqtyvwlzjobpniirixv.supabase.co")
check('"blob:" appears nowhere else', csp.split('blob:').length - 1, 1)

/* =========================================================================== */

if (failures.length) {
  console.error(`${failures.length} FAILED, ${passed} passed\n`)
  for (const failure of failures) console.error('FAIL: ' + failure + '\n')
  process.exitCode = 1
} else {
  console.log(`ALL PREVIEW TESTS PASSED (${passed} checks)`)
}
