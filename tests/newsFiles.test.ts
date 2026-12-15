/* Tests for photos and PDFs in Novedades posts (src/lib/newsFiles.ts):
   which file types are accepted, the size a photo is shrunk to, how long
   file names are shortened, the storage path, the alt text, the order of
   a post's files and the Spanish upload errors. Since migration 6 also the
   photos' small copies (size and path), which files are deleted with a
   photo, and the tiles and screen-reader summary of the Novedades list.
   Since migration 9 also videos (MP4, MOV): their types, their bucket,
   their tile, how they are counted and their upload messages.
   Since migration 12 also the previews of PDFs and videos: their path,
   which tile shows which picture, which files still need "Crear vista
   previa", and which files are deleted from which bucket.

   Run with:  npm test
   It needs no database, no internet and no browser (shrinking the photo
   itself happens on a canvas, which only a browser has). It ends with
   "ALL FILE TESTS PASSED", or lists what failed.

   Node.js 22 runs this TypeScript file directly. */

import {
  altText, bucketOf, filePath, filesCount, filesSummary, fileTypeError, fileTypeOf, fitSize, looksLikePdf, moveItem,
  nextSortOrder, orderChanges, previewTiles, shortName, sortAttachments, storageErrorMessage, storageRemovals, thumbPath,
  thumbSize, tilePictures, typeOf, needsPreview, videoLabel,
  downloadUrl, fileRuns,
  ACCEPT, HEIC, MAX_NAME, MAX_VIDEO_BYTES, THUMB_SIDE, WRONG_TYPE,
} from '../src/lib/newsFiles.ts'
import { NO_CONNECTION } from '../src/lib/dataErrors.ts'

let passed = 0
const failures: string[] = []

function check(name: string, got: unknown, want: unknown): void {
  const [a, e] = [JSON.stringify(got), JSON.stringify(want)]
  if (a === e) passed++
  else failures.push(`${name}\n    expected ${e}\n    got      ${a}`)
}

/* ---------- File types ---------- */
check('JPEG', typeOf('image/jpeg'), { kind: 'image', ext: 'jpg' })
check('PNG', typeOf('image/png'), { kind: 'image', ext: 'png' })
check('WebP', typeOf('image/webp'), { kind: 'image', ext: 'webp' })
check('PDF', typeOf('application/pdf'), { kind: 'pdf', ext: 'pdf' })
check('SVG refused', typeOf('image/svg+xml'), null)
check('HTML refused', typeOf('text/html'), null)
check('HEIC refused', typeOf('image/heic'), null)
check('GIF refused', typeOf('image/gif'), null)
check('Word refused', typeOf('application/msword'), null)
check('no type refused', typeOf(''), null)
check('not fooled by built-in names', typeOf('toString'), null)
check('accepted type: no message', fileTypeError({ type: 'application/pdf', name: 'a.pdf' }), '')
check('HEIC by type', fileTypeError({ type: 'image/heic', name: 'IMG_0001.HEIC' }), HEIC)
check('HEIC by name only', fileTypeError({ type: '', name: 'IMG_0001.heic' }), HEIC)
check('HEIF', fileTypeError({ type: 'image/heif', name: 'x' }), HEIC)
check('SVG message', fileTypeError({ type: 'image/svg+xml', name: 'logo.svg' }), WRONG_TYPE)

/* ---------- Videos (migration 9) ---------- */
check('MP4', typeOf('video/mp4'), { kind: 'video', ext: 'mp4' })
check('MOV', typeOf('video/quicktime'), { kind: 'video', ext: 'mov' })
check('WebM refused', typeOf('video/webm'), null)
check('AVI refused', typeOf('video/x-msvideo'), null)
check('MP4 with its type', fileTypeOf({ type: 'video/mp4', name: 'clase.mp4' }),
  { kind: 'video', ext: 'mp4', contentType: 'video/mp4' })
