import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { Link, useParams } from 'react-router'
import AreaLayout from './AreaLayout.tsx'
import { usePageTitle } from '../lib/usePageTitle.ts'
import { useAuth } from '../lib/auth.ts'
import { useProfile } from '../lib/profile.ts'
import { supabase } from '../lib/supabase.ts'
import { CHECK_FAILED, dataErrorMessage, NOT_ALLOWED } from '../lib/dataErrors.ts'
import { formatBerlinDateTime } from '../lib/berlinTime.ts'
import {
  ANSWER_MAX, CV_DATA_MAX, CV_TEXT_MAX, DETALLE_MAX, FIELD_MAX, TIPOS,
  analiza, cartaDone, chooseOpening, cvText, cvTextLength, datosDone, deNum, emptyCv, enviarDone, hoyNum,
  jsonbTextBytes, loadDraft, meses, newPeriod, periodosDone, saveDraft,
  type CartaKey, type CvData, type CvPeriod, type DatoKey, type Draft, type Sent,
} from '../lib/curriculum.ts'
import board from './Comunidad.module.css'
import news from './Novedades.module.css'
import styles from './Curriculum.module.css'

/** The CV and cover letter tool (/curriculum), in the column as "Mi
    currículum". The owner's original tool
    (design-reference/curriculum-original.html), ported with the same
    fields, gap check and produced text. The only wording changes: the
    developer's first name became "el equipo MNL" (DECISIONS.md, 20 Nov
    2026), and since 30 Nov 2026 the text is sent to the team from the page
    instead of being copied by hand.

    One step per screen (DECISIONS.md, 30 Nov 2026, "The CV page
    redesigned"): /curriculum (and /curriculum/1) Mis datos, /curriculum/2
    Mi vida mes por mes, /curriculum/3 Para mi carta, /curriculum/4 Enviar.
    Any other address under /curriculum opens step 1. The step bar never
    blocks: every step can be opened at any time.

    Paid clients and admins use it; free accounts see a short message. The
    draft is saved only in this browser, under a key with the user's ID
    (src/lib/curriculum.ts). "Enviar mi información al equipo MNL" stores
    the produced text and the form's data in cv_submissions (migration 10);
    the database decides who may read and write it. */
export default function Curriculum() {
  usePageTitle('Mi currículum · Medical Network')
  const { session } = useAuth()
  const { profile } = useProfile()
  const userId = session?.user.id ?? null
  const canUse = profile?.plan === 'paid' || profile?.is_admin === true
  const step = stepFrom(useParams()['*'])

  /* The title's size comes from its longest word ("alemania." = 9), set
     from code (React's style prop): the site's CSP blocks style="..." */
  const titleStyle = { '--title-chars': 9 } as CSSProperties

  /* ---------- Opening: what was sent, and this device's draft ----------
     One small question: this client's own sent_at and data (never the
     text). Then chooseOpening decides what the form shows. */
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const loadKey = userId + '|' + attempt
  useEffect(() => {
    if (!supabase || !userId || !canUse) return
    const db = supabase
    const uid = userId
    const key = uid + '|' + attempt
    let cancelled = false
    async function load() {
      let next: Loaded
      try {
        const { data, error } = await db.from('cv_submissions').select('sent_at, data')
          .eq('user_id', uid).maybeSingle<Sent>()
        if (error) throw error
        const opening = chooseOpening(loadDraft(uid), data ?? null)
        if (opening.replace) saveDraft(uid, opening.draft)
        next = { key, ok: true, draft: opening.draft, sentAt: data?.sent_at ?? null }
      } catch (err) {
        next = { key, ok: false, error: dataErrorMessage(err) }
      }
      if (!cancelled) setLoaded(next)
    }
    void load()
    return () => { cancelled = true }
  }, [userId, canUse, attempt])
  const current = loaded?.key === loadKey ? loaded : null  // null = loading

  let content: ReactNode
  if (!canUse || !userId) {
    content = (
      <p className={board.message}>
        El formulario del currículum es para miembros con el paquete completo.
      </p>
    )
  } else if (!current) {
    content = <p className={board.message} role="status">Cargando tu currículum…</p>
  } else if (!current.ok) {
    content = (
      <div className={board.message + ' ' + board.isError} role="alert">
        <p>No se pudo comprobar lo que enviaste al equipo MNL. {current.error}</p>
        <button type="button" className={styles.retryBtn} onClick={() => setAttempt((n) => n + 1)}>Reintentar</button>
      </div>
    )
  } else {
    /* key: another account on this device starts with its own draft */
    content = <CvForm key={current.key} userId={userId} step={step} opening={current} />
  }

  return (
    <AreaLayout current="curriculum">
      <main className={board.main}>
        <div className={news.back}>
          <Link className={news.backLink} to="/expediente">
            <span aria-hidden="true">←{' '}</span>Mi expediente
          </Link>
        </div>

        <div className={board.head}>
          <h1 className={styles.title} style={titleStyle}>
            <span className={board.label}>Mi currículum</span>{' '}
            <span className={board.pageTitle}>para Alemania<span aria-hidden="true">.</span></span>
          </h1>
        </div>

        {content}
      </main>
    </AreaLayout>
  )
}

