/* Tests for publishing a new Novedades post in one step
   (src/lib/publishNews.ts; DECISIONS.md, 13 Dec 2026, late night):
   the post stays hidden until every file is in, a failed file keeps it
   hidden, "Reintentar" doesn't save the post or a finished file twice, and
   "Programar" only takes a moment in the future (German time).

   Run with:  npm test
   It needs no database and no internet: the steps below are made up here
   and only write down what was asked of them.
   It ends with "ALL PUBLISH TESTS PASSED", or lists what failed.

   Node.js 22 runs this TypeScript file directly. */

import {
  composerProblem, orderFixes, publishPost, scheduleMoment,
  SCHEDULE_GAP, SCHEDULE_INVALID, SCHEDULE_PAST,
  type ChosenFile, type PostFields, type PublishRun, type PublishSteps, type StepResult,
} from '../src/lib/publishNews.ts'

let passed = 0
const failures: string[] = []

function same(name: string, actual: unknown, expected: unknown): void {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)]
  if (a === e) passed++
  else failures.push(`${name}\n    expected ${e}\n    got      ${a}`)
}

const fields: PostFields = { title: 'Webinar', body: 'Texto', state: 'by', paid_only: true, pinned: false }
const NOW = '2026-12-13T21:00:00.000Z'

/** Made-up steps: they write down every call, in order, and fail where told */
function fakeSteps(fail: { create?: boolean; files?: string[]; order?: boolean; visible?: boolean } = {}) {
  const log: string[] = []
  /* Is the post visible to clients right now? */
  let visible: boolean | null = null
  const steps: PublishSteps<string> = {
    async createHidden(f) {
      log.push('create published=' + f.published)
      if (fail.create) return { ok: false, error: 'sin conexión' }
      visible = f.published
      return { ok: true, value: 'post-1' }
    },
    async upload(postId, file, sortOrder): Promise<StepResult<string>> {
      log.push(`upload ${file} at ${sortOrder} (visible=${visible})`)
      if (fail.files?.includes(file)) return { ok: false, error: 'demasiado grande' }
      return { ok: true, value: 'row-' + file }
    },
    async setOrder(changes) {
      log.push('order ' + changes.map((c) => c.attachmentId + '=' + c.sortOrder).join(','))
      return fail.order ? { ok: false, error: 'sin conexión' } : { ok: true, value: undefined }
    },
    async makeVisible(postId, f) {
      log.push(`visible ${postId} published=${f.published} at=${f.published_at} title=${f.title}`)
      if (fail.visible) return { ok: false, error: 'sin conexión' }
      visible = true
      return { ok: true, value: undefined }
    },
  }
  return { steps, log, isVisible: () => visible }
}

function chosen(...names: string[]): ChosenFile<string>[] {
  return names.map((n) => ({ key: 'k-' + n, name: n, file: n, state: { status: 'waiting' } }))
}

