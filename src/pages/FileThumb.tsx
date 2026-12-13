import type { FileKind } from '../lib/newsFiles.ts'
import styles from './Admin.module.css'

/** A file's small picture in the admin files lists (a post's "Fotos y
    PDF", a client's "Documentos"): its preview (migration 12; a photo's
    small copy, a PDF's first page with a small "PDF" mark, a video's frame
    with a play mark), or its kind on a dark square when it has none (or
    its signed link couldn't be made). Decoration only: the file's kind and
    name are written next to it. */
export default function FileThumb({ kind, url, word }: {
  kind: FileKind
  /** The preview's signed link, or undefined */
  url: string | undefined
  /** The word for a file without a picture ("PDF", "Foto", "Vídeo") */
  word: string
}) {
  return (
    <span className={styles.fileThumb + (url ? '' : ' ' + styles.isWord)} aria-hidden="true">
      {url ? (
        <>
          <img className={styles.fileThumbImg} src={url} alt="" loading="lazy" decoding="async" />
          {kind === 'pdf' && <span className={styles.fileThumbMark}>PDF</span>}
          {kind === 'video' && <span className={styles.fileThumbMark + ' ' + styles.isPlay} />}
        </>
      ) : word}
    </span>
  )
}
