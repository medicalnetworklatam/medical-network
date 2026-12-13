import { useEffect, useRef, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase.ts'
import { dataErrorMessage, NOT_ALLOWED } from '../lib/dataErrors.ts'
import { formatBerlinDateTime, utcToBerlin } from '../lib/berlinTime.ts'
import { STATES } from '../lib/adminData.ts'
import {
  altText, fileTypeError, fileTypeOf, ACCEPT, MAX_BYTES, MAX_FILES, MAX_NAME, MAX_VIDEO_BYTES, PDF_TOO_BIG,
  VIDEO_TOO_BIG, type FileKind,
} from '../lib/newsFiles.ts'
import {
  composerProblem, publishPost, scheduleMoment,
  type ChosenFile, type FileState, type PostFields, type PublishRun, type PublishSteps,
} from '../lib/publishNews.ts'
import { filePreview, photoPreview, removeNewsFile, uploadNewsFile } from '../lib/newsUpload.ts'
import admin from './Admin.module.css'
import styles from './AdminNewsComposer.module.css'

/** One chosen file on the screen, in the order of the tiles */
interface Item {
  key: string
  file: File
  name: string
  kind: FileKind
  /** A small preview made on the device ("data:"): a photo, a PDF's first
      page or a video's frame (migration 12); null while it is made, or
      when it can't be (the tile says "Foto", "PDF" or "Vídeo") */
  preview: string | null
  /** A PDF's or a video's preview couldn't be made: the tile says
      "Sin vista previa" (quietly; the file is uploaded anyway) */
  noPreview: boolean
  /** A photo's description (its alt text), optional */
  description: string
  state: FileState
}

/** What a run hands each upload: the file and its description as they were
    when "Publicar" was pressed */
interface Payload {
  file: File
  description: string
}

/** The Spanish word on a tile without a picture */
const KIND_WORD: Record<FileKind, string> = { image: 'Foto', pdf: 'PDF', video: 'Vídeo' }

/** What a chosen file can't be, checked as soon as it is chosen: a type
    the buckets don't take (HEIC has its own message), a PDF over 10 MB or
    a video over 50 MB. Photos over 10 MB are fine: they are shrunk. */
function chosenFileError(file: File): string {
  const typeError = fileTypeError(file)
  if (typeError) return typeError
  const kind = fileTypeOf(file)?.kind
  if (kind === 'video' && file.size > MAX_VIDEO_BYTES) return VIDEO_TOO_BIG
  if (kind === 'pdf' && file.size > MAX_BYTES) return PDF_TOO_BIG
  return ''
}

/** Spanish message when the database refuses the post */
function postErrorMessage(error: unknown): string {
  if ((error as { code?: string } | null)?.code === NOT_ALLOWED) {
    return 'No tienes permiso para publicar novedades.'
  }
  return dataErrorMessage(error)
}

/** The default "Programar" moment: tomorrow at 09:00 in Germany */
function tomorrowMorning(): { date: string; time: string } {
  return { date: utcToBerlin(Date.now() + 24 * 60 * 60 * 1000).date, time: '09:00' }
}

/** The steps of publishPost, with Supabase (src/lib/publishNews.ts) */
function supabaseSteps(db: NonNullable<typeof supabase>): PublishSteps<Payload> {
  return {
    async createHidden(fields) {
      try {
        const { data, error } = await db.from('news_posts').insert(fields).select('id').maybeSingle<{ id: string }>()
        if (error || !data) return { ok: false, error: error ? postErrorMessage(error) : 'No se guardó la novedad.' }
        return { ok: true, value: data.id }
      } catch (err) {
        return { ok: false, error: postErrorMessage(err) }
      }
    },
    upload: (postId, payload, sortOrder) => uploadNewsFile(db, postId, payload.file, payload.description, sortOrder),
    async setOrder(changes) {
      try {
        const results = await Promise.all(changes.map((c) =>
          db.from('news_attachments').update({ sort_order: c.sortOrder }).eq('id', c.attachmentId).select('id').maybeSingle()))
        const failed = results.find((r) => r.error || !r.data)
        if (failed) return { ok: false, error: failed.error ? dataErrorMessage(failed.error) : 'No se pudo guardar el orden de los archivos.' }
        return { ok: true, value: undefined }
      } catch (err) {
        return { ok: false, error: dataErrorMessage(err) }
      }
    },
    async makeVisible(postId, fields) {
      try {
        const { data, error } = await db.from('news_posts').update(fields).eq('id', postId).select('id').maybeSingle()
        if (error || !data) {
          return { ok: false, error: error ? postErrorMessage(error) : 'Puede que la novedad ya no exista: vuelve a «Novedades».' }
        }
        return { ok: true, value: undefined }
      } catch (err) {
        return { ok: false, error: postErrorMessage(err) }
      }
    },
  }
}

/** The new-post screen (/admin/novedades/nueva; DECISIONS.md, 13 Dec 2026,
    late night: "Publishing in one step"), like a social-media composer:
    "Para" and "Solo paquete completo" on top, the title and a large text
    box, the chosen files as a row of tiles (photos with a preview made on
    the device, PDFs and videos with their name), then "Fijar", "Programar"
    and one button, "Publicar".

    The post is saved hidden first, every file is uploaded with its row,
    and only then is it made visible (publishPost in publishNews.ts). If a
    file fails, the post stays hidden ("Oculta" in the admin list), the
    screen says which file failed and keeps everything, and the button
    becomes "Reintentar"; the failed file can be removed. No drafts.

    `onPublished(postId, scheduledAt)`: the post is visible (scheduledAt
    null) or scheduled. */
export default function AdminNewsComposer({ onPublished }: {
  onPublished: (postId: string, scheduledAt: string | null) => void
}) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [state, setState] = useState('')  // '' = all states
  const [paidOnly, setPaidOnly] = useState(true)
  const [pinned, setPinned] = useState(false)
  const [scheduled, setScheduled] = useState(false)
  const [when, setWhen] = useState(tomorrowMorning)
  const [items, setItems] = useState<Item[]>([])
  /* The hidden post, once saved (after a failure: "Reintentar" reuses it) */
  const [postId, setPostId] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  /* Removing a file that is already in (after a failure) */
  const [removing, setRemoving] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [invalid, setInvalid] = useState<'title' | 'schedule' | null>(null)
  const [status, setStatus] = useState('')
  const titleRef = useRef<HTMLInputElement>(null)
  const dateRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const stripRef = useRef<HTMLOListElement>(null)
  /* After a move or a removal: which tile button gets the focus back */
  const focusAfter = useRef<{ key: string; button: string } | 'add' | null>(null)
  const nextKey = useRef(0)
  /* The time the "Programar" line is checked against: kept fresh */
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  useEffect(() => {
    const target = focusAfter.current
    if (!target) return
    focusAfter.current = null
    if (target === 'add') { fileRef.current?.focus(); return }
    const tile = stripRef.current?.querySelector(`[data-key="${target.key}"]`)
    const wanted = tile?.querySelector<HTMLButtonElement>(`[data-button="${target.button}"]`)
    const button = wanted && !wanted.disabled ? wanted : tile?.querySelector<HTMLButtonElement>('[data-button]:not(:disabled)')
    button?.focus()
  }, [items])

  const busy = running || removing !== null || !supabase
  const failedCount = items.filter((i) => i.state.status === 'failed').length
  const retrying = postId !== null

  function edited() {
    setError('')
    setInvalid(null)
  }

  /* ---------- Choosing files ---------- */
  function choose(list: FileList | null) {
    const chosen = Array.from(list ?? [])
    if (fileRef.current) fileRef.current.value = ''  // the same file can be chosen again
    if (chosen.length === 0) return
    const refused: string[] = []
    const added: Item[] = []
    for (const file of chosen) {
      const problem = chosenFileError(file)
      if (problem) { refused.push(`«${file.name}»: ${problem}`); continue }
      if (items.length + added.length >= MAX_FILES) {
        refused.push(`«${file.name}»: ya hay ${MAX_FILES} archivos, el máximo.`)
        continue
      }
      added.push({
        key: 'f' + nextKey.current++,
        file,
        name: file.name,
        kind: fileTypeOf(file)?.kind ?? 'pdf',
        preview: null,
        noPreview: false,
        description: '',
        state: { status: 'waiting' },
      })
    }
    setItems((list) => [...list, ...added])
    setError(refused.length ? 'No se añadió: ' + refused.join(' ') : '')
    setInvalid(null)
    setStatus(added.length === 1 ? 'Añadido: ' + added[0].name
      : added.length > 1 ? `Añadidos ${added.length} archivos.` : '')
    // Photo previews, made on the device
    for (const item of added) {
      if (item.kind !== 'image') continue
      void photoPreview(item.file).then((preview) => {
        if (!mounted.current || !preview) return
        setItems((list) => list.map((i) => (i.key === item.key ? { ...i, preview } : i)))
      })
    }
    // PDF and video previews (first page, a frame), one after the other, so
    // the device never reads several big files at once
    void (async () => {
      for (const item of added) {
        if (item.kind === 'image') continue
        const preview = await filePreview(item.file)
        if (!mounted.current) return
        setItems((list) => list.map((i) => (i.key === item.key ? { ...i, preview, noPreview: !preview } : i)))
      }
    })()
  }

  /* ---------- Moving and removing tiles ---------- */
  function move(index: number, delta: -1 | 1) {
    const to = index + delta
    if (busy || to < 0 || to >= items.length) return
    const next = [...items]
    ;[next[index], next[to]] = [next[to], next[index]]
    focusAfter.current = { key: items[index].key, button: delta < 0 ? 'before' : 'after' }
    setItems(next)
    setStatus(`«${items[index].name}» está en el puesto ${to + 1} de ${items.length}.`)
  }

  async function remove(item: Item) {
    if (busy) return
    const index = items.findIndex((i) => i.key === item.key)
    const neighbour = items[index + 1] ?? items[index - 1]
    // A file already in (after a failure): its row, then its file
    if (item.state.status === 'done' && supabase) {
      setRemoving(item.key)
      setError('')
      const removed = await removeNewsFile(supabase, item.state.attachmentId)
      if (!mounted.current) return
      setRemoving(null)
      if (!removed.ok) { setError(`No se pudo quitar «${item.name}». ${removed.error}`); return }
    }
    focusAfter.current = neighbour ? { key: neighbour.key, button: 'remove' } : 'add'
    setItems((list) => list.filter((i) => i.key !== item.key))
    setStatus('Quitado: ' + item.name)
    if (item.state.status === 'failed') setError('')
  }

  function describe(key: string, description: string) {
    setItems((list) => list.map((i) => (i.key === key ? { ...i, description } : i)))
  }

  /* ---------- Publicar / Programar / Reintentar ---------- */
  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (busy || !supabase) return
    const nowMs = Date.now()
    const problem = composerProblem({ title, files: items.length, schedule: scheduled ? when : null, nowMs })
    if (problem) {
      setError(problem.error)
      setStatus('')
      if (problem.field === 'title') { setInvalid('title'); titleRef.current?.focus() }
      if (problem.field === 'schedule') { setInvalid('schedule'); dateRef.current?.focus() }
      return
    }
    const check = scheduled ? scheduleMoment(when.date, when.time, nowMs) : null
    const scheduledAt = check?.ok ? check.iso : null
    const fields: PostFields = {
      title: title.trim(),
      body: body.trim(),
      state: state || null,
      paid_only: paidOnly,
      pinned,
    }
    const start: PublishRun<Payload> = {
      postId,
      files: items.map((i): ChosenFile<Payload> => ({
        key: i.key, name: i.name, file: { file: i.file, description: i.description }, state: i.state,
      })),
    }
    const total = items.length
    setRunning(true)
    setError('')
    setInvalid(null)
    setStatus(total ? 'Guardando la novedad oculta y subiendo los archivos…' : 'Publicando…')

    const outcome = await publishPost(
      supabaseSteps(supabase), start, fields,
      () => scheduledAt ?? new Date().toISOString(),
      (run) => {
        if (!mounted.current) return
        setPostId(run.postId)
        setItems((list) => list.map((i) => {
          const f = run.files.find((x) => x.key === i.key)
          return f ? { ...i, state: f.state } : i
        }))
        const uploading = run.files.findIndex((f) => f.state.status === 'uploading')
        if (uploading >= 0) setStatus(`Subiendo ${uploading + 1} de ${total}: ${run.files[uploading].name}…`)
      },
    )
    if (!mounted.current) return
    setRunning(false)

    if (outcome.kind === 'published') {
      setStatus('')
      onPublished(outcome.postId, scheduledAt)
      return
    }
    setStatus('')
    if (outcome.kind === 'not-saved') {
      setError('No se pudo guardar la novedad. ' + outcome.error + ' No se guardó nada: todo lo escrito sigue aquí.')
      return
    }
    if (outcome.kind === 'not-visible') {
      setError('Los archivos están subidos, pero la novedad no se pudo publicar. ' + outcome.error
        + ' Sigue oculta: los clientes no la ven. Pulsa «Reintentar».')
      return
    }
    const names = start.files.filter((f) => outcome.failed.includes(f.key)).map((f) => `«${f.name}»`)
    setError((names.length === 1 ? 'No se pudo subir ' + names[0] : 'No se pudieron subir ' + names.join(', '))
      + '. La novedad sigue oculta: los clientes no la ven. Pulsa «Reintentar» o quita '
      + (names.length === 1 ? 'ese archivo.' : 'esos archivos.')
      + ' Si sales ahora, la encontrarás como «Oculta» en Novedades.')
  }

  const buttonLabel = running ? (scheduled ? 'Programando…' : 'Publicando…')
    : retrying ? 'Reintentar'
    : scheduled ? 'Programar'
    : 'Publicar'
  /* What the moment will be, in words, under "Programar" */
  const preview = scheduled ? scheduleMoment(when.date, when.time, now) : null

  return (
    <form className={styles.composer} onSubmit={onSubmit} noValidate aria-labelledby="composer-heading">
      {/* The page title already says it: for screen readers only */}
      <h2 className="sr-only" id="composer-heading">Nueva novedad</h2>

      {/* Who it is for */}
      <div className={styles.audience}>
        <div className={styles.audienceField}>
          <label className={styles.smallLabel} htmlFor="composer-state">Para</label>
          <select
            id="composer-state" className={admin.select + ' ' + styles.audienceSelect}
            value={state} onChange={(e) => { setState(e.target.value); edited() }} disabled={running}
          >
            <option value="">Todos los estados</option>
            {STATES.map((s) => <option key={s.id} value={s.id} lang="de">{s.name}</option>)}
          </select>
        </div>
        <label className={admin.check + ' ' + styles.audienceCheck}>
          <input
            type="checkbox" checked={paidOnly} disabled={running}
            onChange={(e) => { setPaidOnly(e.target.checked); edited() }}
          />
          <span>
            Solo paquete completo
            <span className={admin.checkHint}>Sin marcar, también la ven las cuentas gratis.</span>
          </span>
        </label>
      </div>

      {/* The words */}
      <div className={styles.words}>
        <label className="sr-only" htmlFor="composer-title">Título</label>
        <input
          ref={titleRef} id="composer-title" className={styles.titleInput} type="text" required
          placeholder="Título" value={title} disabled={running}
          onChange={(e) => { setTitle(e.target.value); edited() }}
          aria-invalid={invalid === 'title'} aria-describedby={error ? 'composer-error' : undefined}
        />
        <label className="sr-only" htmlFor="composer-body">Texto</label>
        <textarea
          id="composer-body" className={styles.bodyInput} placeholder="¿Qué quieres contar?"
          value={body} disabled={running} onChange={(e) => { setBody(e.target.value); edited() }}
          aria-describedby="composer-body-hint"
        />
        <p className={admin.hint} id="composer-body-hint">
          Solo texto, con sus saltos de línea. Las direcciones web se convierten en enlaces.
        </p>
      </div>

      {/* The files */}
      <section className={styles.files} aria-labelledby="composer-files-heading">
        <h3 className={styles.smallLabel} id="composer-files-heading">
          Archivos ({items.length} de {MAX_FILES})
        </h3>
        <ol className={styles.strip} ref={stripRef}>
          {items.map((item, i) => (
            <Tile
              key={item.key} item={item} index={i} count={items.length} disabled={busy}
              removing={removing === item.key} postTitle={title.trim() || 'sin título'}
              onMove={move} onRemove={(it) => void remove(it)} onDescribe={describe}
            />
          ))}
          {items.length < MAX_FILES && (
            <li className={styles.addTile}>
              {/* The real picker (hidden, but reachable with Tab); the tile is its label */}
              <input
                ref={fileRef} id="composer-files" className={styles.fileInput} type="file" accept={ACCEPT} multiple
                onChange={(e) => choose(e.target.files)} disabled={busy}
                aria-describedby="composer-files-hint"
              />
              <label className={styles.addLabel} htmlFor="composer-files">
                <span className={styles.addPlus} aria-hidden="true">+</span>
                <span>Añadir fotos, PDF o vídeos</span>
              </label>
            </li>
          )}
        </ol>
        <div className={styles.fileHints} id="composer-files-hint">
          <p className={admin.hint}>
            Como máximo {MAX_FILES}. Fotos JPG, PNG o WebP: se reducen a 2000 px y se les quitan los datos
            ocultos, como la ubicación. PDF de hasta 10 MB. Vídeos MP4 o MOV de hasta 50 MB.
          </p>
          <p className={admin.hint}>Los vídeos se suben tal cual: pueden llevar la ubicación del móvil.</p>
          <p className={admin.hint}>
            Si grabas con un iPhone, elige «Más compatible» en Ajustes › Cámara › Formatos, o exporta el
            vídeo a MP4: los vídeos en «Alta eficiencia» (HEVC) no se ven en todos los navegadores.
          </p>
        </div>
      </section>

      {/* Pin, schedule, publish */}
      <div className={styles.footer}>
        <div className={styles.options}>
          <div className={styles.option}>
            <button
              type="button" className={admin.smallBtn} disabled={running}
              onClick={() => { setPinned((p) => !p); edited() }}
              aria-describedby="composer-pin-note"
            >
              {pinned ? 'Quitar de fijadas' : 'Fijar'}
            </button>
            <p className={admin.hint} id="composer-pin-note">
              {pinned ? 'Fijada: saldrá la primera en Novedades.' : 'Sin fijar: sale por su fecha.'}
            </p>
          </div>

          <div className={styles.option}>
            <label className={admin.check}>
              <input
                type="checkbox" checked={scheduled} disabled={running}
                onChange={(e) => { setScheduled(e.target.checked); if (e.target.checked) setWhen(tomorrowMorning()); edited() }}
              />
              <span>Programar</span>
            </label>
            {scheduled && (
              <fieldset className={admin.fieldset + ' ' + styles.when} aria-describedby="composer-when-hint">
                <legend className="sr-only">Fecha y hora de publicación</legend>
                <div className={admin.dateRow}>
                  <div className={admin.field}>
                    <label className={admin.subLabel} htmlFor="composer-date">Fecha</label>
                    <input
                      ref={dateRef} id="composer-date" className={admin.input} type="date" required
                      value={when.date} disabled={running}
                      onChange={(e) => { setWhen((w) => ({ ...w, date: e.target.value })); edited() }}
                      aria-invalid={invalid === 'schedule'}
                    />
                  </div>
                  <div className={admin.field}>
                    <label className={admin.subLabel} htmlFor="composer-time">Hora</label>
                    <input
                      id="composer-time" className={admin.input} type="time" required
                      value={when.time} disabled={running}
                      onChange={(e) => { setWhen((w) => ({ ...w, time: e.target.value })); edited() }}
                      aria-invalid={invalid === 'schedule'}
                    />
                  </div>
                </div>
                <p className={admin.hint} id="composer-when-hint">
                  Hora de Alemania.{' '}
                  {preview?.ok
                    ? <>Los clientes la verán desde el {formatBerlinDateTime(preview.iso)}.</>
                    : <>Tiene que ser una fecha futura.</>}
                </p>
              </fieldset>
            )}
          </div>
        </div>

        <button type="submit" className={admin.primaryBtn + ' ' + styles.publish} disabled={busy}>
          {buttonLabel}
        </button>
      </div>

      <div className={styles.messages}>
        <div className={admin.live} aria-live="assertive">
          {error && <p className={admin.error} id="composer-error">{error}</p>}
        </div>
        <div className={admin.live} role="status">
          {status && <p className={admin.notice}>{status}</p>}
        </div>
        {retrying && failedCount === 0 && !running && !error && (
          <p className={admin.notice}>La novedad está guardada como «Oculta». Pulsa «Reintentar» para publicarla.</p>
        )}
      </div>
    </form>
  )
}