check('MOV with its type', fileTypeOf({ type: 'video/quicktime', name: 'IMG_0001.MOV' }),
  { kind: 'video', ext: 'mov', contentType: 'video/quicktime' })
check('MOV without a type: by its ending, type sent explicitly', fileTypeOf({ type: '', name: 'IMG_0001.MOV' }),
  { kind: 'video', ext: 'mov', contentType: 'video/quicktime' })
check('MP4 without a type: by its ending', fileTypeOf({ type: '', name: 'clase.mp4' }),
  { kind: 'video', ext: 'mp4', contentType: 'video/mp4' })
check('a photo is still a photo', fileTypeOf({ type: 'image/jpeg', name: 'a.jpg' }),
  { kind: 'image', ext: 'jpg', contentType: 'image/jpeg' })
check('no type, no video ending: refused', fileTypeOf({ type: '', name: 'clase.avi' }), null)
check('no type, PDF ending: refused (a PDF must say it is one)', fileTypeOf({ type: '', name: 'a.pdf' }), null)
check('a wrong type is not saved by its ending', fileTypeOf({ type: 'text/html', name: 'trampa.mp4' }), null)
check('no type, no ending: refused', fileTypeOf({ type: '', name: 'video' }), null)
check('accepted video: no message', fileTypeError({ type: '', name: 'IMG_0001.mov' }), '')
check('WebM message', fileTypeError({ type: 'video/webm', name: 'a.webm' }), WRONG_TYPE)
check('the picker offers the video endings too', ACCEPT.split(',').includes('.mov') && ACCEPT.split(',').includes('video/mp4'), true)
check('videos go to news-videos', bucketOf('video'), 'news-videos')
check('photos go to news-files', bucketOf('image'), 'news-files')
check('PDFs go to news-files', bucketOf('pdf'), 'news-files')
check('the video limit is 50 MB (52428800 bytes, like the bucket)', MAX_VIDEO_BYTES, 52428800)
check('a video\'s name for screen readers', videoLabel('Webinar'), 'Vídeo de la novedad «Webinar»')
check('a video path has no file name in it', /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.mov$/.test(filePath('11111111-1111-4111-8111-111111111111', 'mov')), true)
check('removing a video without a preview deletes only the video',
  storageRemovals({ kind: 'video', path: 'p/v.mp4', thumb_path: null }), [{ bucket: 'news-videos', paths: ['p/v.mp4'] }])

/* ---------- Photo size: longest side at most 2000 px, never bigger ---------- */
check('landscape photo', fitSize(4032, 3024), { width: 2000, height: 1500 })
check('portrait photo', fitSize(3024, 4032), { width: 1500, height: 2000 })
check('square photo', fitSize(5000, 5000), { width: 2000, height: 2000 })
check('small photo stays as it is', fitSize(800, 600), { width: 800, height: 600 })
check('exactly 2000 stays', fitSize(2000, 1000), { width: 2000, height: 1000 })
check('very thin photo keeps at least 1 px', fitSize(10000, 2), { width: 2000, height: 1 })

/* ---------- File names: at most 200 characters, ending kept ---------- */
const long = 'a'.repeat(300) + '.pdf'
check('long PDF name: 200 characters', Array.from(shortName(long, 'x')).length, MAX_NAME)
check('long PDF name keeps ".pdf"', shortName(long, 'x').endsWith('.pdf'), true)
check('long PDF name keeps its start', shortName(long, 'x').startsWith('aaaa'), true)
check('emoji count as one character', Array.from(shortName('😀'.repeat(250) + '.pdf', 'x')).length, MAX_NAME)
check('an emoji is never cut in half', shortName('😀'.repeat(250) + '.pdf', 'x').endsWith('😀.pdf'), true)
check('short name unchanged', shortName('Requisitos Approbation.pdf', 'x'), 'Requisitos Approbation.pdf')
check('spaces at both ends removed', shortName('  informe.pdf  ', 'x'), 'informe.pdf')
check('empty name gets the fallback', shortName('   ', 'documento.pdf'), 'documento.pdf')
check('exactly 200 unchanged', shortName('b'.repeat(196) + '.pdf', 'x'), 'b'.repeat(196) + '.pdf')
check('long name without an ending is cut', shortName('c'.repeat(250), 'x'), 'c'.repeat(200))
check('no space left before the ending', shortName('d'.repeat(195) + '     ' + 'e'.repeat(20) + '.pdf', 'x'),
  'd'.repeat(195) + '.pdf')

