/* Publishing a new Novedades post in one step (DECISIONS.md, 13 Dec 2026,
   late night: "Publishing in one step"), the rules the new-post screen
   (src/pages/AdminNewsComposer.tsx) follows:

     1. the post is saved HIDDEN first (published = false), so clients
        can't see it yet;
     2. every chosen file is uploaded, with its news_attachments row, one at
        a time;
     3. only when every file is in, the post is made visible
        (published = true), dated now or at the scheduled moment.

   If a file fails, the post stays hidden: the screen says which file
   failed and keeps everything typed and chosen. "Reintentar" runs the same
   steps again: the post isn't saved a second time, and files already in
   aren't uploaded again. A post left hidden this way shows as "Oculta" in
   the admin list.

   The steps that talk to Supabase are handed in (PublishSteps), so
   tests/publishNews.test.ts can check the order with made-up steps,
   without a browser or a database. Everything here is plain TypeScript. */

import { berlinToUtc } from './berlinTime.ts'
import { MAX_FILES } from './newsFiles.ts'

/** The result of one step: its value, or a Spanish message */
export type StepResult<T> = { ok: true; value: T } | { ok: false; error: string }

/** What the screen says about one chosen file */
export type FileState =
  /** chosen, not uploaded yet */
  | { status: 'waiting' }
  | { status: 'uploading' }
  /** uploaded, with its row: its id and the sort_order it was saved with */
  | { status: 'done'; attachmentId: string; sortOrder: number }
  /** the upload failed: the post stays hidden */
  | { status: 'failed'; error: string }

/** One chosen file, in the order of the tiles. `file` is the browser's
    File on the screen, anything in the tests. */
export interface ChosenFile<F> {
  /** Stays the same while the file is on the screen (React's key) */
  key: string
  /** Its own name, as plain text */
  name: string
  file: F
  state: FileState
}

/** The post's columns the screen sends (never its id; the database sets it) */
export interface PostFields {
  title: string
  body: string
  /** null = all states */
  state: string | null
  paid_only: boolean
  pinned: boolean
}

export interface PublishSteps<F> {
  /** Saves the post with published = false; gives its id */
  createHidden(fields: PostFields & { published: false; published_at: string }): Promise<StepResult<string>>
  /** Uploads one file and adds its row at `sortOrder`; gives the row's id.
      If the row can't be added, the step removes the uploaded file again. */
  upload(postId: string, file: F, sortOrder: number): Promise<StepResult<string>>
  /** Changes the place of files already in (only when the tiles were
      moved after a failure) */
  setOrder(changes: { attachmentId: string; sortOrder: number }[]): Promise<StepResult<void>>
  /** The last step: sends the post's columns again (they may have been
      changed after a failure) with published = true */
  makeVisible(postId: string, fields: PostFields & { published: true; published_at: string }): Promise<StepResult<void>>
}

/** Where a run of the steps stands: the hidden post's id (null until it is
    saved) and the files, each with its state */
export interface PublishRun<F> {
  postId: string | null
  files: ChosenFile<F>[]
}

export type PublishOutcome =
  /** Visible to clients now, or at the scheduled moment */
  | { kind: 'published'; postId: string }
  /** The post couldn't be saved: nothing was saved */
  | { kind: 'not-saved'; error: string }
  /** These files failed (their keys): the post stays hidden */
  | { kind: 'files-failed'; postId: string; failed: string[] }
  /** Every file is in, but the last step (or the order) failed: the post
      stays hidden */
  | { kind: 'not-visible'; postId: string; error: string }

/** Runs the three steps (see the top of this file). `when()` gives the
    publish moment, asked for when each step needs it, so "now" is the
    moment the post becomes visible. `onChange` is told every change, so
    the screen can show it as it happens. Files that are already "done"
    are never uploaded again; the hidden post is never saved twice. */