/** One chosen file as a tile: its preview (a photo, a PDF's first page
    with a small "PDF" mark, a video's frame with a play mark) or its kind
    on a dark square ("Sin vista previa" under the word when a PDF's or a
    video's picture couldn't be made), its name, a photo's description, and "←", "→",
    "Quitar". A file that failed shows why, in an inverted cell. All names
    are plain text. */
function Tile({ item, index, count, disabled, removing, postTitle, onMove, onRemove, onDescribe }: {
  item: Item
  index: number
  count: number
  disabled: boolean
  removing: boolean
  postTitle: string
  onMove: (index: number, delta: -1 | 1) => void
  onRemove: (item: Item) => void
  onDescribe: (key: string, description: string) => void
}) {
  const s = item.state
  const descId = 'composer-desc-' + item.key
  return (
    <li
      className={styles.tile + (s.status === 'failed' ? ' ' + styles.isFailed : '')}
      data-key={item.key}
      aria-busy={s.status === 'uploading' || removing}
    >
      <div className={styles.thumb + (item.preview ? '' : ' ' + styles.isWord)}>
        {item.preview
          ? <img className={styles.thumbImg} src={item.preview} alt="" />
          : <span className={styles.thumbWord} aria-hidden="true">{KIND_WORD[item.kind]}</span>}
        {!item.preview && item.noPreview && <span className={styles.thumbHint}>Sin vista previa</span>}
        {item.preview && item.kind === 'pdf' && <span className={styles.mark} aria-hidden="true">PDF</span>}
        {item.preview && item.kind === 'video' && <span className={styles.mark + ' ' + styles.markPlay} aria-hidden="true" />}
        {(s.status === 'uploading' || s.status === 'done' || removing) && (
          <span className={styles.badge}>
            {removing ? 'Quitando…' : s.status === 'uploading' ? 'Subiendo…' : 'Subido'}
          </span>
        )}
      </div>
      <p className={styles.tileName}>
        <span className="sr-only">{KIND_WORD[item.kind]}{' '}{index + 1} de {count}:{' '}</span>
        {item.name}
      </p>
      <div className={styles.tileBtns}>
        <button
          type="button" className={admin.smallBtn + ' ' + styles.tileBtn} data-button="before"
          onClick={() => onMove(index, -1)} disabled={disabled || index === 0}
          aria-label={'Mover antes: ' + item.name}
        >
          <span aria-hidden="true">←</span>
        </button>
        <button
          type="button" className={admin.smallBtn + ' ' + styles.tileBtn} data-button="after"
          onClick={() => onMove(index, 1)} disabled={disabled || index === count - 1}
          aria-label={'Mover después: ' + item.name}
        >
          <span aria-hidden="true">→</span>
        </button>
        <button
          type="button" className={admin.smallBtn + ' ' + styles.tileRemove} data-button="remove"
          onClick={() => onRemove(item)} disabled={disabled}
          aria-label={'Quitar: ' + item.name}
        >
          Quitar
        </button>
      </div>
      {item.kind === 'image' && (
        <div className={styles.descField}>
          <label className="sr-only" htmlFor={descId}>Descripción de la foto «{item.name}» (opcional)</label>
          <input
            id={descId} className={styles.descInput} type="text" maxLength={MAX_NAME}
            placeholder="Descripción" value={item.description}
            disabled={disabled || s.status === 'done'}
            onChange={(e) => onDescribe(item.key, e.target.value)}
            title={'Si la dejas vacía, se lee «' + altText(null, postTitle) + '».'}
          />
        </div>
      )}
      {s.status === 'failed' && <p className={styles.tileError}>{s.error}</p>}
    </li>
  )
}
