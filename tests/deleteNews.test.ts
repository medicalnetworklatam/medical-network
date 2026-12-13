/* Tests for deleting a Novedades post (src/lib/deleteNews.ts;
   DECISIONS.md, 13 Dec 2026, night, later): the order (paths read first,
   then the row, then the files), the paths per bucket, each failure, and
   the question's wording.

   Run with:  npm test
   It needs no database and no internet: the steps below are made up here
   and only write down what was asked of them.
   It ends with "ALL DELETE TESTS PASSED", or lists what failed.

   Node.js 22 runs this TypeScript file directly. */

import {
  deleteNewsPost, deleteQuestion, pathsByBucket,
  type DeleteSteps, type StoredFile,
} from '../src/lib/deleteNews.ts'

let passed = 0
const failures: string[] = []

function same(name: string, actual: unknown, expected: unknown): void {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)]
  if (a === e) passed++
  else failures.push(`${name}\n    expected ${e}\n    got      ${a}`)
}

const P = 'post-1'
const FILES: StoredFile[] = [
  { kind: 'image', path: 'post-1/a.jpg', thumb_path: 'post-1/a-small.jpg' },
  { kind: 'image', path: 'post-1/b.png', thumb_path: null },
  { kind: 'pdf', path: 'post-1/c.pdf', thumb_path: 'post-1/c-page.jpg' },
  { kind: 'video', path: 'post-1/d.mp4', thumb_path: 'post-1/d-frame.jpg' },
  { kind: 'video', path: 'post-1/e.mov', thumb_path: null },
]

/** Made-up steps: they write down every call, in order, and fail where told */
function fakeSteps(
  files: StoredFile[],
  fail: { read?: boolean; row?: boolean; buckets?: string[]; throwAt?: 'read' | 'row' | 'remove' } = {},
) {
  const log: string[] = []
  const steps: DeleteSteps = {
    async readFiles(postId) {
      log.push('read ' + postId)
      if (fail.throwAt === 'read') throw new Error('red')
      return fail.read ? { ok: false, error: 'sin conexión' } : { ok: true, value: files }
    },
    async deleteRow(postId) {
      log.push('delete row ' + postId)
      if (fail.throwAt === 'row') throw new Error('red')
      return fail.row ? { ok: false, error: 'No tienes permiso.' } : { ok: true, value: undefined }
    },
    async removeFiles(bucket, paths) {
      log.push(`remove ${bucket}: ${paths.join(',')}`)
      if (fail.throwAt === 'remove') throw new Error('red')
      return fail.buckets?.includes(bucket) ? { ok: false, error: 'falló' } : { ok: true, value: undefined }
    },
  }
  return { steps, log }
}

/* ---------- Paths per bucket ---------- */

same('paths: every file and preview, news-files first, then news-videos', pathsByBucket(FILES), [
  { bucket: 'news-files', paths: ['post-1/a.jpg', 'post-1/a-small.jpg', 'post-1/b.png', 'post-1/c.pdf', 'post-1/c-page.jpg', 'post-1/d-frame.jpg'] },
  { bucket: 'news-videos', paths: ['post-1/d.mp4', 'post-1/e.mov'] },
])
same('paths: no files, no requests', pathsByBucket([]), [])
same('paths: only a video without preview: only news-videos',
  pathsByBucket([{ kind: 'video', path: 'p/v.mp4', thumb_path: null }]),
  [{ bucket: 'news-videos', paths: ['p/v.mp4'] }])
same('paths: only photos: only news-files',
  pathsByBucket([{ kind: 'image', path: 'p/a.jpg', thumb_path: null }]),
  [{ bucket: 'news-files', paths: ['p/a.jpg'] }])

/* ---------- The order ---------- */