/* ---------- PDF signature ---------- */
const bytes = (s: string) => new Uint8Array([...s].map((c) => c.charCodeAt(0)))
check('real PDF start', looksLikePdf(bytes('%PDF-')), true)
check('HTML pretending to be a PDF', looksLikePdf(bytes('<html')), false)
check('too short', looksLikePdf(bytes('%PD')), false)

/* ---------- Path: <post id>/<uuid>.<ending>, never the file's own name ---------- */
const post = '0b7c4f0e-8a51-4c43-9b0e-3f1d2a6b9c10'
check('path with a given uuid', filePath(post, 'pdf', 'A1B2C3D4-0000-4000-8000-000000000000'),
  post + '/a1b2c3d4-0000-4000-8000-000000000000.pdf')
const UUID_PATH = /^[0-9a-f-]{36}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/
check('path with a random uuid matches the database rule', UUID_PATH.test(filePath(post, 'jpg')), true)
check('two paths are never the same', filePath(post, 'jpg') === filePath(post, 'jpg'), false)

/* ---------- Small copies of photos (migration 6) ---------- */
check('small copy side is 480 px', THUMB_SIDE, 480)
check('small copy of a landscape photo', thumbSize(4032, 3024), { width: 480, height: 360 })
check('small copy of a portrait photo', thumbSize(3024, 4032), { width: 360, height: 480 })
check('small copy of a square photo', thumbSize(2000, 2000), { width: 480, height: 480 })
check('small copy of an already shrunk photo', thumbSize(2000, 1500), { width: 480, height: 360 })
check('small photo is never made bigger', thumbSize(300, 200), { width: 300, height: 200 })
check('exactly 480 stays', thumbSize(480, 100), { width: 480, height: 100 })
check('very thin photo keeps at least 1 px', thumbSize(10000, 3), { width: 480, height: 1 })
check('small copy path with a given uuid', thumbPath(post, 'A1B2C3D4-0000-4000-8000-000000000000'),
  post + '/a1b2c3d4-0000-4000-8000-000000000000.jpg')
check('small copy path matches the database rule (lowercase .jpg, post folder)', UUID_PATH.test(thumbPath(post)), true)
check('small copy is in the post\'s folder', thumbPath(post).split('/')[0], post)
check('small copy is always a .jpg', thumbPath(post).endsWith('.jpg'), true)
{
  const photo = filePath(post, 'jpg')
  check('small copy is never the photo\'s own path', thumbPath(post) === photo, false)
}
check('removing a photo with a small copy deletes both files, in one request',
  storageRemovals({ kind: 'image', path: post + '/p.jpg', thumb_path: post + '/t.jpg' }),
  [{ bucket: 'news-files', paths: [post + '/p.jpg', post + '/t.jpg'] }])
check('removing an old photo deletes only the photo (no empty entry)',
  storageRemovals({ kind: 'image', path: post + '/p.jpg', thumb_path: null }), [{ bucket: 'news-files', paths: [post + '/p.jpg'] }])
check('removing an old PDF deletes only the PDF',
  storageRemovals({ kind: 'pdf', path: post + '/d.pdf', thumb_path: null }), [{ bucket: 'news-files', paths: [post + '/d.pdf'] }])

