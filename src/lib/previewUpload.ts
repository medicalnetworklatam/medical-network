/* Saving previews (migration 12), the steps the admin pages share:
     - a post's "Fotos y PDF" page (AdminNewsFiles.tsx) and the new-post
       screen (newsUpload.ts): previews of PDFs and videos in news-files
     - a client's "Documentos" (AdminDocumentos.tsx): a PDF's first page in
       client-files
   and "Crear vista previa" for a file uploaded earlier, on both pages.

   A preview never stops an upload: every step here gives null (or a quiet
   Spanish notice) instead of an error, and leaves nothing behind. The
   pictures themselves are made by src/lib/filePreview.ts. Browser only. */

import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchFile, makePreview, NEWS_PREVIEW_SIDE } from './filePreview.ts'
import { bucketOf, thumbPath, ATTACHMENT_COLUMNS, BUCKET, LINK_SECONDS, type Attachment, type FileKind } from './newsFiles.ts'
import {
  documentPreviewPath, BUCKET as DOCUMENTS_BUCKET, DOCUMENT_COLUMNS, type ClientDocument,
} from './clientFiles.ts'

const JPEG = 'image/jpeg'

/** Uploads a ready preview picture to `bucket` at `path`. true when it is in. */
async function uploadPicture(db: SupabaseClient, bucket: string, path: string, picture: Blob): Promise<boolean> {
  try {
    const { error } = await db.storage.from(bucket).upload(path, picture, {
      contentType: JPEG,
      upsert: false,
      cacheControl: '3600',
    })
    return !error
  } catch {
    return false
  }
}

/** Removes pictures again, quietly (used when their row couldn't be saved) */
export async function removeQuietly(db: SupabaseClient, bucket: string, paths: string[]): Promise<void> {
  if (paths.length === 0) return
  await db.storage.from(bucket).remove(paths).catch(() => undefined)
}

/** For a new PDF or video of a post: makes its preview from the chosen
    file and uploads it to news-files (at most 2000 px, NEWS_PREVIEW_SIDE,
    so the Novedades mosaic's large tiles stay sharp). Its path, or null
    when no preview could be made or uploaded (the file is uploaded
    anyway). */
export async function uploadNewsPreview(db: SupabaseClient, postId: string, kind: FileKind, file: Blob): Promise<string | null> {
  if (kind !== 'pdf' && kind !== 'video') return null
  const picture = await makePreview(kind, file, NEWS_PREVIEW_SIDE)
  if (!picture) return null
  const path = thumbPath(postId)
  return (await uploadPicture(db, BUCKET, path, picture)) ? path : null
}

/** For a new document of a client: makes its first page's preview and
    uploads it to client-files. Its path, or null. */
export async function uploadDocumentPreview(db: SupabaseClient, clientId: string, file: Blob): Promise<string | null> {
  const picture = await makePreview('pdf', file)
  if (!picture) return null
  const path = documentPreviewPath(clientId)
  return (await uploadPicture(db, DOCUMENTS_BUCKET, path, picture)) ? path : null
}

/** Downloads a stored file into the browser through a signed link (valid
    1 hour), so its picture never depends on another site's rules. */
async function download(db: SupabaseClient, bucket: string, path: string): Promise<Blob | null> {
  try {
    const { data, error } = await db.storage.from(bucket).createSignedUrl(path, LINK_SECONDS)
    if (error || !data?.signedUrl) return null
    return await fetchFile(data.signedUrl)
  } catch {
    return null
  }
}

/** "Crear vista previa" for a post's file uploaded earlier: download it,
    make the picture exactly as for a new upload, upload it, then save its
    path in the row (only while the row still has none: thumb_path is set
    once). The updated row, or null when anything failed (then nothing is
    left behind). */
export async function createNewsPreview(db: SupabaseClient, file: Attachment): Promise<Attachment | null> {
  const original = await download(db, bucketOf(file.kind), file.path)
  if (!original) return null
  const picture = await makePreview(file.kind, original, NEWS_PREVIEW_SIDE)
  if (!picture) return null
  const path = thumbPath(file.post_id)
  if (!(await uploadPicture(db, BUCKET, path, picture))) return null
  try {
    const { data, error } = await db.from('news_attachments')
      .update({ thumb_path: path }).eq('id', file.id).is('thumb_path', null)
      .select(ATTACHMENT_COLUMNS).maybeSingle<Attachment>()
    if (error || !data) { await removeQuietly(db, BUCKET, [path]); return null }
    return data
  } catch {
    await removeQuietly(db, BUCKET, [path])
    return null
  }
}

/** "Crear vista previa" for a client's document uploaded earlier: the same
    steps, in client-files. The updated row, or null. */
export async function createDocumentPreview(db: SupabaseClient, doc: ClientDocument): Promise<ClientDocument | null> {
  const original = await download(db, DOCUMENTS_BUCKET, doc.path)
  if (!original) return null
  const picture = await makePreview('pdf', original)
  if (!picture) return null
  const path = documentPreviewPath(doc.user_id)
  if (!(await uploadPicture(db, DOCUMENTS_BUCKET, path, picture))) return null
  try {
    const { data, error } = await db.from('client_documents')
      .update({ thumb_path: path }).eq('id', doc.id).is('thumb_path', null)
      .select(DOCUMENT_COLUMNS).maybeSingle<ClientDocument>()
    if (error || !data) { await removeQuietly(db, DOCUMENTS_BUCKET, [path]); return null }
    return data
  } catch {
    await removeQuietly(db, DOCUMENTS_BUCKET, [path])
    return null
  }
}

/** Signed links (valid 1 hour) for previews in one bucket, by path, in ONE
    request. Missing entries: the page shows the file without a picture. */
export async function previewLinks(db: SupabaseClient, bucket: string, paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {}
  try {
    const { data, error } = await db.storage.from(bucket).createSignedUrls(paths, LINK_SECONDS)
    if (error || !data) return {}
    const links: Record<string, string> = {}
    for (const item of data) {
      if (item.path && item.signedUrl && !item.error) links[item.path] = item.signedUrl
    }
    return links
  } catch {
    return {}
  }
}