type Loaded =
  | { key: string; ok: true; draft: Draft; sentAt: string | null }
  | { key: string; ok: false; error: string }

/* ---------- The four steps ---------- */

type Step = 1 | 2 | 3 | 4
const STEPS: readonly Step[] = [1, 2, 3, 4]
/** The step bar's names (DECISIONS.md, 30 Nov 2026) */
const STEP_NAMES: Record<Step, string> = {
  1: 'Mis datos', 2: 'Mi vida mes por mes', 3: 'Para mi carta', 4: 'Enviar',
}

function stepFrom(part: string | undefined): Step {
  return part && /^[1-4]$/.test(part) ? (Number(part) as Step) : 1
}
function stepPath(step: Step): string {
  return step === 1 ? '/curriculum' : '/curriculum/' + step
}

/** A period on screen: the saved fields plus an ID for React only (so the
    list doesn't mix up fields when one is removed). Never saved, never in
    the text. */
type Row = CvPeriod & { id: string }

/** Paso 1's fields: key, label, placeholder, input type */
const DATOS: ReadonlyArray<readonly [DatoKey, string, string, 'text' | 'email']> = [
  ['nombre', 'Nombre y apellidos completos', 'Como aparece en tu pasaporte', 'text'],
  ['nac', 'Fecha de nacimiento', 'DD/MM/AAAA', 'text'],
  ['lugar', 'Lugar y país de nacimiento', 'Quito, Ecuador', 'text'],
  ['nacion', 'Nacionalidad', 'Ecuatoriana', 'text'],
  ['dir', 'Dirección actual', 'Calle, número, ciudad, país', 'text'],
  ['mail', 'Correo electrónico', 'tucorreo@ejemplo.com', 'email'],
  ['tel', 'Teléfono', 'Con el código del país', 'text'],
]

/** Paso 3's six questions: key, question, placeholder */
const PREGUNTAS: ReadonlyArray<readonly [CartaKey, string, string]> = [
  ['c1', '1 · ¿Por qué estudiaste medicina?', 'Sin adornos. Lo que te llevó a esta profesión.'],
  ['c2', '2 · ¿Por qué Alemania y no otro país?', 'Qué buscas allá que no encuentras donde estás.'],
  ['c3', '3 · ¿Qué especialidad quieres hacer y por qué?', 'Si aún no lo decides, dilo también.'],
  ['c4', '4 · ¿Qué sabes hacer con tus manos?', 'Procedimientos, técnicas, guardias, urgencias, quirófano. Sé concreto: cuántas veces, en qué contexto.'],
  ['c5', '5 · ¿Qué buscas en el puesto y qué puedes aportar tú?', 'Qué tipo de hospital o servicio te interesa, y qué ganan ellos contigo.'],
  ['c6', '6 · ¿Desde cuándo podrías empezar y qué nivel de alemán tienes hoy?', 'Fecha aproximada, nivel actual y qué certificado tienes o estás preparando.'],
]

const UNSENT = 'Tienes cambios en este dispositivo que aún no has enviado.'
const SEND_LABEL = 'Enviar mi información al equipo MNL'