/* ---------- Previews of PDFs and videos (migration 12) ---------- */
check('removing a PDF deletes the PDF and its first page, both in news-files',
  storageRemovals({ kind: 'pdf', path: post + '/d.pdf', thumb_path: post + '/t.jpg' }),
  [{ bucket: 'news-files', paths: [post + '/d.pdf', post + '/t.jpg'] }])
check('removing a video deletes the video (news-videos) AND its frame (news-files)',
  storageRemovals({ kind: 'video', path: post + '/v.mov', thumb_path: post + '/t.jpg' }),
  [{ bucket: 'news-videos', paths: [post + '/v.mov'] }, { bucket: 'news-files', paths: [post + '/t.jpg'] }])
check('a removal always names the preview when there is one (every kind)',
  (['image', 'pdf', 'video'] as const).every((kind) =>
    storageRemovals({ kind, path: post + '/f', thumb_path: post + '/t.jpg' }).flatMap((r) => r.paths).includes(post + '/t.jpg')), true)
check('a PDF\'s or a video\'s preview path follows the same database rule (post folder, lowercase .jpg)',
  UUID_PATH.test(thumbPath(post)) && thumbPath(post).startsWith(post + '/'), true)
check('a file without a preview offers "Crear vista previa"', needsPreview({ thumb_path: null }), true)
check('a file with a preview doesn\'t', needsPreview({ thumb_path: post + '/t.jpg' }), false)

/* ---------- The mosaic on the Novedades list ---------- */
const photo = (n: number) => ({ kind: 'image' as const, path: 'f' + n + '.jpg', thumb_path: 't' + n + '.jpg' })
const oldPhoto = { kind: 'image' as const, path: 'old.jpg', thumb_path: null }
const pdf = { kind: 'pdf' as const, path: 'd.pdf', thumb_path: null }
const many = (n: number) => Array.from({ length: n }, (_, i) => photo(i + 1))
const video = { kind: 'video' as const, path: 'v.mp4', thumb_path: null }
const big = (n: number) => ({ kind: 'photo' as const, thumb: 't' + n + '.jpg', full: 'f' + n + '.jpg', large: true })
const small = (n: number) => ({ ...big(n), large: false })
check('no files: no tiles, nothing more', previewTiles([]), { tiles: [], more: 0 })
check('1 file fills the block: a large tile', previewTiles([photo(1)]), { tiles: [big(1)], more: 0 })
check('1 old photo: a "Foto" tile (no small copy)', previewTiles([oldPhoto]).tiles,
  [{ kind: 'photo', thumb: null, full: 'old.jpg', large: true }])
check('1 PDF without a preview: a "PDF" tile', previewTiles([pdf]).tiles, [{ kind: 'pdf', path: null, large: true }])
check('1 video without a frame: a "Vídeo" tile', previewTiles([video]).tiles, [{ kind: 'video', path: null, large: true }])
check('2 files side by side: both large, in their order', previewTiles([pdf, photo(1)]).tiles,
  [{ kind: 'pdf', path: null, large: true }, big(1)])
check('3 files: the first large, the two others small', previewTiles([photo(1), photo(2), photo(3)]),
  { tiles: [big(1), small(2), small(3)], more: 0 })
check('3 files: no black "3" tile any more', previewTiles([pdf, oldPhoto, photo(1)]).tiles.length, 3)
check('4 files: the 2×2 grid, all small, no "+N"', previewTiles(many(4)),
  { tiles: [small(1), small(2), small(3), small(4)], more: 0 })
check('5 files: the first 4, "+1"', previewTiles(many(5)), { tiles: [small(1), small(2), small(3), small(4)], more: 1 })
check('6 files: "+2" (the files not shown, not the total)', previewTiles([photo(1), oldPhoto, pdf, video, photo(5), pdf]).more, 2)
check('10 files: "+6"', previewTiles(many(10)).more, 6)
check('5 files with a video: the first four in their order',
  previewTiles([video, pdf, photo(1), photo(2), photo(3)]).tiles.map((t) => t.kind), ['video', 'pdf', 'photo', 'photo'])