export async function publishPost<F>(
  steps: PublishSteps<F>,
  start: PublishRun<F>,
  fields: PostFields,
  when: () => string,
  onChange: (run: PublishRun<F>) => void = () => {},
): Promise<PublishOutcome> {
  let run: PublishRun<F> = { postId: start.postId, files: [...start.files] }
  const update = (next: PublishRun<F>) => { run = next; onChange(run) }
  const setFile = (key: string, state: FileState) =>
    update({ ...run, files: run.files.map((f) => (f.key === key ? { ...f, state } : f)) })

  // 1. Saved hidden first
  let postId = run.postId
  if (!postId) {
    const created = await steps.createHidden({ ...fields, published: false, published_at: when() })
    if (!created.ok) return { kind: 'not-saved', error: created.error }
    postId = created.value
    update({ ...run, postId })
  }

  // 2. Every file not yet in, one at a time, at its place in the tiles
  const failed: string[] = []
  for (const [index, chosen] of start.files.entries()) {
    if (chosen.state.status === 'done') continue
    setFile(chosen.key, { status: 'uploading' })
    let result: StepResult<string>
    try {
      result = await steps.upload(postId, chosen.file, index)
    } catch {
      result = { ok: false, error: 'No se pudo subir el archivo. Inténtalo de nuevo.' }
    }
    if (result.ok) {
      setFile(chosen.key, { status: 'done', attachmentId: result.value, sortOrder: index })
    } else {
      setFile(chosen.key, { status: 'failed', error: result.error })
      failed.push(chosen.key)
    }
  }
  if (failed.length > 0) return { kind: 'files-failed', postId, failed }

  // The files' places, when tiles were moved after an earlier failure
  const changes = orderFixes(run.files)
  if (changes.length > 0) {
    const ordered = await steps.setOrder(changes)
    if (!ordered.ok) return { kind: 'not-visible', postId, error: ordered.error }
    update({
      ...run,
      files: run.files.map((f, i) => (f.state.status === 'done' ? { ...f, state: { ...f.state, sortOrder: i } } : f)),
    })
  }

  // 3. Only now: visible
  const shown = await steps.makeVisible(postId, { ...fields, published: true, published_at: when() })
  if (!shown.ok) return { kind: 'not-visible', postId, error: shown.error }
  return { kind: 'published', postId }
}

/** The files already in whose saved place isn't their tile's place */
export function orderFixes(files: readonly ChosenFile<unknown>[]): { attachmentId: string; sortOrder: number }[] {
  return files.flatMap((f, i) =>
    f.state.status === 'done' && f.state.sortOrder !== i ? [{ attachmentId: f.state.attachmentId, sortOrder: i }] : [])
}

/** May the screen still add or remove this file, or change its place? Not
    while the steps run (the caller checks that). A file that is in can
    only be removed by deleting its row and file (the screen does that). */
export function canAddFiles(count: number, adding: number): boolean {
  return count + adding <= MAX_FILES
}

/* ---------- "Programar": the moment, in German time ---------- */

export type ScheduleCheck =
  | { ok: true; iso: string }
  | { ok: false; error: string }

export const SCHEDULE_INVALID = 'Escribe una fecha y una hora válidas para programarla.'
export const SCHEDULE_GAP =
  'Esa hora no existe en Alemania: ese día el reloj pasa de las 02:00 a las 03:00 por el cambio de hora. Elige otra hora.'
export const SCHEDULE_PAST = 'La fecha programada ya pasó. Elige una fecha y una hora futuras, o quita «Programar».'

/** The scheduled moment for a German date ("2026-12-14") and time
    ("09:00"), as the date and time inputs give them. It must be in the
    future: a moment at or before `nowMs` is refused. */
export function scheduleMoment(date: string, time: string, nowMs: number): ScheduleCheck {
  const moment = berlinToUtc(date, time)
  if (!moment.ok) return { ok: false, error: moment.reason === 'gap' ? SCHEDULE_GAP : SCHEDULE_INVALID }
  if (Date.parse(moment.iso) <= nowMs) return { ok: false, error: SCHEDULE_PAST }
  return moment
}

/* ---------- What must be there before "Publicar" ---------- */

export type ComposerProblem = { field: 'title' | 'schedule' | 'files'; error: string } | null

/** The first thing missing or wrong, or null when the post can go out.
    The title is needed; the text may be empty (as before). A schedule is
    checked only when "Programar" is chosen. */
export function composerProblem(input: {
  title: string
  files: number
  schedule: { date: string; time: string } | null
  nowMs: number
}): ComposerProblem {
  if (!input.title.trim()) return { field: 'title', error: 'Escribe un título.' }
  if (input.files > MAX_FILES) {
    return { field: 'files', error: `Una novedad lleva como máximo ${MAX_FILES} archivos. Quita alguno.` }
  }
  if (input.schedule) {
    const check = scheduleMoment(input.schedule.date, input.schedule.time, input.nowMs)
    if (!check.ok) return { field: 'schedule', error: check.error }
  }
  return null
}
