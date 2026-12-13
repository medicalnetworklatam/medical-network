/* A PDF's first page as a JPEG preview, with pdf.js (pdfjs-dist, exactly
   version 6.5.438, see package.json). Only src/lib/filePreview.ts loads
   this file, with import(), when an admin uploads a PDF or presses "Crear
   vista previa", so pdf.js is a separate download that clients never get.

   Everything comes from our own site, never from an outside address:
     - pdf.js itself and its worker (a helper script that reads the PDF in
       the background) are built into /assets/ by Vite;
     - its two fallback decoders for scanned PDFs (JPEG 2000 and JBIG2) are
       in public/pdfjs/ (see public/pdfjs/README.md).
   pdf.js 6 never uses eval (the old isEvalSupported option is gone, and
   the site's security headers forbid eval anyway). WebAssembly is switched
   off (useWasm: false), because the security headers don't allow it: pdf.js
   then uses its plain-JavaScript decoders. No fonts are downloaded: a PDF
   that relies on standard fonts it doesn't contain is drawn with the
   device's own fonts, which is fine for a small picture.

   The PDF is read from memory (the file the admin chose, or the one just
   downloaded); pdf.js fetches nothing. A broken or password-protected PDF
   makes getDocument fail: the result is null. */

import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { drawPreview, pdfScale, PREVIEW_SIDE } from './filePreview.ts'

GlobalWorkerOptions.workerSrc = workerUrl

/** Where the fallback decoders are, on our own site (must end with "/") */
const FALLBACK_URL = new URL('/pdfjs/', window.location.href).href

/** The first page of the PDF in `data`, as a JPEG preview (at most `side`
    px on the longest side: 480, or 2000 for news), or null */
export async function renderFirstPage(data: ArrayBuffer, side: number = PREVIEW_SIDE): Promise<Blob | null> {
  const task = getDocument({
    data: new Uint8Array(data),
    useWasm: false,
    wasmUrl: FALLBACK_URL,
    // Nothing that can open a link, run a script or show a form
    enableXfa: false,
    isOffscreenCanvasSupported: true,
    stopAtErrors: false,
  })
  try {
    const pdf = await task.promise
    const page = await pdf.getPage(1)
    const base = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: pdfScale(base.width, base.height, side) })
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(viewport.width))
    canvas.height = Math.max(1, Math.round(viewport.height))
    await page.render({ canvas, viewport, background: 'white' }).promise
    return await drawPreview(canvas, canvas.width, canvas.height, side)
  } catch {
    return null  // broken, password-protected, or a page pdf.js can't draw
  } finally {
    void task.destroy()
  }
}