check('tiles per number of files: 0, 1, 2, 3, 4, 4, 4',
  [0, 1, 2, 3, 4, 5, 6].map((n) => previewTiles(many(n)).tiles.length), [0, 1, 2, 3, 4, 4, 4])
check('"+N" per number of files: 0 up to 4, then the rest',
  [0, 1, 2, 3, 4, 5, 6, 10].map((n) => previewTiles(many(n)).more), [0, 0, 0, 0, 0, 1, 2, 6])
check('large tiles per number of files: all with 1 or 2, the first of 3, none with 4 or more',
  [1, 2, 3, 4, 5].map((n) => previewTiles(many(n)).tiles.map((t) => t.large)),
  [[true], [true, true], [true, false, false], [false, false, false, false], [false, false, false, false]])
check('a photo\'s pictures: its small copy and the photo itself', tilePictures(big(1)), ['t1.jpg', 'f1.jpg'])
check('links asked for: at most 4 tiles\' pictures with 6 files',
  previewTiles(many(6)).tiles.flatMap(tilePictures), ['t1.jpg', 'f1.jpg', 't2.jpg', 'f2.jpg', 't3.jpg', 'f3.jpg', 't4.jpg', 'f4.jpg'])
check('an old photo shows a word, so no link is asked for it (not even the photo)',
  tilePictures(previewTiles([oldPhoto]).tiles[0]), [])

/* ---------- What screen readers hear instead of the mosaic ---------- */
check('no files: nothing', filesSummary([]), '')
check('in words: no files, no box', filesCount([]), '')
check('in words: 1 foto', filesCount([photo(1)]), '1 foto')
check('in words: 3 fotos y 1 PDF', filesCount([photo(1), pdf, photo(2), oldPhoto]), '3 fotos y 1 PDF')
check('in words: 2 PDF', filesCount([pdf, pdf]), '2 PDF')
check('in words: 1 vídeo', filesCount([video]), '1 vídeo')
check('in words: 2 vídeos', filesCount([video, video]), '2 vídeos')
check('in words: 1 foto y 1 vídeo', filesCount([video, photo(1)]), '1 foto y 1 vídeo')
check('in words: 3 fotos, 1 vídeo y 1 PDF', filesCount([photo(1), pdf, video, photo(2), oldPhoto]), '3 fotos, 1 vídeo y 1 PDF')
check('in words: 2 vídeos y 2 PDF', filesCount([pdf, video, pdf, video]), '2 vídeos y 2 PDF')
check('screen readers: a video', filesSummary([video, pdf]), 'Archivos: 1 vídeo y 1 PDF')
check('1 foto', filesSummary([photo(1)]), 'Archivos: 1 foto')
check('2 fotos', filesSummary([photo(1), oldPhoto]), 'Archivos: 2 fotos')
check('1 PDF', filesSummary([pdf]), 'Archivos: 1 PDF')
check('2 PDF (no plural s)', filesSummary([pdf, pdf]), 'Archivos: 2 PDF')
check('1 foto y 2 PDF', filesSummary([pdf, photo(1), pdf]), 'Archivos: 1 foto y 2 PDF')
check('3 fotos y 1 PDF', filesSummary([photo(1), pdf, photo(2), oldPhoto]), 'Archivos: 3 fotos y 1 PDF')
check('2 fotos y 1 PDF', filesSummary([photo(1), photo(2), pdf]), 'Archivos: 2 fotos y 1 PDF')

/* ---------- Alt text: never empty ---------- */
check('description is the alt text', altText('Edificio de la Ärztekammer', 'Plazos'), 'Edificio de la Ärztekammer')
check('no description', altText(null, 'Nuevos plazos'), 'Foto de la novedad «Nuevos plazos»')
check('only spaces', altText('   ', 'Nuevos plazos'), 'Foto de la novedad «Nuevos plazos»')

