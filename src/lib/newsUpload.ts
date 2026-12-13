/* Uploading one chosen file of the new-post screen
   (src/pages/AdminNewsComposer.tsx), with exactly today's rules for the
   files of a Novedades post (src/lib/newsFiles.ts, migrations 5, 6 and 9),
   the same steps as the "Fotos y PDF" page (AdminNewsFiles.tsx):

     - the file is checked and, for photos, shrunk and re-saved in the
       browser (prepareFile), with its small copy (480 px JPEG);
     - it goes to "<post id>/<uuid>.<ending>" (photos and PDFs in
       news-files, videos in news-videos); the file's own name is never in
       the path;
     - then a photo's small copy; if that fails, the photo is removed again;
     - or, for a PDF or a video, its preview (the first page, or a frame;
       migration 12, src/lib/previewUpload.ts). If no preview can be made
       or uploaded, the file is saved without one (it keeps today's tile);
     - then its news_attachments row; if that fails, the file (and the
       small copy or preview) are removed again, so no file is left without
       its row.

   Also the small preview a chosen file shows on the screen, made on the
   device (a photo, a PDF's first page, a video's frame). It is a "data:"
   picture, because the site's security headers (public/_headers) allow
   images from our site, "data:" and Supabase only, not the browser's
   "blob:" addresses. Browser only (canvas). */

import type { SupabaseClient } from '@supabase/supabase-js'
import { dataErrorMessage, NOT_ALLOWED } from './dataErrors.ts'
import {
  bucketOf, fileTypeOf, filePath, prepareFile, shortName, storageErrorMessage, storageRemovals, thumbPath,
  ATTACHMENT_COLUMNS, BUCKET, type Attachment,
} from './newsFiles.ts'
import { dataUrlOf, makePreview } from './filePreview.ts'
import { uploadNewsPreview } from './previewUpload.ts'
import type { StepResult } from './publishNews.ts'

/** Spanish message when the database refuses an attachment row */
function rowErrorMessage(error: unknown): string {
  if ((error as { code?: string } | null)?.code === NOT_ALLOWED) {
    return 'No tienes permiso para cambiar los archivos de las novedades.'
  }
  return dataErrorMessage(error)
}

/** Uploads `file` to the post and adds its row at `sortOrder`. Gives the
    row's id, or a Spanish message (nothing is left behind then). A photo's
    description is optional (its alt text; empty = "Foto de la novedad
    «<título>»"). */
export async function uploadNewsFile(
  db: SupabaseClient, postId: string, file: File, description: string, sortOrder: number,
): Promise<StepResult<string>> {
  try {
    const prepared = await prepareFile(file)
    if (!prepared.ok) return { ok: false, error: prepared.error }
    const ready = prepared.file
    const path = filePath(postId, ready.ext)
    const bucket = bucketOf(ready.kind)

    const upload = await db.storage.from(bucket).upload(path, ready.blob, {
      contentType: ready.contentType,
      upsert: false,
      cacheControl: '3600',
    })
    if (upload.error) return { ok: false, error: storageErrorMessage(upload.error, ready.kind) }

    let thumb: string | null = null
    if (ready.thumb) {
      thumb = thumbPath(postId)
      const small = await db.storage.from(BUCKET).upload(thumb, ready.thumb, {
        contentType: 'image/jpeg',
        upsert: false,
        cacheControl: '3600',
      }).catch((err: unknown) => ({ error: err }))
      if (small.error) {
        await db.storage.from(BUCKET).remove([path]).catch(() => undefined)
        return { ok: false, error: storageErrorMessage(small.error) }
      }
    } else {
      // A PDF's or a video's preview (null when it can't be made)
      thumb = await uploadNewsPreview(db, postId, ready.kind, ready.blob)
    }
    const uploaded = storageRemovals({ kind: ready.kind, path, thumb_path: thumb })

    const row = {
      post_id: postId,
      kind: ready.kind,
      path,
      file_name: shortName(file.name,
        ready.kind === 'pdf' ? 'documento.pdf' : ready.kind === 'video' ? 'video.' + ready.ext : 'foto.' + ready.ext),
      description: ready.kind === 'image' ? description.trim() || null : null,
      thumb_path: thumb,
      sort_order: sortOrder,
    }
    const { data, error } = await db
      .from('news_attachments').insert(row).select(ATTACHMENT_COLUMNS).maybeSingle<Attachment>()
    if (error || !data) {
      for (const part of uploaded) await db.storage.from(part.bucket).remove(part.paths).catch(() => undefined)
      return { ok: false, error: error ? rowErrorMessage(error) : 'No se guardó el archivo. Inténtalo de nuevo.' }
    }
    return { ok: true, value: data.id }
  } catch (err) {
    return { ok: false, error: storageErrorMessage(err, fileTypeOf(file)?.kind) }
  }
}

/** Removes a file that is already in (on the new-post screen, after a
    failure): first its row, then the file and a photo's small copy. Once
    the row is gone, clients could never see the file anyway. */
export async function removeNewsFile(db: SupabaseClient, attachmentId: string): Promise<StepResult<void>> {
  try {
    const { data, error } = await db.from('news_attachments').delete().eq('id', attachmentId)
      .select('kind, path, thumb_path').maybeSingle<Pick<Attachment, 'kind' | 'path' | 'thumb_path'>>()
    if (error) return { ok: false, error: rowErrorMessage(error) }
    if (data) {
      // The file in its bucket, and its preview in news-files
      for (const part of storageRemovals(data)) {
        await db.storage.from(part.bucket).remove(part.paths).catch(() => undefined)
      }
    }
    return { ok: true, value: undefined }
  } catch (err) {
    return { ok: false, error: rowErrorMessage(err) }
  }
}

/** The longest side of a tile's preview, in pixels (tiles are about 150 px
    wide; twice that for sharp screens) */
const PREVIEW_SIDE = 320

/** A small preview of a chosen PDF (its first page) or video (a frame),
    as a "data:" picture made on the device by the same steps as the
    uploaded preview. null when it can't be made (the tile then shows
    "PDF" or "Vídeo" and says "Sin vista previa"). Nothing is sent
    anywhere. */
export async function filePreview(file: File): Promise<string | null> {
  const kind = fileTypeOf(file)?.kind
  if (kind !== 'pdf' && kind !== 'video') return null
  const picture = await makePreview(kind, file)
  return picture ? dataUrlOf(picture) : null
}

/** A small preview of a chosen photo, as a "data:" picture made on the
    device, upright and without hidden data. null when the browser can't
    read it (the tile then shows "Foto"). Nothing is sent anywhere. */
export async function photoPreview(file: File): Promise<string | null> {
  if (fileTypeOf(file)?.kind !== 'image') return null
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    try {
      const scale = Math.min(1, PREVIEW_SIDE / Math.max(bitmap.width, bitmap.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      const ctx = canvas.getContext('2d')
      if (!ctx) return null
      ctx.fillStyle = 'white'  // under see-through parts of a PNG (JPEG has none)
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      return canvas.toDataURL('image/jpeg', 0.8)
    } finally {
      bitmap.close()
    }
  } catch {
    return null
  }
}