function withIds(per: CvPeriod[]): Row[] {
  return per.map((p) => ({ ...p, id: crypto.randomUUID() }))
}
/** What is saved and sent: the original's shape, without the React-only IDs */
function toData(d: CvData['d'], rows: Row[], c: CvData['c']): CvData {
  return { d, per: rows.map(({ id: _id, ...p }) => p), c }
}

function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Spanish message when the database refuses the send */
function sendErrorMessage(error: unknown): string {
  const code = (error as { code?: string } | null)?.code
  if (code === NOT_ALLOWED) return 'No tienes permiso para enviar tu información. Si crees que es un error, escríbenos.'
  if (code === CHECK_FAILED) return 'Tu información es demasiado larga para enviarla. Acorta los detalles o las respuestas.'
  return dataErrorMessage(error)
}

function CvForm({ userId, step, opening }: {
  userId: string
  step: Step
  opening: Extract<Loaded, { ok: true }>
}) {
  /* What the page opened with (chooseOpening) */
  const [initial] = useState(() => opening.draft)
  const [datos, setDatos] = useState(initial.data.d)
  const [rows, setRows] = useState<Row[]>(() => withIds(initial.data.per))
  const [carta, setCarta] = useState(initial.data.c)
  /* The sent_at this draft is based on, and whether it changed since */
  const [base, setBase] = useState(initial.base)
  const [changed, setChanged] = useState(initial.changed)
  /* What the database holds now (null: nothing sent) */
  const [sentAt, setSentAt] = useState(opening.sentAt)
  /* "Tienes cambios…" at the top: only when the page opened with them */
  const [openedChanged] = useState(initial.changed)

  /* "Guardado en este dispositivo", shown for 2 seconds after a save */
  const [savedNote, setSavedNote] = useState('')
  const [confirming, setConfirming] = useState(false)       // "Borrar todo…"
  const [confirmSend, setConfirmSend] = useState(false)     // "Reemplaza el texto…"
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [announcement, setAnnouncement] = useState('')

  /* The newest draft, for the delayed save */
  const latest = useRef<Draft>(initial)
  useLayoutEffect(() => {
    latest.current = { data: toData(datos, rows, carta), base, changed }
  }, [datos, rows, carta, base, changed])
  const saveTimer = useRef<number | undefined>(undefined)
  const noteTimer = useRef<number | undefined>(undefined)

  const headingRef = useRef<HTMLHeadingElement>(null)
  const addRef = useRef<HTMLButtonElement>(null)
  const clearRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const sendRef = useRef<HTMLButtonElement>(null)
  const sendCancelRef = useRef<HTMLButtonElement>(null)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  function save(draft: Draft) {
    window.clearTimeout(saveTimer.current)
    saveTimer.current = undefined
    if (!saveDraft(userId, draft)) return
    setSavedNote('Guardado en este dispositivo')
    window.clearTimeout(noteTimer.current)
    noteTimer.current = window.setTimeout(() => setSavedNote(''), 2000)
  }

  /* Leaving the page: save what is still waiting, then stop the timers */
  useEffect(() => () => {
    if (saveTimer.current !== undefined) saveDraft(userId, latest.current)
    window.clearTimeout(saveTimer.current)
    window.clearTimeout(noteTimer.current)
  }, [userId])

  /* Moving between steps: back to the top, focus on the step's heading
     (not on the first screen, so the page opens as usual) */
  const firstStep = useRef(true)
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false
      return
    }
    window.scrollTo(0, 0)
    headingRef.current?.focus({ preventScroll: true })
  }, [step])

  /* Paso 1 and Paso 3: saved half a second after the last key press, as
     in the original. Every change marks the draft as changed. */
  function saveSoon() {
    window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => save(latest.current), 500)
  }
  function setDato(k: DatoKey, v: string) {
    setDatos((d) => ({ ...d, [k]: v }))
    setChanged(true)
    saveSoon()
  }
  function setRespuesta(k: CartaKey, v: string) {
    setCarta((c) => ({ ...c, [k]: v }))
    setChanged(true)
    saveSoon()
  }

  /* Paso 2: saved at once, as in the original */
  function changeRows(next: Row[]) {
    setRows(next)
    setChanged(true)
    save({ data: toData(datos, next, carta), base, changed: true })
  }
  function addPeriod() {
    changeRows([...rows, { ...newPeriod(), id: crypto.randomUUID() }])
  }
  function removePeriod(id: string) {
    changeRows(rows.filter((r) => r.id !== id))
    addRef.current?.focus() // the pressed button is gone
  }
  function setField(id: string, k: keyof CvPeriod, v: string) {
    changeRows(rows.map((r) => (r.id === id ? { ...r, [k]: v } : r)))
  }

  /* ---------- Paso 4: sending to the team ---------- */
  const moved = useRef(false)
  useEffect(() => {
    if (!moved.current) return
    if (confirmSend) sendCancelRef.current?.focus(); else sendRef.current?.focus()
  }, [confirmSend])

  async function send(replace: boolean) {
    if (!supabase || sending) return
    const db = supabase
    setSendError('')
    setAnnouncement('')
    // What is on screen now (a save still waiting is done first)
    const data = latest.current.data
    if (saveTimer.current !== undefined) save(latest.current)
    const body = cvText(data, hoyNum())
    const length = cvTextLength(body)
    if (length > CV_TEXT_MAX || jsonbTextBytes(data) > CV_DATA_MAX) {
      setSendError(`Tu información es demasiado larga para enviarla (${length.toLocaleString('es-ES')} de ${CV_TEXT_MAX.toLocaleString('es-ES')} caracteres). Acorta los detalles o las respuestas.`)
      return
    }
    // A text was already sent: ask first
    if (sentAt && !replace) {
      moved.current = true
      setConfirmSend(true)
      return
    }

    setSending(true)
    type Result = { data: { sent_at: string } | null; error: { code?: string } | null }
    const insert = async (): Promise<Result> => db.from('cv_submissions')
      .insert({ user_id: userId, body, data }).select('sent_at').single<{ sent_at: string }>()
    let newSentAt: string | null = null
    try {
      let result: Result
      if (sentAt) {
        // Only body and data may be changed (migration 10); the database
        // sets sent_at again
        result = await db.from('cv_submissions').update({ body, data })
          .eq('user_id', userId).select('sent_at').maybeSingle<{ sent_at: string }>()
        // Deleted by an admin meanwhile: send it as new
        if (!result.error && !result.data) result = await insert()
      } else {
        result = await insert()
        if (result.error?.code === '23505') {
          // Sent meanwhile from another device: ask before replacing it
          const now = await db.from('cv_submissions').select('sent_at')
            .eq('user_id', userId).maybeSingle<{ sent_at: string }>()
          if (now.error) throw now.error
          if (mounted.current && now.data) {
            setSentAt(now.data.sent_at)
            setSending(false)
            moved.current = true
            setConfirmSend(true)
            return
          }
          result = await insert()
        }
      }
      if (result.error) throw result.error
      if (!result.data) throw new Error('not sent')
      newSentAt = result.data.sent_at
    } catch (err) {
      if (mounted.current) {
        setSending(false)
        setSendError('No se envió tu información. ' + sendErrorMessage(err))
      }
      return
    }
    // The draft is now based on what was sent, with no unsent changes
    // (unless the client typed on while it was sending)
    const stillSame = JSON.stringify(latest.current.data) === JSON.stringify(data)
    saveDraft(userId, { data: latest.current.data, base: newSentAt, changed: !stillSame })
    if (!mounted.current) return
    setSending(false)
    setSentAt(newSentAt)
    setBase(newSentAt)
    setChanged(!stillSame)
    moved.current = false
    setConfirmSend(false)
    setAnnouncement('Enviado al equipo MNL.')
  }
  function cancelSend() { moved.current = true; setConfirmSend(false) }
  function onSendConfirmKey(e: KeyboardEvent) {
    if (e.key === 'Escape') cancelSend()
  }

  /* "Borrar todo y empezar de nuevo": asked inside the page. Clears only
     this device's draft: an empty draft, based on what was sent and marked
     as changed, so what was sent doesn't come back on the next visit. */
  const movedClear = useRef(false)
  useEffect(() => {
    if (!movedClear.current) return
    if (confirming) cancelRef.current?.focus(); else clearRef.current?.focus()
  }, [confirming])
  function ask() { movedClear.current = true; setConfirming(true) }
  function cancel() { movedClear.current = true; setConfirming(false) }
  function onConfirmKey(e: KeyboardEvent) {
    if (e.key === 'Escape') cancel()
  }
  function clearAll() {
    window.clearTimeout(saveTimer.current)
    saveTimer.current = undefined
    const empty = emptyCv()
    setDatos(empty.d)
    setRows([])
    setCarta(empty.c)
    setBase(sentAt)
    setChanged(true)
    saveDraft(userId, { data: empty, base: sentAt, changed: true })
    movedClear.current = false
    setConfirming(false)
    setConfirmSend(false)
    setSendError('')
    headingRef.current?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' })
    setAnnouncement('Borrado en este dispositivo.')
  }

  const hoy = hoyNum()
  const r = analiza(rows, hoy)
  const done: Record<Step, boolean> = {
    1: datosDone(datos),
    2: periodosDone(rows, hoy),
    3: cartaDone(carta),
    4: enviarDone(sentAt, changed),
  }
  const sentText = sentAt ? formatBerlinDateTime(sentAt) : ''

  let body: ReactNode
  if (step === 1) {
    body = (
      <section className={styles.step} aria-labelledby="cv-paso1">
        <div className={styles.cover}>
          <p className={styles.coverText}>
            Llénalo en español. De aquí sale tu <b lang="de">Lebenslauf</b> en el formato exacto
            que exige la autoridad alemana, y tu <b>carta de presentación</b> para postular a
            hospitales. Lo que escribas se guarda en este dispositivo mientras lo completas.
          </p>
        </div>
        <StepHead id="cv-paso1" num="Paso 1" title="Mis datos" headingRef={headingRef}>
          Van en el encabezado del currículum, como se acostumbra en Alemania.
        </StepHead>
        <div className={styles.fields}>
          {DATOS.map(([k, label, placeholder, type]) => (
            <div className={styles.field} key={k}>
              <label className={styles.fieldLabel} htmlFor={'d_' + k}>{label}</label>
              <input
                className={styles.input} id={'d_' + k} type={type} maxLength={FIELD_MAX}
                placeholder={placeholder} value={datos[k] ?? ''}
                onChange={(e) => setDato(k, e.target.value)}
              />
            </div>
          ))}
        </div>
      </section>
    )
  } else if (step === 2) {
    body = (
      <section className={styles.step} aria-labelledby="cv-paso2">
        <StepHead id="cv-paso2" num="Paso 2" title="Mi vida, mes por mes" headingRef={headingRef}>
          Aquí está lo importante y es lo que más expedientes frena: la autoridad exige un
          currículum <b>sin un solo hueco</b>. Cada mes desde que saliste del colegio hasta hoy
          tiene que estar explicado. Estudiar, trabajar, estar desempleado, cuidar a alguien,
          estar enfermo, viajar — todo cuenta y todo se escribe. Un vacío sin explicar no se lee
          como «no pasó nada», se lee como «falta información».
        </StepHead>

        {rows.length ? (
          rows.map((p, i) => (
            <PeriodCell
              key={p.id} p={p} n={i + 1}
              onField={(k, v) => setField(p.id, k, v)}
              onRemove={() => removePeriod(p.id)}
            />
          ))
        ) : (
          <p className={styles.empty}>
            Todavía no has añadido ningún periodo. Empieza por el colegio o por el inicio de la carrera.
          </p>
        )}

        <div className={styles.toolbar}>
          <button type="button" className={board.smallBtn} ref={addRef} onClick={addPeriod}>
            Añadir un periodo
          </button>
        </div>

        <GapCells r={r} />
      </section>
    )
  } else if (step === 3) {
    body = (
      <section className={styles.step} aria-labelledby="cv-paso3">
        <StepHead id="cv-paso3" num="Paso 3" title="Para mi carta de presentación" headingRef={headingRef}>
          No escribas una carta. Contesta estas seis preguntas con naturalidad, como si me lo
          contaras hablando. Con eso se arma después una carta en el estilo alemán, que es más
          sobrio y directo de lo que acostumbramos.
        </StepHead>
        <div className={styles.fields}>
          {PREGUNTAS.map(([k, q, placeholder]) => (
            <div className={styles.field} key={k}>
              <label className={styles.fieldLabel} htmlFor={k}>{q}</label>
              <textarea
                className={styles.textarea} id={k} maxLength={ANSWER_MAX}
                placeholder={placeholder} value={carta[k] ?? ''}
                onChange={(e) => setRespuesta(k, e.target.value)}
              />
            </div>
          ))}
        </div>
      </section>
    )
  } else {
    body = (
      <section className={styles.step} aria-labelledby="cv-paso4">
        <StepHead id="cv-paso4" num="Paso 4" title="Mandárselo al equipo MNL" headingRef={headingRef}>
          Cuando esté completo y sin huecos, pulsa el botón. Tu información le llega al equipo
          MNL, que te prepara el currículum y la carta en alemán.
        </StepHead>

        {sentAt && (
          /* Hecho when what is on screen is what was sent */
          <p className={styles.sent + (changed ? '' : ' ' + styles.isHecho)}>
            Enviado al equipo MNL el <time dateTime={sentAt}>{sentText}</time>
          </p>
        )}
        {changed && <p className={styles.notice}>{UNSENT}</p>}

        <div className={styles.toolbar}>
          {!confirmSend && (
            <button
              type="button" className={board.primaryBtn} ref={sendRef}
              onClick={() => void send(false)} disabled={sending}
            >
              {sending ? 'Enviando…' : SEND_LABEL}
            </button>
          )}
          {!confirming && (
            <button type="button" className={board.smallBtn} ref={clearRef} onClick={ask}>
              Borrar todo y empezar de nuevo
            </button>
          )}
        </div>

        {confirmSend && sentAt && (
          <div className={board.confirm + ' ' + styles.confirm} role="group" aria-label="Confirmar envío" onKeyDown={onSendConfirmKey}>
            <p className={board.confirmText}>Reemplaza el texto que enviaste el {sentText}.</p>
            <div className={board.confirmBtns}>
              <button type="button" className={board.dangerBtn} onClick={() => void send(true)} disabled={sending}>
                {sending ? 'Enviando…' : 'Sí, reemplazar'}
              </button>
              <button type="button" className={board.smallBtn} ref={sendCancelRef} onClick={cancelSend} disabled={sending}>
                Cancelar
              </button>
            </div>
          </div>
        )}

        {confirming && (
          <div className={board.confirm + ' ' + styles.confirm} role="group" aria-label="Confirmar borrado" onKeyDown={onConfirmKey}>
            <p className={board.confirmText}>
              Se borra todo lo que has escrito en este dispositivo.
              {sentAt && ' Lo que ya enviaste se queda con el equipo MNL.'} ¿Seguro?
            </p>
            <div className={board.confirmBtns}>
              <button type="button" className={board.dangerBtn} onClick={clearAll}>Sí, borrar todo</button>
              <button type="button" className={board.smallBtn} ref={cancelRef} onClick={cancel}>Cancelar</button>
            </div>
          </div>
        )}

        <div className={board.live + ' ' + styles.live} aria-live="assertive">
          {sendError && <p className={board.error}>{sendError}</p>}
        </div>
      </section>
    )
  }

  const prev = step > 1 ? ((step - 1) as Step) : null
  const next = step < 4 ? ((step + 1) as Step) : null

  return (
    <div className={styles.form}>
      <span className="sr-only" role="status">{announcement}</span>
      <StepBar current={step} done={done} />
      {openedChanged && changed && step !== 4 && <p className={styles.notice}>{UNSENT}</p>}

      {body}

      <nav className={styles.pager} aria-label="Pasos anterior y siguiente">
        {prev ? (
          <Link className={board.smallBtn} to={stepPath(prev)}>
            <span aria-hidden="true">←</span>Anterior<span className="sr-only">: {STEP_NAMES[prev]}</span>
          </Link>
        ) : <span />}
        <span className={styles.saved + (savedNote ? ' ' + styles.isDone : '')} aria-live="polite">{savedNote}</span>
        {next && (
          <Link className={board.primaryBtn} to={stepPath(next)}>
            Siguiente<span className="sr-only">: {STEP_NAMES[next]}</span><span aria-hidden="true">→</span>
          </Link>
        )}
      </nav>

      <footer className={styles.footer}>
        <p>
          <b>Medical Network LATAM</b> · El requisito de currículum sin lagunas es literal de la
          autoridad alemana.
        </p>
        <p>Lo que escribas aquí se queda en este dispositivo hasta que lo envíes al equipo MNL.</p>
      </footer>
    </div>
  )
}