/* ---------- Order of a post's files ---------- */
const files = [
  { id: 'c', sort_order: 1, created_at: '2026-11-18T10:00:00Z' },
  { id: 'b', sort_order: 0, created_at: '2026-11-18T11:00:00Z' },
  { id: 'a', sort_order: 0, created_at: '2026-11-18T11:00:00Z' },
  { id: 'd', sort_order: 0, created_at: '2026-11-18T09:00:00Z' },
]
check('sorted by order, then oldest first, then id', sortAttachments(files).map((f) => f.id), ['d', 'a', 'b', 'c'])
check('next order after the last', nextSortOrder(files), 2)
check('next order of an empty post', nextSortOrder([]), 0)

const list = [
  { id: 'x', sort_order: 0 },
  { id: 'y', sort_order: 1 },
  { id: 'z', sort_order: 2 },
]
check('move down', moveItem(list, 0, 1).map((f) => f.id), ['y', 'x', 'z'])
check('move up', moveItem(list, 2, -1).map((f) => f.id), ['x', 'z', 'y'])
check('first can\'t move up', moveItem(list, 0, -1).map((f) => f.id), ['x', 'y', 'z'])
check('last can\'t move down', moveItem(list, 2, 1).map((f) => f.id), ['x', 'y', 'z'])
check('a move saves only the two files that swapped', orderChanges(moveItem(list, 1, 1)),
  [{ id: 'z', sort_order: 1 }, { id: 'y', sort_order: 2 }])
check('old gaps in the order are closed', orderChanges([{ id: 'p', sort_order: 0 }, { id: 'q', sort_order: 5 }]),
  [{ id: 'q', sort_order: 1 }])
check('nothing to save when nothing moved', orderChanges(list), [])

/* ---------- Spanish upload errors ---------- */
check('too big (status in the body)', storageErrorMessage({ status: 400, statusCode: '413' }), 'El archivo pesa más de 10 MB.')
check('too big (HTTP status)', storageErrorMessage({ status: 413 }), 'El archivo pesa más de 10 MB.')
check('wrong type, no kind (Mis documentos): the message as before',
  storageErrorMessage({ status: 400, statusCode: '415' }), 'Solo se pueden subir fotos (JPG, PNG o WebP) y archivos PDF.')
check('wrong type in Novedades: names videos too', storageErrorMessage({ status: 400, statusCode: '415' }, 'video'), WRONG_TYPE)
const pagedPdf = { kind: 'pdf' as const, thumb_path: 'p1.jpg' }
const framedVideo = { kind: 'video' as const, thumb_path: 'v1.jpg' }
check('1 PDF with its first page: a PDF tile with the picture', previewTiles([pagedPdf]).tiles,
  [{ kind: 'pdf', path: 'p1.jpg', large: true }])
check('1 video with its frame: a video tile with the picture', previewTiles([framedVideo]).tiles,
  [{ kind: 'video', path: 'v1.jpg', large: true }])
check('mixed: each tile keeps its own kind (so its own mark)', previewTiles([framedVideo, pagedPdf, oldPhoto, photo(1), pdf]),
  {
    tiles: [{ kind: 'video', path: 'v1.jpg', large: false }, { kind: 'pdf', path: 'p1.jpg', large: false },
      { kind: 'photo', thumb: null, full: 'old.jpg', large: false }, small(1)],
    more: 1,
  })
check('the pictures of each tile: photo and small copy, first page, frame; none for words',
  previewTiles([photo(1), pagedPdf, framedVideo, pdf]).tiles.map(tilePictures),
  [['t1.jpg', 'f1.jpg'], ['p1.jpg'], ['v1.jpg'], []])
check('no picture for an old photo, or a PDF or video without one',
  [{ kind: 'photo', thumb: null, full: 'x.jpg', large: true } as const, { kind: 'pdf', path: null, large: true } as const,
    { kind: 'video', path: null, large: false } as const].map(tilePictures), [[], [], []])
