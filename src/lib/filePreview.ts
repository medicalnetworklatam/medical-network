/* Real previews of files (DECISIONS.md, 13 Dec 2026, late night: "Real
   previews of files"; migration 12).

   A preview is a picture (JPEG, quality 0.8, white under see-through
   parts; the longest side at most 480 px, or 2000 px for a news PDF's or
   video's preview since the mosaic, 13 Dec 2026), made in the ADMIN's browser
   when a file is uploaded, and saved next to the file, readable exactly
   when the file is:
     - a photo: its small copy (as since migration 6, made by prepareFile in
       newsFiles.ts; photoPreview below is only for "Crear vista previa" on
       photos uploaded before migration 6)
     - a PDF: its first page, drawn by pdf.js (src/lib/pdfPreview.ts, loaded
       only when it is needed, so clients never download it)
     - a video: a frame about 1 second in (the first frame for a video of
       1 second or less), drawn by the browser's own video player from the
       file already in the browser (a "blob:" address, allowed for videos
       in public/_headers since 13 Dec 2026)

   Making a preview never fails an upload: when it can't be made (a broken
   or password-protected PDF, a video the browser can't decode, a file that
   takes too long), the result is simply null and the file keeps today's
   tile.

   "Crear vista previa" for files uploaded earlier first downloads the file
   into the browser through its signed link (fetchFile), then makes the
   picture exactly the same way.

   The pure functions here are tested by tests/filePreview.test.ts, which
   Node runs directly; the others need a browser. */

import { fitSize, MAX_SIDE, THUMB_QUALITY, THUMB_SIDE, type FileKind } from './newsFiles.ts'

/** The longest side of a preview, in pixels (the photos' small copies'
    size, migration 6) */
export const PREVIEW_SIDE = THUMB_SIDE
/** The longest side of a news PDF's or video's preview (since the mosaic,
    DECISIONS.md, 13 Dec 2026): as big as a photo (MAX_SIDE), because it is
    the only picture of the file and fills the mosaic's large tiles, which
    are up to about 750 px wide (1,500 px on a sharp screen). Mis
    documentos keeps PREVIEW_SIDE. */
export const NEWS_PREVIEW_SIDE = MAX_SIDE
/** JPEG quality, 0 to 1 */
export const PREVIEW_QUALITY = THUMB_QUALITY
/** A preview that takes longer than this is given up (milliseconds) */
export const PREVIEW_TIMEOUT_MS = 20_000
/** Where the video frame is taken, in seconds */
export const FRAME_SECOND = 1

/** Shown quietly (a notice, not an error) when no preview could be made */
export const NO_PREVIEW = 'No se pudo crear la vista previa. El archivo se ve como hasta ahora.'

/** The moment of a video's preview frame: 1 second in, or the very first
    frame (0) for a video of 1 second or less, or when the browser doesn't
    know its length */
export function frameTime(duration: number): number {
  return Number.isFinite(duration) && duration > FRAME_SECOND ? FRAME_SECOND : 0
}

/** How much to scale a PDF page (its size in PDF points) so its longest
    side is `max` pixels (PREVIEW_SIDE unless given). A small page is made bigger too, so every
    preview has the same size. 1 for a page with no size. */
export function pdfScale(width: number, height: number, max: number = PREVIEW_SIDE): number {
  const longest = Math.max(width, height)
  return Number.isFinite(longest) && longest > 0 ? max / longest : 1
}

/** Can a preview be made for a file of this kind? (Every kind can: photos,
    PDFs and videos.) */
export function canPreview(kind: FileKind): boolean {
  return kind === 'image' || kind === 'pdf' || kind === 'video'
}

/* ---------- Browser only ---------- */

/** `work`, or null when it takes longer than `ms` or fails */
async function withTimeout<T>(work: Promise<T | null>, ms: number = PREVIEW_TIMEOUT_MS): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), ms) })
  try {
    return await Promise.race([work.catch(() => null), timeout])
  } finally {
    clearTimeout(timer)
  }
}

/** Draws `source` (width × height) as a JPEG preview: at most `side` px
    (480 unless given) on the longest side, on white. null when the browser
    can't. */
export async function drawPreview(
  source: CanvasImageSource, width: number, height: number, side: number = PREVIEW_SIDE,
): Promise<Blob | null> {
  if (!(width > 0 && height > 0)) return null
  const size = fitSize(width, height, side)
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = 'white'  // under see-through parts (JPEG has no transparency)
  ctx.fillRect(0, 0, size.width, size.height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, size.width, size.height)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', PREVIEW_QUALITY))
  return blob && blob.type === 'image/jpeg' ? blob : null
}

/** A PDF's first page (pdf.js, loaded only now), at most `side` px. null
    when it can't be made. */
export async function pdfPreview(file: Blob, side: number = PREVIEW_SIDE): Promise<Blob | null> {
  return withTimeout((async () => {
    const { renderFirstPage } = await import('./pdfPreview.ts')
    return renderFirstPage(await file.arrayBuffer(), side)
  })())
}

/** A video's frame about 1 second in (frameTime). The file is played,
    muted and hidden, from a "blob:" address that only this page can use,
    and that address is released again at the end. null when the browser
    can't decode the video (it then has no picture: width 0). At most
    `side` px. */
export async function videoPreview(file: Blob, side: number = PREVIEW_SIDE): Promise<Blob | null> {
  const url = URL.createObjectURL(file)
  const video = document.createElement('video')
  try {
    return await withTimeout(new Promise<Blob | null>((resolve) => {
      video.muted = true
      video.playsInline = true
      video.preload = 'auto'
      video.onerror = () => resolve(null)
      video.onloadedmetadata = () => {
        if (video.videoWidth === 0) { resolve(null); return }
        video.currentTime = frameTime(video.duration)
      }
      // After the jump to the frame (also to 0, where the browser still
      // reports "seeked")
      video.onseeked = () => {
        void drawPreview(video, video.videoWidth, video.videoHeight, side).then(resolve, () => resolve(null))
      }
      video.src = url
      video.load()
    }))
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}

/** A photo's small copy, upright and without hidden data (for photos
    uploaded before migration 6; new photos get theirs from prepareFile).
    null when it can't be made. */
export async function photoPreview(file: Blob): Promise<Blob | null> {
  return withTimeout((async () => {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    try {
      return await drawPreview(bitmap, bitmap.width, bitmap.height)
    } finally {
      bitmap.close()
    }
  })())
}

/** The preview of a file of this kind, or null. `side` is the longest side
    of a PDF's or a video's preview (480 unless given; NEWS_PREVIEW_SIDE for
    news). A photo's is always its 480 px small copy: the mosaic shows the
    photo itself where that would be too small. */
export function makePreview(kind: FileKind, file: Blob, side: number = PREVIEW_SIDE): Promise<Blob | null> {
  return kind === 'pdf' ? pdfPreview(file, side) : kind === 'video' ? videoPreview(file, side) : photoPreview(file)
}

/** Downloads a file into the browser through its signed link (for "Crear
    vista previa"). null when it can't be downloaded. */
export async function fetchFile(signedUrl: string): Promise<Blob | null> {
  try {
    const response = await fetch(signedUrl, { credentials: 'omit', cache: 'no-store' })
    return response.ok ? await response.blob() : null
  } catch {
    return null
  }
}

/** A picture as a "data:" address, to show it on the screen before it is
    uploaded (the site's security headers allow "data:" pictures, not
    "blob:" ones). null when it can't be read. */
export function dataUrlOf(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null)
    reader.onerror = () => resolve(null)
    reader.readAsDataURL(blob)
  })
}
