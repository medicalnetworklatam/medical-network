import { useEffect, useRef, useState } from 'react'
import AdminClientPage from './AdminClientPage.tsx'
import { supabase } from '../lib/supabase.ts'
import { dataErrorMessage, NOT_ALLOWED } from '../lib/dataErrors.ts'
import { formatBerlinDateTime } from '../lib/berlinTime.ts'
import styles from './Admin.module.css'

/** /admin/clientes/<id>/curriculum: the text this client sent from "Mi
    currículum" (DECISIONS.md, 30 Nov 2026; table cv_submissions,
    migration 10). Shown as plain text with its line breaks, never as HTML,
    with its date (German time), "Copiar" and "Eliminar" (asked inside the
    page first, in Alerta). Admins only read and delete: they never write a
    client's text, and only ever see what was sent (the client's unsent
    changes stay on their device). Drawn only once the client is loaded
    and isn't an admin account (AdminClientPage.tsx). The browser tab's
    title stays generic. */
export default function AdminClienteCurriculum() {
  return (
    <AdminClientPage section={{ title: 'Currículum' }} refresh>
      {({ clientId, client, attempt, loading, setBusy }) => (
        <AdminCv
          clientId={clientId} isFree={client.plan === 'free'}
          attempt={attempt} disabled={loading} setBusy={setBusy}
        />
      )}
    </AdminClientPage>
  )
}

interface Submission {
  body: string
  sent_at: string
}

const COPIED = 'Copiado.'
const COPY_BY_HAND = 'No se pudo copiar: selecciona el texto y cópialo a mano.'