{
  const { steps, log } = fakeSteps(FILES)
  const outcome = await deleteNewsPost(steps, P)
  same('all good: deleted, no files left', outcome, { kind: 'deleted', filesLeft: false })
  same('all good: read paths, then the row, then one request per bucket', log, [
    'read post-1',
    'delete row post-1',
    'remove news-files: post-1/a.jpg,post-1/a-small.jpg,post-1/b.png,post-1/c.pdf,post-1/c-page.jpg,post-1/d-frame.jpg',
    'remove news-videos: post-1/d.mp4,post-1/e.mov',
  ])
}
{
  const { steps, log } = fakeSteps([])
  same('no files: deleted', await deleteNewsPost(steps, P), { kind: 'deleted', filesLeft: false })
  same('no files: no storage request', log, ['read post-1', 'delete row post-1'])
}

/* ---------- Each failure ---------- */

{
  const { steps, log } = fakeSteps(FILES, { read: true })
  same('reading the paths fails: not deleted, with its error', await deleteNewsPost(steps, P),
    { kind: 'not-deleted', error: 'sin conexión' })
  same('reading the paths fails: nothing else happens', log, ['read post-1'])
}
{
  const { steps, log } = fakeSteps(FILES, { throwAt: 'read' })
  same('reading the paths throws: not deleted, Spanish message', await deleteNewsPost(steps, P),
    { kind: 'not-deleted', error: 'No se pudo eliminar la novedad. Inténtalo de nuevo.' })
  same('reading the paths throws: nothing else happens', log, ['read post-1'])
}
{
  const { steps, log } = fakeSteps(FILES, { row: true })
  same('row delete fails: not deleted, with its error', await deleteNewsPost(steps, P),
    { kind: 'not-deleted', error: 'No tienes permiso.' })
  same('row delete fails: no file is removed', log, ['read post-1', 'delete row post-1'])
}
{
  const { steps, log } = fakeSteps(FILES, { throwAt: 'row' })
  same('row delete throws: not deleted', (await deleteNewsPost(steps, P)).kind, 'not-deleted')
  same('row delete throws: no file is removed', log, ['read post-1', 'delete row post-1'])
}
{
  const { steps, log } = fakeSteps(FILES, { buckets: ['news-files'] })
  same('news-files removal fails: still deleted, files left', await deleteNewsPost(steps, P),
    { kind: 'deleted', filesLeft: true })
  same('news-files removal fails: news-videos is still tried', log.length, 4)
}
{
  const { steps } = fakeSteps(FILES, { buckets: ['news-videos'] })
  same('news-videos removal fails: still deleted, files left', await deleteNewsPost(steps, P),
    { kind: 'deleted', filesLeft: true })
}
{
  const { steps, log } = fakeSteps(FILES, { throwAt: 'remove' })
  same('removal throws: still deleted, files left', await deleteNewsPost(steps, P),
    { kind: 'deleted', filesLeft: true })
  same('removal throws: both buckets are tried', log.length, 4)
}

/* ---------- The question ---------- */

same('question: both counts', deleteQuestion('Webinar', 3, 2),
  '¿Eliminar «Webinar»? Se borran también sus 3 archivos y sus 2 comentarios. No se puede deshacer.')
same('question: one file, one comment', deleteQuestion('Webinar', 1, 1),
  '¿Eliminar «Webinar»? Se borran también su archivo y su comentario. No se puede deshacer.')
same('question: one file only', deleteQuestion('Webinar', 1, 0),
  '¿Eliminar «Webinar»? Se borra también su archivo. No se puede deshacer.')
same('question: comments only', deleteQuestion('Webinar', 0, 4),
  '¿Eliminar «Webinar»? Se borran también sus 4 comentarios. No se puede deshacer.')
same('question: one comment only', deleteQuestion('Webinar', 0, 1),
  '¿Eliminar «Webinar»? Se borra también su comentario. No se puede deshacer.')
same('question: several files only', deleteQuestion('Webinar', 5, 0),
  '¿Eliminar «Webinar»? Se borran también sus 5 archivos. No se puede deshacer.')
same('question: nothing else', deleteQuestion('Webinar', 0, 0),
  '¿Eliminar «Webinar»? No se puede deshacer.')

if (failures.length > 0) {
  console.error(`${failures.length} DELETE TEST(S) FAILED:\n` + failures.map((f) => '  - ' + f).join('\n'))
  process.exit(1)
}
console.log(`ALL DELETE TESTS PASSED (${passed} checks)`)
