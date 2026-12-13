/* Deleting a Novedades post (DECISIONS.md, 13 Dec 2026, night, later:
   "Admins can delete a news post"), the steps a post's admin page
   (src/pages/AdminNovedad.tsx) follows:

     1. read every stored path of the post: each file's own path and its
        preview (thumb_path), and which bucket each one is in;
     2. delete the news_posts row. The database removes its
        news_attachments rows, its comments and the comments'
        notification events by itself ("on delete cascade");
     3. remove the stored files, one request per bucket.

   If step 1 or 2 fails, nothing else happens: the post stays as it was.
   If step 3 fails, the post is still gone; the files stay in storage,
   invisible to clients (the known limit of 18 Nov 2026), and the page
   says so quietly.

   The steps that talk to Supabase are handed in (DeleteSteps), so
   tests/deleteNews.test.ts can check the order with made-up steps,
   without a browser or a database. Everything here is plain TypeScript. */

import { BUCKET, storageRemovals, type Attachment } from './newsFiles.ts'
import type { StepResult } from './publishNews.ts'

/** What step 1 reads of each of the post's files */
export type StoredFile = Pick<Attachment, 'kind' | 'path' | 'thumb_path'>

export interface DeleteSteps {
  /** Every file row of the post (kind, path, thumb_path) */
  readFiles(postId: string): Promise<StepResult<StoredFile[]>>
  /** Deletes the news_posts row. An error when no row was deleted. */
  deleteRow(postId: string): Promise<StepResult<void>>
  /** Removes these paths from one bucket, in one request */
  removeFiles(bucket: string, paths: string[]): Promise<StepResult<void>>
}

export type DeleteOutcome =
  /** The post was not deleted: nothing changed */
  | { kind: 'not-deleted'; error: string }
  /** The post is gone. filesLeft: some stored files couldn't be removed. */
  | { kind: 'deleted'; filesLeft: boolean }

const STEP_FAILED = 'No se pudo eliminar la novedad. Inténtalo de nuevo.'

/** Every stored path of the post, grouped by bucket: news-files first
    (photos, PDFs and every preview), then news-videos. Only buckets that
    have something to remove. */
export function pathsByBucket(files: readonly StoredFile[]): { bucket: string; paths: string[] }[] {
  const byBucket = new Map<string, string[]>([[BUCKET, []]])
  for (const file of files) {
    for (const { bucket, paths } of storageRemovals(file)) {
      byBucket.set(bucket, [...(byBucket.get(bucket) ?? []), ...paths])
    }
  }
  return [...byBucket].filter(([, paths]) => paths.length > 0).map(([bucket, paths]) => ({ bucket, paths }))
}

/** Runs the three steps (see the top of this file) */
export async function deleteNewsPost(steps: DeleteSteps, postId: string): Promise<DeleteOutcome> {
  const failed = (error: string): DeleteOutcome => ({ kind: 'not-deleted', error })

  // 1. Every stored path, before the rows that hold them are gone
  let files: StepResult<StoredFile[]>
  try { files = await steps.readFiles(postId) } catch { return failed(STEP_FAILED) }
  if (!files.ok) return failed(files.error)

  // 2. The post's row (its file rows, comments and their notifications go with it)
  let row: StepResult<void>
  try { row = await steps.deleteRow(postId) } catch { return failed(STEP_FAILED) }
  if (!row.ok) return failed(row.error)

  // 3. The stored files, one request per bucket. A failure here doesn't
  //    bring the post back: every bucket is still tried.
  let filesLeft = false
  for (const { bucket, paths } of pathsByBucket(files.value)) {
    try {
      const removed = await steps.removeFiles(bucket, paths)
      if (!removed.ok) filesLeft = true
    } catch {
      filesLeft = true
    }
  }
  return { kind: 'deleted', filesLeft }
}

/** The question before deleting, with the counts (a part whose count is 0
    is left out; 1 is singular):
      "¿Eliminar «T»? Se borran también sus 3 archivos y sus 2 comentarios. No se puede deshacer."
      "¿Eliminar «T»? Se borra también su archivo. No se puede deshacer."
      "¿Eliminar «T»? No se puede deshacer."
    The title is put in as plain text by React, never as HTML. */
export function deleteQuestion(title: string, files: number, comments: number): string {
  const parts = [
    files === 1 ? 'su archivo' : files > 1 ? `sus ${files} archivos` : '',
    comments === 1 ? 'su comentario' : comments > 1 ? `sus ${comments} comentarios` : '',
  ].filter(Boolean)
  const also = parts.length === 0 ? ''
    : ` Se ${parts.length === 1 && (files === 1 || comments === 1) ? 'borra' : 'borran'} también ${parts.join(' y ')}.`
  return `¿Eliminar «${title}»?${also} No se puede deshacer.`
}

/** What /admin/novedades says after a post was deleted */
export const DELETED_NOTICE = 'Novedad eliminada.'
export const FILES_LEFT_NOTICE = 'La novedad se eliminó, pero algunos archivos no se pudieron borrar.'

/** The navigation state the post's page hands to /admin/novedades */
export interface DeletedNotice {
  deleted: true
  filesLeft: boolean
}