function AdminCv({ clientId, isFree, attempt, disabled, setBusy }: {
  clientId: string
  isFree: boolean
  /** Goes up with every "Actualizar": load again */
  attempt: number
  disabled: boolean
  setBusy: (busy: boolean) => void
}) {
  /* undefined = loading, null = nothing sent */
  const [row, setRow] = useState<Submission | null | undefined>(undefined)
  const [loadError, setLoadError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [copyNote, setCopyNote] = useState('')
  const headingRef = useRef<HTMLHeadingElement>(null)
  const textRef = useRef<HTMLDivElement>(null)
  const deleteRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  useEffect(() => {
    if (!supabase) return
    const db = supabase
    let cancelled = false
    async function load() {
      try {
        const { data, error } = await db.from('cv_submissions').select('body, sent_at')
          .eq('user_id', clientId).maybeSingle<Submission>()
        if (cancelled) return
        if (error) { setLoadError(dataErrorMessage(error)); return }
        setRow(data ?? null)
        setLoadError('')
        setConfirming(false)
        setCopyNote('')
      } catch (err) {
        if (!cancelled) setLoadError(dataErrorMessage(err))
      }
    }
    void load()
    return () => { cancelled = true }
  }, [clientId, attempt])

  /* The question opens: focus on "Cancelar"; it closes: back on "Eliminar" */
  const moved = useRef(false)
  useEffect(() => {
    if (!moved.current) return
    if (confirming) cancelRef.current?.focus(); else deleteRef.current?.focus()
  }, [confirming])

  /* "Copiar": the clipboard; if the browser refuses, the text is selected
     so it can be copied by hand */
  function copy() {
    if (!row) return
    const selectText = () => {
      const el = textRef.current
      const selection = window.getSelection()
      if (!el || !selection) return
      const range = document.createRange()
      range.selectNodeContents(el)
      selection.removeAllRanges()
      selection.addRange(range)
    }
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(row.body).then(
        () => { if (mounted.current) setCopyNote(COPIED) },
        () => { if (mounted.current) { selectText(); setCopyNote(COPY_BY_HAND) } },
      )
    } else {
      selectText()
      setCopyNote(COPY_BY_HAND)
    }
  }

  async function remove() {
    if (!supabase || deleting) return
    setDeleting(true)
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const { data, error } = await supabase.from('cv_submissions').delete()
        .eq('user_id', clientId).select('user_id').maybeSingle()
      if (error) throw error
      if (!mounted.current) return
      if (!data) {
        setError('No se pudo eliminar. Puede que ya no exista: pulsa «Actualizar».')
      } else {
        setRow(null)
        setConfirming(false)
        moved.current = false
        setCopyNote('')
        setStatus('Eliminado. El cliente puede enviar su información otra vez.')
        headingRef.current?.focus()
      }
    } catch (err) {
      if (mounted.current) {
        setError((err as { code?: string } | null)?.code === NOT_ALLOWED
          ? 'No tienes permiso para eliminar este texto.'
          : 'No se pudo eliminar. ' + dataErrorMessage(err))
      }
    } finally {
      if (mounted.current) setDeleting(false)
      setBusy(false)
    }
  }

  const waiting = disabled || deleting || !supabase
  const when = row ? formatBerlinDateTime(row.sent_at) : ''

  return (
    /* Wide screens: the date and buttons on the left, the text on the
       right. Up to 900px, one under the other. */
    <section className={styles.docsGrid} aria-labelledby="cv-heading" aria-busy={row === undefined}>
      <div className={styles.docsSide}>
        <h2 className={styles.sectionTitle} id="cv-heading" ref={headingRef} tabIndex={-1}>
          Texto del currículum
        </h2>
        <p className={styles.hint}>
          Lo que el cliente envió desde «Mi currículum», tal cual. Sus cambios sin enviar no llegan aquí.
          {isFree && <> Con el plan gratis, el cliente no ve ni cambia su texto.</>}
        </p>

        {row && (
          <>
            <p className={styles.note}>
              Enviado el <time dateTime={row.sent_at}>{when}</time> (hora de Alemania)
            </p>
            {confirming ? (
              <div className={styles.confirm} role="group" aria-label="Confirmar eliminación"
                onKeyDown={(e) => { if (e.key === 'Escape') { moved.current = true; setConfirming(false) } }}>
                <p className={styles.confirmText}>
                  ¿Eliminar el texto enviado el {when}? El cliente podrá enviarlo otra vez.
                </p>
                <div className={styles.confirmBtns}>
                  <button type="button" className={styles.primaryBtn} onClick={() => void remove()} disabled={waiting}>
                    {deleting ? 'Eliminando…' : 'Sí, eliminar'}
                  </button>
                  <button type="button" className={styles.smallBtn} ref={cancelRef}
                    onClick={() => { moved.current = true; setConfirming(false) }} disabled={deleting}>
                    Cancelar
                  </button>
                </div>
              </div>
            ) : (
              <div className={styles.formBtns}>
                <button type="button" className={styles.primaryBtn} onClick={copy}>Copiar</button>
                <button type="button" className={styles.smallBtn} ref={deleteRef}
                  onClick={() => { moved.current = true; setConfirming(true); setStatus('') }} disabled={waiting}>
                  Eliminar
                </button>
                <span className={styles.savedNote} aria-live="polite">{copyNote === COPIED ? copyNote : ''}</span>
              </div>
            )}
            {copyNote === COPY_BY_HAND && <p className={styles.notice}>{copyNote}</p>}
          </>
        )}

        <div className={styles.live} aria-live="assertive">
          {error && <p className={styles.error}>{error}</p>}
        </div>
        <div className={styles.live} role="status">
          {status && <p className={styles.notice}>{status}</p>}
        </div>
      </div>

      <div className={styles.docsList}>
        {loadError && (
          <div className={styles.message + ' ' + styles.isError} role="alert">
            <p>No se pudo cargar el texto. {loadError}</p>
          </div>
        )}
        {row === undefined ? (
          !loadError && <p className={styles.note} role="status">Cargando…</p>
        ) : row === null ? (
          <p className={styles.note}>Este cliente todavía no ha enviado su currículum.</p>
        ) : (
          /* Plain text with its line breaks (never HTML) */
          <div className={styles.cvText} ref={textRef}>{row.body}</div>
        )}
      </div>
    </section>
  )
}