check('too big video', storageErrorMessage({ status: 413 }, 'video'), 'El vídeo pesa más de 50 MB.')
check('too big photo (with its kind)', storageErrorMessage({ status: 413 }, 'image'), 'El archivo pesa más de 10 MB.')
check('not allowed', storageErrorMessage({ status: 400, statusCode: '403' }).startsWith('No se permitió.'), true)
check('no connection', storageErrorMessage({ name: 'StorageUnknownError' }), NO_CONNECTION)
check('anything else', storageErrorMessage({ status: 500 }), 'Algo salió mal. Inténtalo de nuevo en unos minutos.')

/* ---------- The full post's PDF cards (15 Dec 2026, late night) ---------- */
const signed = 'https://x.supabase.co/storage/v1/object/sign/news-files/p/a.pdf?token=abc.def-ghi_jkl'
check('download: plain name', downloadUrl(signed, 'guia.pdf'), signed + '&download=guia.pdf')
check('download: spaces, accents and ü', downloadUrl(signed, 'Guía Approbation Thüringen.pdf'),
  signed + '&download=Gu%C3%ADa%20Approbation%20Th%C3%BCringen.pdf')
check('download: "&", "#", "+" and "="', downloadUrl(signed, 'A&B #2 + c=d.pdf'),
  signed + '&download=A%26B%20%232%20%2B%20c%3Dd.pdf')
check('download: decodes back to the real name',
  new URL(downloadUrl(signed, 'Ärztekammer & Co #1 (ñ).pdf')).searchParams.get('download'), 'Ärztekammer & Co #1 (ñ).pdf')
check('download: the token is kept', new URL(downloadUrl(signed, 'x y.pdf')).searchParams.get('token'), 'abc.def-ghi_jkl')
check('download: an old download parameter is replaced', downloadUrl(signed + '&download=', 'b.pdf'), signed + '&download=b.pdf')
check('download: a link without "?"', downloadUrl('https://x/y.pdf', 'b.pdf'), 'https://x/y.pdf?download=b.pdf')
check('download: a "#" part is dropped', downloadUrl(signed + '#page=2', 'b.pdf'), signed + '&download=b.pdf')

const f = (id: string, kind: 'image' | 'pdf' | 'video') => ({ id, kind })
check('runs: nothing', fileRuns([]), [])
check('runs: one PDF', fileRuns([f('a', 'pdf')]), [{ kind: 'pdfs', files: [f('a', 'pdf')] }])
check('runs: three PDFs share one row', fileRuns([f('a', 'pdf'), f('b', 'pdf'), f('c', 'pdf')]),
  [{ kind: 'pdfs', files: [f('a', 'pdf'), f('b', 'pdf'), f('c', 'pdf')] }])
check('runs: a photo, then a PDF', fileRuns([f('a', 'image'), f('b', 'pdf')]),
  [{ kind: 'one', file: f('a', 'image') }, { kind: 'pdfs', files: [f('b', 'pdf')] }])
check('runs: the order is kept, only neighbours share a row',
  fileRuns([f('a', 'pdf'), f('b', 'pdf'), f('c', 'video'), f('d', 'pdf'), f('e', 'image'), f('g', 'image')]),
  [{ kind: 'pdfs', files: [f('a', 'pdf'), f('b', 'pdf')] }, { kind: 'one', file: f('c', 'video') },
    { kind: 'pdfs', files: [f('d', 'pdf')] }, { kind: 'one', file: f('e', 'image') }, { kind: 'one', file: f('g', 'image') }])

/* =========================================================================== */

if (failures.length) {
  console.error(`${failures.length} FAILED, ${passed} passed\n`)
  for (const failure of failures) console.error('FAIL: ' + failure + '\n')
  process.exitCode = 1
} else {
  console.log(`ALL FILE TESTS PASSED (${passed} checks)`)
}