async function main() {
  /* =========================================================================
     Hidden until every file is in
     ========================================================================= */
  {
    const { steps, log, isVisible } = fakeSteps()
    const seen: PublishRun<string>[] = []
    const outcome = await publishPost(steps, { postId: null, files: chosen('a.jpg', 'b.pdf', 'c.mp4') }, fields,
      () => NOW, (run) => seen.push(run))
    same('all files in: published', outcome, { kind: 'published', postId: 'post-1' })
    same('the steps, in order: hidden first, each file while hidden, visible last', log, [
      'create published=false',
      'upload a.jpg at 0 (visible=false)',
      'upload b.pdf at 1 (visible=false)',
      'upload c.mp4 at 2 (visible=false)',
      `visible post-1 published=true at=${NOW} title=Webinar`,
    ])
    same('visible at the end', isVisible(), true)
    same('the screen hears every file go from uploading to done',
      seen.flatMap((r) => r.files.filter((f) => f.key === 'k-b.pdf').map((f) => f.state.status)),
      // waiting (after create, and while a uploads), uploading, done (and done while c uploads)
      ['waiting', 'waiting', 'waiting', 'uploading', 'done', 'done', 'done'])
    same('the last state: every file done, in its place', seen[seen.length - 1].files.map((f) => f.state),
      [
        { status: 'done', attachmentId: 'row-a.jpg', sortOrder: 0 },
        { status: 'done', attachmentId: 'row-b.pdf', sortOrder: 1 },
        { status: 'done', attachmentId: 'row-c.mp4', sortOrder: 2 },
      ])
  }

  {
    const { steps, log } = fakeSteps()
    const outcome = await publishPost(steps, { postId: null, files: [] }, fields, () => NOW)
    same('no files: published', outcome.kind, 'published')
    same('no files: hidden first, then visible', log.map((l) => l.split(' ')[0]), ['create', 'visible'])
  }

  {
    const { steps, log } = fakeSteps({ create: true })
    const outcome = await publishPost(steps, { postId: null, files: chosen('a.jpg') }, fields, () => NOW)
    same('the post cannot be saved: nothing else is tried', outcome, { kind: 'not-saved', error: 'sin conexión' })
    same('the post cannot be saved: no upload', log, ['create published=false'])
  }

  /* =========================================================================
     A failed file keeps the post hidden
     ========================================================================= */
  let afterFailure: PublishRun<string> = { postId: null, files: [] }
  {
    const { steps, log, isVisible } = fakeSteps({ files: ['b.pdf'] })
    const outcome = await publishPost(steps, { postId: null, files: chosen('a.jpg', 'b.pdf', 'c.mp4') }, fields,
      () => NOW, (run) => { afterFailure = run })
    same('one file fails: says which one', outcome, { kind: 'files-failed', postId: 'post-1', failed: ['k-b.pdf'] })
    same('one file fails: the others are still tried, the post is never made visible', log, [
      'create published=false',
      'upload a.jpg at 0 (visible=false)',
      'upload b.pdf at 1 (visible=false)',
      'upload c.mp4 at 2 (visible=false)',
    ])
    same('one file fails: still hidden', isVisible(), false)
    same('one file fails: its message is kept for the screen',
      afterFailure.files.map((f) => f.state.status + (f.state.status === 'failed' ? ':' + f.state.error : '')),
      ['done', 'failed:demasiado grande', 'done'])
    same('one file fails: the hidden post id is kept', afterFailure.postId, 'post-1')
  }

  {
    // "Reintentar": the post is already saved, two files are in
    const { steps, log, isVisible } = fakeSteps()
    const outcome = await publishPost(steps, afterFailure, fields, () => NOW)
    same('retry: published', outcome, { kind: 'published', postId: 'post-1' })
    same('retry: no second post, only the failed file again, then visible', log, [
      'upload b.pdf at 1 (visible=null)',
      `visible post-1 published=true at=${NOW} title=Webinar`,
    ])
    same('retry: visible', isVisible(), true)
  }

  {
    // The failed file is removed instead, and the last tile is moved first
    const [a, , c] = afterFailure.files
    const { steps, log } = fakeSteps()
    const outcome = await publishPost(steps, { postId: 'post-1', files: [c, a] }, { ...fields, title: 'Nuevo título' }, () => NOW)
    same('remove and move, then retry: published', outcome.kind, 'published')
    same('remove and move: nothing uploaded again, the places saved, then visible with the new title', log, [
      'order row-c.mp4=0,row-a.jpg=1',
      `visible post-1 published=true at=${NOW} title=Nuevo título`,
    ])
  }

  {
    const [a, , c] = afterFailure.files
    const { steps, log } = fakeSteps({ order: true })
    const outcome = await publishPost(steps, { postId: 'post-1', files: [c, a] }, fields, () => NOW)
    same('the order cannot be saved: stays hidden', outcome, { kind: 'not-visible', postId: 'post-1', error: 'sin conexión' })
    same('the order cannot be saved: never made visible', log.some((l) => l.startsWith('visible')), false)
  }

  {
    const { steps, isVisible } = fakeSteps({ visible: true })
    const outcome = await publishPost(steps, { postId: null, files: chosen('a.jpg') }, fields, () => NOW)
    same('the last step fails: stays hidden, says so', outcome, { kind: 'not-visible', postId: 'post-1', error: 'sin conexión' })
    same('the last step fails: not visible', isVisible(), false)
  }

  {
    // An upload step that throws is a failed file, not a crash
    const { steps, log } = fakeSteps()
    steps.upload = async () => { throw new Error('boom') }
    const outcome = await publishPost(steps, { postId: null, files: chosen('a.jpg') }, fields, () => NOW)
    same('an upload that throws: a failed file', outcome, { kind: 'files-failed', postId: 'post-1', failed: ['k-a.jpg'] })
    same('an upload that throws: never visible', log.some((l) => l.startsWith('visible')), false)
  }

  {
    // "now" is asked for at the moment the post becomes visible
    let clock = 0
    const moments = ['2026-12-13T21:00:00.000Z', '2026-12-13T21:02:00.000Z']
    const { steps, log } = fakeSteps()
    await publishPost(steps, { postId: null, files: chosen('a.jpg') }, fields, () => moments[clock++])
    same('the visible step is dated when it happens', log[log.length - 1].includes('at=2026-12-13T21:02:00.000Z'), true)
  }

  same('order fixes: none when every file is in its place',
    orderFixes([{ key: 'x', name: 'x', file: 0, state: { status: 'done', attachmentId: 'r1', sortOrder: 0 } }]), [])
  same('order fixes: files not in yet are skipped',
    orderFixes([
      { key: 'x', name: 'x', file: 0, state: { status: 'waiting' } },
      { key: 'y', name: 'y', file: 0, state: { status: 'done', attachmentId: 'r2', sortOrder: 0 } },
    ]), [{ attachmentId: 'r2', sortOrder: 1 }])

  /* =========================================================================
     "Programar": only in the future, in German time
     ========================================================================= */
  const now = Date.parse('2026-12-13T21:00:00.000Z')  // 22:00 in Germany (winter)
  same('tomorrow 09:00 in Germany: 08:00 UTC', scheduleMoment('2026-12-14', '09:00', now),
    { ok: true, iso: '2026-12-14T08:00:00.000Z' })
  same('a summer date: 2 hours ahead of UTC', scheduleMoment('2027-07-01', '09:00', now),
    { ok: true, iso: '2027-07-01T07:00:00.000Z' })
  same('one minute from now (22:01 in Germany): accepted', scheduleMoment('2026-12-13', '22:01', now).ok, true)
  same('exactly now (22:00 in Germany): refused', scheduleMoment('2026-12-13', '22:00', now), { ok: false, error: SCHEDULE_PAST })
  same('earlier today: refused', scheduleMoment('2026-12-13', '09:00', now), { ok: false, error: SCHEDULE_PAST })
  same('yesterday: refused', scheduleMoment('2026-12-12', '23:00', now), { ok: false, error: SCHEDULE_PAST })
  same('an empty date: refused', scheduleMoment('', '09:00', now), { ok: false, error: SCHEDULE_INVALID })
  same('31 February: refused', scheduleMoment('2027-02-31', '09:00', now), { ok: false, error: SCHEDULE_INVALID })
  same('a time that does not exist in Germany (clocks go forward): refused',
    scheduleMoment('2027-03-28', '02:30', now), { ok: false, error: SCHEDULE_GAP })

  /* =========================================================================
     What must be there before "Publicar"
     ========================================================================= */
  same('a title is needed', composerProblem({ title: '  ', files: 0, schedule: null, nowMs: now }),
    { field: 'title', error: 'Escribe un título.' })
  same('the text may be empty', composerProblem({ title: 'Hola', files: 0, schedule: null, nowMs: now }), null)
  same('10 files: fine', composerProblem({ title: 'Hola', files: 10, schedule: null, nowMs: now }), null)
  same('11 files: refused', composerProblem({ title: 'Hola', files: 11, schedule: null, nowMs: now })?.field, 'files')
  same('a past schedule: refused', composerProblem({ title: 'Hola', files: 0, schedule: { date: '2026-12-01', time: '09:00' }, nowMs: now }),
    { field: 'schedule', error: SCHEDULE_PAST })
  same('a future schedule: fine', composerProblem({ title: 'Hola', files: 0, schedule: { date: '2026-12-20', time: '09:00' }, nowMs: now }), null)

  if (failures.length > 0) {
    console.error(`${failures.length} PUBLISH TEST(S) FAILED:\n\n` + failures.join('\n\n'))
    process.exit(1)
  }
  console.log(`ALL PUBLISH TESTS PASSED (${passed} checks)`)
}

await main()