/** The step bar: four black cells; the step the client is on in Para ti,
    finished steps in Hecho with a ✓ and "completo" for screen readers. It
    never blocks: every step can be opened. Arrow keys move between the
    links (Tab still works as usual). */
function StepBar({ current, done }: { current: Step; done: Record<Step, boolean> }) {
  const listRef = useRef<HTMLOListElement>(null)
  function onKeyDown(e: KeyboardEvent<HTMLOListElement>) {
    const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End']
    if (!keys.includes(e.key)) return
    const links = [...(listRef.current?.querySelectorAll('a') ?? [])]
    const at = links.indexOf(document.activeElement as HTMLAnchorElement)
    if (at < 0) return
    e.preventDefault()
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? links.length - 1
      : (at + (e.key === 'ArrowRight' ? 1 : -1) + links.length) % links.length
    links[to].focus()
  }
  return (
    <nav className={styles.stepBar} aria-label="Pasos del currículum">
      <ol className={styles.stepList} ref={listRef} onKeyDown={onKeyDown}>
        {STEPS.map((s) => {
          const isCurrent = s === current
          return (
            <li key={s}>
              <Link
                className={styles.stepLink + (isCurrent ? ' ' + styles.isCurrent : done[s] ? ' ' + styles.isDone : '')}
                to={stepPath(s)} aria-current={isCurrent ? 'step' : undefined}
              >
                <span className={styles.stepNum}>{s}</span>
                <span className={styles.stepLinkName}>{STEP_NAMES[s]}</span>
                {done[s] && <><span className={styles.stepCheck} aria-hidden="true">✓</span><span className="sr-only">, completo</span></>}
              </Link>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/** A step's head: a black cell with "PASO 1" over "mis datos.", and its
    explanation (the owner's words) */
function StepHead({ id, num, title, headingRef, children }: {
  id: string
  num: string
  title: string
  headingRef: RefObject<HTMLHeadingElement | null>
  children: ReactNode
}) {
  return (
    <div className={styles.stepHead}>
      <h2 className={styles.stepTitle} id={id} ref={headingRef} tabIndex={-1}>
        <span className={board.label}>{num}</span>{' '}
        <span className={styles.stepName}>{title}<span aria-hidden="true">.</span></span>
      </h2>
      <p className={styles.stepText}>{children}</p>
    </div>
  )
}

/** One period of Paso 2: every label above its field, one under another */
function PeriodCell({ p, n, onField, onRemove }: {
  p: Row
  n: number
  onField: (k: keyof CvPeriod, v: string) => void
  onRemove: () => void
}) {
  const base = 'per-' + p.id
  function text(k: keyof CvPeriod, label: string, placeholder: string) {
    return (
      <div className={styles.field}>
        <label className={styles.fieldLabel} htmlFor={base + '-' + k}>{label}</label>
        <input
          className={styles.input} id={base + '-' + k} type="text" maxLength={FIELD_MAX}
          placeholder={placeholder} value={p[k]}
          onChange={(e) => onField(k, e.target.value)}
        />
      </div>
    )
  }

  return (
    <div className={styles.period} role="group" aria-labelledby={base + '-n'}>
      <div className={styles.periodTop}>
        <span className={board.label} id={base + '-n'}>Periodo {n}</span>
        <button type="button" className={board.smallBtn} onClick={onRemove}>
          Quitar<span className="sr-only"> el periodo {n}</span>
        </button>
      </div>
      <div className={styles.fields}>
        <div className={styles.field}>
          <label className={styles.fieldLabel} htmlFor={base + '-desde'}>Desde</label>
          <input
            className={styles.input} id={base + '-desde'} type="month"
            value={p.desde} onChange={(e) => onField('desde', e.target.value)}
          />
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel} htmlFor={base + '-hasta'}>Hasta</label>
          <input
            className={styles.input} id={base + '-hasta'} type="month"
            aria-describedby={base + '-hasta-hint'}
            value={p.hasta} onChange={(e) => onField('hasta', e.target.value)}
          />
          <p className={styles.hint} id={base + '-hasta-hint'}>Déjalo vacío si sigue hasta hoy.</p>
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel} htmlFor={base + '-tipo'}>Qué era</label>
          <select
            className={styles.select} id={base + '-tipo'}
            value={p.tipo} onChange={(e) => onField('tipo', e.target.value)}
          >
            {TIPOS.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </select>
        </div>
        {text('titulo', 'Título, puesto o cargo', 'Médico residente de urología')}
        {text('donde', 'Dónde (institución o empresa)', 'Hospital Carlos Andrade Marín')}
        {text('ciudad', 'Ciudad y país', 'Quito, Ecuador')}
        <div className={styles.field}>
          <label className={styles.fieldLabel} htmlFor={base + '-detalle'}>Detalle breve (opcional)</label>
          <input
            className={styles.input} id={base + '-detalle'} type="text" maxLength={DETALLE_MAX}
            placeholder="Una línea: qué hacías, qué aprendiste" value={p.detalle}
            onChange={(e) => onField('detalle', e.target.value)}
          />
        </div>
      </div>
    </div>
  )
}

/** The gap check under the periods, and its timeline bar */
function GapCells({ r }: { r: ReturnType<typeof analiza> }) {
  if (r.vacio) {
    return (
      <div className={styles.check}>
        <p className={styles.checkLead}>Todavía no puedo revisar</p>
        <p>Añade tus periodos con sus fechas y aquí te aviso si queda algún mes sin explicar.</p>
      </div>
    )
  }

  /* The bar: one block per run of covered or uncovered months, as wide as
     its share of the months (React's style prop, allowed by the CSP) */
  const runs: Array<{ covered: boolean; n: number }> = []
  for (const c of r.tramos) {
    const last = runs[runs.length - 1]
    if (last && last.covered === c) last.n++
    else runs.push({ covered: c, n: 1 })
  }

  return (
    <>
      {r.sinFecha > 0 && (
        <div className={styles.check}>
          <p className={styles.checkLead}>
            {r.sinFecha}{r.sinFecha === 1 ? ' periodo sin fecha de inicio' : ' periodos sin fecha de inicio'}
          </p>
          <p>Ponles la fecha para que pueda revisarlos.</p>
        </div>
      )}
      {r.huecos.length > 0 ? (
        <div className={styles.check + ' ' + styles.isAlerta}>
          <p className={styles.checkLead}>Te faltan meses por explicar</p>
          <p>
            La autoridad alemana exige que no haya ni un mes en blanco. Añade un periodo que cubra
            esto, aunque sea «sin empleo», «enfermedad» o «viaje»:
          </p>
          <ul className={styles.gaps}>
            {r.huecos.map((g) => {
              const n = g[1] - g[0] + 1
              return (
                <li key={g[0]}>
                  <b>{deNum(g[0]) + (n > 1 ? ' – ' + deNum(g[1]) : '')}</b> · {meses(n)}
                </li>
              )
            })}
          </ul>
        </div>
      ) : r.sinFecha === 0 ? (
        <div className={styles.check + ' ' + styles.isHecho}>
          <p className={styles.checkLead}>Sin huecos</p>
          <p>
            Tu historial cubre cada mes desde {deNum(r.ini)} hasta hoy. Esto es justo lo que pide
            la autoridad.
          </p>
        </div>
      ) : null}

      {/* The list above says the same in words */}
      <div className={styles.line} aria-hidden="true">
        <div className={styles.bar}>
          {runs.map((run, i) => (
            <span
              key={i}
              className={run.covered ? styles.barCovered : styles.barGap}
              style={{ flexGrow: run.n }}
            />
          ))}
        </div>
        <div className={styles.axis}>
          <span>{deNum(r.ini)}</span>
          <span>hoy</span>
        </div>
      </div>
    </>
  )
}
