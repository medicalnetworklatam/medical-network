/* The CALCULATION of the owner's diagnostic (/admin/diagnostico): from the
   answers to the report. Ported line by line from the owner's file of
   15 Dec 2026 (its analizar() and calcularCapital()), so the same answers
   give the same months, euros, dates and texts. The content it uses
   (questions, fees, months, texts) is in src/content/diagnostico.ts.

   Everything here is a pure function: it only looks at what it is given
   (the answers, the city size, the months typed by hand, today's date) and
   never touches the page, the browser's storage or the network. That is
   what lets tests/diagnostico.test.ts check it without a browser. */

import {
  AREAS, BE_TOPE, CLAVE_FASE, COLCHON_PUESTO, COSTOS, CUANDO, FASES, GANTT, LAND, LAND_POR_DEFECTO,
  MARCAS, MESES, MESES_MANUAL_LIMITES, PARALELO, PARTIDAS, PLAZOS, PRIORIDADES, PUNTAJES, RITMO,
  SPERR_ANUAL, TASAS_FALTA_COMPROBAR, TEXTOS, TRAMOS, VIDA_POR_MES, VISA_TRAMITE, nombreLand,
  type Fase, type Land, type Marca, type Rango, type Regla, type Respuestas, type Tasa, type Tier,
} from '../content/diagnostico.ts'

/* ===========================================================================
   Formats (exactly as the owner's file)
   =========================================================================== */

/** "m" months after the first day of `fecha`'s month: "agosto 2027" */
export function sumarMeses(fecha: Date, m: number): string {
  const d = new Date(fecha.getFullYear(), fecha.getMonth() + Math.round(m), 1)
  return MESES[d.getMonth()] + ' ' + d.getFullYear()
}

/** 11904 → "11.904 €" */
export const eur = (n: number): string => n.toLocaleString('de-DE') + ' €'

/** "420 €", or "400 € – 430 €" */
export const rango = (min: number, max: number): string => (min === max ? eur(min) : eur(min) + ' – ' + eur(max))

/** The Land's data for a state code (an unknown code gets the default) */
export const landDe = (code: string): Land => LAND[code] || LAND[LAND_POR_DEFECTO]

/* ===========================================================================
   Types of the result
   =========================================================================== */

/** One row of the timeline ("Mi ruta planeada") */
export interface FilaGantt {
  name: string
  /** Months from today; missing on a row with only a word in it */
  start?: number
  end?: number
  done?: boolean
  current?: boolean
  na?: boolean
  /** The word shown instead of a bar ("Bescheid recibido") */
  chip?: string
  /** Small line under the name */
  note?: string
  /** The bar's kind on the "En paralelo" rows */
  tone?: 'par' | 'hecho'
  /** The phase's number (main rows only) */
  n?: number
}

/** A stretch of "¿De dónde sale ese tiempo?": its name and months */
export interface Tramo {
  l: string
  m: number
}

/** Paid from savings ("capital") or once the salary comes in ("sueldo") */
export type FaseDinero = 'capital' | 'sueldo'

/** One line of the budget: with its euros, or a fee "a confirmar" */
export type Partida =
  | { l: string; fase: FaseDinero; nota?: string; pendiente: true }
  | {
    l: string; fase: FaseDinero; nota?: string; pendiente?: undefined; min: number; max: number
    src?: string; estimado?: boolean; texto?: string; revisar?: boolean
  }

export interface Presupuesto {
  items: Partida[]
  mesesBolsilloMin: number
  mesesBolsilloMax: number
  /** Months without salary after the Berufserlaubnis's 2-year limit */
  mesesHuecoMin: number
  mesesHuecoMax: number
  mesesSueldo: number
  conSueldo: boolean
  quiereBE: boolean
  beYa: number
  beVentana: number
  ingresoMes: number | null
  vidaTiers: Readonly<Record<Tier, Rango>>
  necesitaVisa: boolean
  sperr: Rango | null
  visa16d: boolean
  visa16f: boolean
  enAlemania: boolean
  llegadaMin: number
  llegadaMax: number
  /** The state's German name */
  bundesland: string
  tasasComprobadas: boolean
}

export interface Calificacion {
  area: string
  score: number
  rec: string
}

export interface TareaParalela {
  n: string
  c: string
  d: string
}

export interface Prioridad {
  t: string
  d: string
}

export interface Analisis {
  rem: Record<number | 'adm' | 'acuse', Rango>
  done: Record<number, boolean>
  actual: number
  totalMin: number
  totalMax: number
  prio: Prioridad[]
  paralelo: TareaParalela[]
  alertaB2: boolean
  axisMax: number
  mainRows: FilaGantt[]
  parRows: FilaGantt[]
  seg: Tramo[]
  segTotal: number
  kpNeeded: boolean
  kpAsumida: boolean
  budget: Presupuesto
  califs: Calificacion[]
  overall: number
  landRev: Rango
  nombreRev: string
  viaGut: boolean
  ingresoMes: number | null
  ingresoMin: number | null
  ingresoMax: number | null
  conSueldo: boolean
  quiereBE: boolean
  beYa: number
  beVentana: number
  finBEMin: number | null
  finBEMax: number | null
  llegadaMin: number
  llegadaMax: number
  visa16d: boolean
  visa16f: boolean
  fspInscribe: 'admision' | 'acuse' | null
  conFicha: boolean
  reglas: readonly Regla[] | null
  ficha: string | null
  tasasComprobadas: boolean
  admRev: Rango
  admPublicado: boolean
  admTexto: string | null
  extra: { llegada: Rango; fspEnd: Rango; admision: Rango }
}

/* ===========================================================================
   The calculation
   =========================================================================== */

/** Under this many months, a stretch counts as nothing (no bar, no row) */
const CASI_CERO = 0.3
/** Under this many months, a stretch of "¿De dónde sale ese tiempo?" isn't shown */
const TRAMO_MINIMO = 0.05

/** The owner's analizar(): the answers → phases, months, timeline,
    budget, scores, priorities. Same results as his file. */
export function analizar(a: Respuestas): Analisis {
  const mult = RITMO[a.horas] || 1
  const scale = (r: Rango, f = 1): Rango => [r[0] * f, r[1] * f]
  const exp = (r: Rango) => (r[0] + r[1]) / 2
  const nivelB2 = ['B2', 'C1', 'FSP aprobado'].includes(a.nivel)
  const enAlemania = a.ubicacion === 'Ya vivo en Alemania'
  const visaLista = ['Ya tengo permiso', 'Ciudadanía UE'].includes(a.visa)
  const necesitaVisa = !enAlemania && !visaLista
  /* The visa's route (a guide, not visa advice):
     - §16f (language course): only to learn German up to B1. For someone
       with A1/A2 who takes the course in Germany: they can arrive before
       applying.
     - §16d (recognition measure): B1 or more. The embassy asks for a letter
       from the authority; the Eingangsbestätigung is NOT enough. */
  const nivelBajo = ['Ninguno/A1', 'A2'].includes(a.nivel)
  const visa16f = necesitaVisa && nivelBajo && a.cursoIdioma === 'En Alemania'
  const visa16d = necesitaVisa && !visa16f
  const viviendaOk = enAlemania || a.vivienda === 'Sí, resuelta'
  /* The route (reform of 01/11/2026): the Kenntnisprüfung is the rule; the
     Gutachten only if the doctor asks and pays for it. "Aún no lo decido"
     calculates the main route with the KP and compares both separately. */
  const viaGut = a.via === 'Gutachten (evaluación de equivalencia)'
  const land = landDe(a.bundesland)
  const landNombre = nombreLand(a.bundesland)
  const conFicha = !!land.reglas
  const tasasComprobadas = !TASAS_FALTA_COMPROBAR.includes(a.bundesland)
  /* In Berlin the B2 can be sent after applying */
  const b2AntesDePresentar = land.b2AlPresentar !== false
  const regla = (k: string) => (land.reglas ? land.reglas.find((x) => x.k === k)?.d : undefined)
  const reglaVisa = land.reglas ? land.reglas.find((x) => x.k === 'visa') : undefined
  const cartaVisaConAdmision = !!(reglaVisa && reglaVisa.m === 'FREIBURG')
  /* Berlin published (by e-mail, 03/12/2026) its months to the admission: revKP */
  const revLand = viaGut ? land.rev : (land.revKP || PLAZOS.revKP)
  const nombreRev = viaGut ? GANTT.revisionGutachten : GANTT.revisionKp
  const kpNeeded = a.kp !== 'No me la exigen (equivalencia)'
  const kpAsumida = viaGut && kpNeeded && a.kp === 'No aplica aún' && a.solicitud !== 'Bescheid recibido'

  /* The Berufserlaubnis and its 2-year limit in all of Germany (§ 10 Abs. 2
     BÄO). beVentana = months that can still be granted. With 0 there is no
     salary before the Approbation. */
  const quiereBE = a.berufserlaubnis !== 'No'
  const beYa = Math.min(BE_TOPE, parseInt(a.beMeses, 10) || 0)
  const beVentana = BE_TOPE - beYa
  const conSueldo = quiereBE && beVentana > 0

  const alemanBase = PLAZOS.aleman[a.nivel] || [0, 0]
  const docBase = PLAZOS.documentos[a.documentos] || [0, 0]
  const solBase: Rango = ['Presentada, esperando', 'Bescheid recibido'].includes(a.solicitud) ? [0, 0] : PLAZOS.solicitud
  const { factor, minimo } = PLAZOS.revisionEnCurso
  const reviewBase: Rango = a.solicitud === 'Bescheid recibido' ? [0, 0]
    : a.solicitud === 'Presentada, esperando'
      ? [Math.max(minimo[0], Math.round(revLand[0] * factor[0])), Math.max(minimo[1], Math.round(revLand[1] * factor[1]))]
      : revLand
  const fspEnLista = !!land.fspEspera && ['No iniciado', 'Preparando'].includes(a.fsp)
  const fspBase: Rango = fspEnLista && land.fspEspera ? land.fspEspera : (PLAZOS.fsp[a.fsp] || [0, 0])
  /* The admission: the authority reviews the application and books the FSP
     (only where the authority books it). The owner's estimate, except in
     Berlin, where the LAGeSo gave its months by e-mail. */
  const admNueva = land.admRango || PLAZOS.admision
  const admBase: Rango = a.solicitud === 'Bescheid recibido' ? [0, 0] : a.solicitud === 'Presentada, esperando' ? [PLAZOS.admisionEnCurso, admNueva[1]] : admNueva
  /* Berlin: the FSP is requested with the LAGeSo's acknowledgement */
  const acuseR = land.acuseRango || PLAZOS.acuse
  const acuseBase: Rango = a.solicitud === 'Bescheid recibido' ? [0, 0] : a.solicitud === 'Presentada, esperando' ? [0, acuseR[1]] : acuseR
  const kpEnLista = !!land.kpEspera && ['No aplica aún', 'Preparando'].includes(a.kp)
  const kpBase: Rango = !kpNeeded ? [0, 0]
    : kpEnLista && land.kpEspera ? land.kpEspera
      : (PLAZOS.kp[a.kp] || PLAZOS.kpPorDefecto)
  /* With an official waiting list, more study hours don't shorten the FSP or the KP */
  const multFsp = fspEnLista ? 1 : mult
  const multKp = kpEnLista ? 1 : mult

  const rem: Analisis['rem'] = {
    1: docBase, 2: scale(alemanBase, mult), 3: solBase, 4: reviewBase, 5: scale(fspBase, multFsp),
    6: scale(kpBase, multKp), 7: PLAZOS.approbation, adm: admBase, acuse: acuseBase,
  }

  const docsDone = a.documentos === 'Completo y verificado'
  const applied = ['Presentada, esperando', 'Bescheid recibido'].includes(a.solicitud)
  const bescheidDone = a.solicitud === 'Bescheid recibido'
  const fspDone = a.fsp === 'Aprobado'
  const kpActuallyDone = a.kp === 'Aprobado'

  const done: Record<number, boolean> = {}
  done[6] = kpActuallyDone || !kpNeeded
  done[5] = fspDone || kpActuallyDone
  done[4] = bescheidDone
  done[3] = applied
  done[1] = docsDone || done[3]
  done[2] = nivelB2 || (b2AntesDePresentar && done[3])
  done[7] = false

  const spine = [1, 2, 3, 4, 5, 6, 7]
  const actual = spine.find((n) => !done[n]) || 7

  /* The timeline. The FSP doesn't wait for the Gutachten's Bescheid; the
     Bescheid only decides the Kenntnisprüfung and the final Approbation. */
  const calc = (sel: (r: Rango) => number, colchon: number) => {
    const v = (n: number) => (done[n] ? 0 : sel(rem[n]))
    const doc = v(1), aleman = v(2)
    const prep = b2AntesDePresentar ? Math.max(doc, aleman) : doc
    const submit = prep + v(3)
    const bescheidEnd = submit + v(4)
    /* The admission (in BW, when the RP books the FSP and sends the letter
       for the visa, §16d) */
    const admision = submit + sel(rem.adm)
    /* Arrival in Germany. While still in their country there's no cost of
       living in Germany and no FSP: the FSP is taken in person. */
    let visaDesde = 0, llegada = 0
    if (!enAlemania) {
      if (visa16f) { visaDesde = 0; llegada = sel(VISA_TRAMITE) }
      else if (visa16d) { visaDesde = admision; llegada = admision + sel(VISA_TRAMITE) }
      else { llegada = land.fspInscribe ? Math.max(admision, aleman) : Math.max(submit, aleman) } // has a permit: travels when needed
    }
    let fspStart: number, fspEnd: number
    if (done[5]) { fspStart = 0; fspEnd = 0 }
    else if (land.fspInscribe) {
      /* BW and Niedersachsen: the authority books it at admission. Berlin:
         the client books it with the LAGeSo's acknowledgement. The waiting
         list runs from the booking, even from abroad, but the exam can only
         be taken in Germany. */
      const inscripcion = land.fspInscribe === 'acuse' ? submit + sel(rem.acuse) : admision
      fspStart = Math.max(aleman, inscripcion)
      fspEnd = Math.max(fspStart + v(5), llegada + 0.5)
    } else {
      fspStart = Math.max(aleman, llegada)
      fspEnd = fspStart + v(5)
    }
    const ingreso = Math.max(fspEnd, llegada) + colchon
    /* The Berufserlaubnis ends: the limit runs from when it is granted (the first salary) */
    const finBE = ingreso + beVentana
    const kpStart = Math.max(bescheidEnd, fspEnd, llegada)
    const kpEnd = kpStart + v(6)
    const approbEnd = Math.max(bescheidEnd, kpEnd) + v(7)
    return { doc, aleman, prep, submit, bescheidEnd, admision, visaDesde, llegada, fspStart, fspEnd, ingreso, finBE, kpStart, kpEnd, approbEnd }
  }
  const lo = calc((r) => r[0], COLCHON_PUESTO[0])
  const hi = calc((r) => r[1], COLCHON_PUESTO[1])
  const t = calc(exp, (COLCHON_PUESTO[0] + COLCHON_PUESTO[1]) / 2)
  const totalMin = Math.round(lo.approbEnd), totalMax = Math.round(hi.approbEnd)

  const axisMax = Math.max(Math.ceil(Math.max(t.approbEnd, totalMax)), 1)
  const clip = (x: number) => Math.max(0, Math.min(axisMax, x))

  const winMain: Record<number, Rango> = {
    1: [0, t.doc], 2: [0, t.aleman], 3: [t.prep, t.submit],
    5: [t.fspStart, t.fspEnd], 6: [t.kpStart, t.kpEnd],
    7: [Math.max(t.bescheidEnd, t.kpEnd), t.approbEnd],
  }
  const mainRows: FilaGantt[] = [1, 2, 3, 5, 6, 7].map((n) => {
    const naKP = n === 6 && !kpNeeded
    const nota = n === 5 && !done[5] && conSueldo ? GANTT.notaFsp : ''
    return {
      n, name: FASES.find((f) => f.n === n)!.nombre + (n === 6 && kpAsumida ? GANTT.siGutachtenExige : ''),
      start: winMain[n][0], end: winMain[n][1], done: done[n] && !naKP, current: n === actual,
      na: naKP, chip: naKP ? GANTT.noAplicaEquivalencia : '', note: nota,
    }
  })

  const parRows: FilaGantt[] = []
  if (done[4]) parRows.push({ name: nombreRev, na: true, chip: GANTT.bescheidRecibido })
  else {
    parRows.push({
      name: nombreRev, start: clip(t.submit), end: clip(viaGut ? t.bescheidEnd : Math.max(t.bescheidEnd, t.admision)), tone: 'par',
      note: viaGut ? GANTT.notaGutachten
        : land.fspInscribe === 'admision' ? (cartaVisaConAdmision ? GANTT.notaInscribeVisa : GANTT.notaInscribe)
          : land.fspInscribe === 'acuse' ? (land.admNota || GANTT.notaAdmite)
            : GANTT.notaAdmite,
    })
  }
  if (conSueldo && !done[7] && t.approbEnd - t.ingreso > CASI_CERO) {
    const finTrabajo = Math.min(t.approbEnd, t.finBE)
    parRows.push({
      name: GANTT.trabajo, start: clip(t.ingreso), end: clip(finTrabajo), tone: 'hecho',
      note: beYa > 0 ? GANTT.notaQuedan(beVentana) : GANTT.notaMismoSueldo,
    })
    if (t.approbEnd - t.finBE > CASI_CERO) parRows.push({ name: GANTT.sinBerufserlaubnis, start: clip(t.finBE), end: clip(t.approbEnd), tone: 'par', note: GANTT.notaTope })
  } else {
    parRows.push({ name: GANTT.berufserlaubnis, na: true, chip: !quiereBE ? GANTT.descartada : (beVentana <= 0 ? GANTT.topeUsado : GANTT.requiereFsp) })
  }
  if (!enAlemania) {
    if (t.llegada > CASI_CERO) parRows.push({ name: GANTT.enMiPais, start: 0, end: clip(t.llegada), tone: 'par', note: GANTT.notaEnMiPais })
    if (!necesitaVisa) parRows.push({ name: GANTT.visa, na: true, chip: GANTT.resuelto })
    else {
      parRows.push({
        name: GANTT.visa + (visa16d ? GANTT.visa16d : GANTT.visa16f), start: clip(t.visaDesde), end: clip(Math.max(t.visaDesde + 0.5, t.llegada)), tone: 'par',
        note: visa16d ? GANTT.notaVisa16d : GANTT.notaVisa16f,
      })
    }
    if (viviendaOk) parRows.push({ name: GANTT.anmeldung, start: clip(t.llegada), end: clip(t.llegada + 0.5), tone: 'par', note: GANTT.notaViviendaResuelta })
    else parRows.push({ name: GANTT.viviendaAnmeldung, start: clip(Math.max(0, t.llegada - 1)), end: clip(t.llegada + 1), tone: 'par' })
  } else {
    parRows.push({ name: GANTT.visa, na: true, chip: GANTT.enAlemania })
    parRows.push({ name: GANTT.vivienda, na: true, chip: GANTT.resuelto })
  }
  if (a.hospitacion === 'Realizada') parRows.push({ name: GANTT.hospitationen, na: true, chip: GANTT.hecho })
  else {
    const hs = clip(Math.max(t.llegada, Math.min(t.submit, t.fspEnd)))
    parRows.push({ name: GANTT.hospitationen, start: hs, end: Math.max(hs + 1, clip(t.fspEnd)), tone: 'par' })
  }

  /* Where the time comes from: consecutive stretches of the critical path,
     adding up exactly to the total */
  const seg: Tramo[] = []
  const finKP = Math.max(t.bescheidEnd, t.kpEnd)
  if (t.submit > TRAMO_MINIMO) seg.push({ l: TRAMOS.solicitud, m: t.submit })
  if (t.fspEnd - t.submit > TRAMO_MINIMO) {
    seg.push({
      l: land.fspInscribe === 'admision' ? TRAMOS.admision : land.fspInscribe === 'acuse' ? TRAMOS.acuse : (enAlemania ? TRAMOS.fspEnAlemania : TRAMOS.fspDeFuera),
      m: t.fspEnd - t.submit,
    })
  }
  if (finKP - t.fspEnd > TRAMO_MINIMO) seg.push({ l: viaGut ? TRAMOS.kpGutachten : TRAMOS.kp, m: finKP - t.fspEnd })
  if (t.approbEnd - finKP > TRAMO_MINIMO) seg.push({ l: TRAMOS.approbation, m: t.approbEnd - finKP })
  const segTotal = seg.reduce((x, s) => x + s.m, 0) || 1

  /* Where the money comes from. Savings pay from arriving in Germany until
     the first salary. With the Berufserlaubnis the salary pays the cost of
     living, but ONLY while it lasts: if the Approbation comes after the
     2-year limit, the months between its end and the Approbation are paid
     from savings again (huecoDe). */
  type Cronologia = ReturnType<typeof calc>
  const finBolsilloDe = (c: Cronologia) => (conSueldo ? c.ingreso : c.approbEnd)
  const bolsilloDe = (c: Cronologia) => Math.max(0, finBolsilloDe(c) - c.llegada)
  const huecoDe = (c: Cronologia) => (conSueldo ? Math.max(0, c.approbEnd - Math.max(c.finBE, c.llegada)) : 0)
  const mesesBolsilloMin = Math.round(bolsilloDe(lo))
  const mesesBolsilloMax = Math.round(bolsilloDe(hi))
  const mesesHuecoMin = Math.round(huecoDe(lo))
  const mesesHuecoMax = Math.round(huecoDe(hi))
  const mesesSueldo = conSueldo ? Math.round(Math.max(0, Math.min(t.approbEnd, t.finBE) - t.ingreso)) : 0
  const ingresoMes = conSueldo ? t.ingreso : null

  /* The budget. A fee is paid from the salary only if it falls while there
     is a Berufserlaubnis. */
  const trasSueldo = (mes: number) => conSueldo && mes > t.ingreso && mes <= t.finBE
  const linea = (l: string, x: Tasa, fase: FaseDinero, revisar?: boolean): Partida => (x.ok
    ? { l, min: x.min, max: x.max, src: x.src, nota: x.nota, fase, revisar: !!revisar }
    : { l, pendiente: true, nota: x.nota, fase })

  const cursoBase = COSTOS.cursoAleman[a.nivel] || [0, 0]
  const items: Partida[] = []
  if (!docsDone) items.push({ l: land.copiaSimple ? PARTIDAS.traducciones : PARTIDAS.traduccionesApostillas, min: COSTOS.traducciones[0], max: COSTOS.traducciones[1], fase: 'capital' })
  if (!nivelB2) {
    items.push({ l: PARTIDAS.cursos, min: cursoBase[0], max: cursoBase[1], fase: 'capital' })
    items.push({ l: PARTIDAS.examenB2, min: COSTOS.examenB2[0], max: COSTOS.examenB2[1], fase: 'capital' })
  }
  if (!fspDone) {
    items.push({ l: PARTIDAS.preparacionFsp, min: COSTOS.preparacionFsp[0], max: COSTOS.preparacionFsp[1], fase: 'capital' })
    items.push(linea(PARTIDAS.tasaFsp(landNombre), land.fsp, 'capital', !tasasComprobadas))
  }
  if (kpNeeded && !kpActuallyDone) {
    const it = linea(PARTIDAS.tasaKp(landNombre, kpAsumida), land.kp, trasSueldo(t.kpStart) ? 'sueldo' : 'capital', !tasasComprobadas)
    if (!it.pendiente && kpAsumida) it.min = 0
    items.push(it)
  }
  if (!bescheidDone && viaGut) {
    if (land.gutPend) items.push({ l: PARTIDAS.peritaje(landNombre), pendiente: true, nota: land.gutPend, fase: 'capital' })
    else {
      const gut = land.gut || [0, 0]
      items.push({
        l: PARTIDAS.peritaje(landNombre), min: gut[0], max: gut[1], estimado: !land.gutTexto, texto: land.gutTexto, nota: land.gutNota,
        fase: trasSueldo(t.submit) ? 'sueldo' : 'capital',
      })
    }
  }
  const tasaApprob = (!viaGut && land.approbKP) ? land.approbKP : land.approb
  if (tasaApprob) items.push(linea(PARTIDAS.approbationLand(landNombre), tasaApprob, trasSueldo(t.approbEnd) ? 'sueldo' : 'capital'))
  else items.push({ l: PARTIDAS.approbation, min: COSTOS.approbation[0], max: COSTOS.approbation[1], estimado: true, fase: trasSueldo(t.approbEnd) ? 'sueldo' : 'capital' })
  if (land.be && conSueldo && !done[7]) {
    /* BW charges 250 € up to 1 year and 350 € above: with 12 months or less
       left it can only be the one up to 1 year */
    const beTasa: Tasa = (land.be.ok && land.be.min !== land.be.max && beVentana <= 12) ? { ...land.be, max: land.be.min } : land.be
    items.push(linea(PARTIDAS.berufserlaubnis(landNombre), beTasa, 'capital'))
  }
  if (necesitaVisa) items.push({ l: PARTIDAS.visa, min: COSTOS.visa[0], max: COSTOS.visa[1], fase: 'capital' })
  /* Sperrkonto: the embassy asks for a year's money blocked. It isn't added
     to the cost of living: it's the same money lived on after arriving. So
     the capital is whichever is LARGER, not the sum. */
  const sperr = necesitaVisa ? SPERR_ANUAL : null
  const llegadaMin = enAlemania ? 0 : Math.round(lo.llegada), llegadaMax = enAlemania ? 0 : Math.round(hi.llegada)
  const budget: Presupuesto = {
    items, mesesBolsilloMin, mesesBolsilloMax, mesesHuecoMin, mesesHuecoMax, mesesSueldo, conSueldo, quiereBE, beYa, beVentana,
    ingresoMes, vidaTiers: VIDA_POR_MES, necesitaVisa, sperr, visa16d, visa16f, enAlemania, llegadaMin, llegadaMax,
    bundesland: landNombre, tasasComprobadas,
  }

  /* The scores */
  const P = PUNTAJES
  const banda = (s: number) => (s >= P.bien ? 'bien' : s >= P.atencion ? 'atencion' : 'critico')
  const califs: Calificacion[] = []
  const nivelScore = P.nivel[a.nivel] + (['En mi país', 'En Alemania'].includes(a.cursoIdioma) ? P.bonoCurso : 0)
  const AI = AREAS.idioma
  califs.push({ area: AI.area, score: Math.min(100, nivelScore), rec: { bien: AI.bien, atencion: AI.atencion, critico: b2AntesDePresentar ? AI.critico : AI.criticoB2Despues }[banda(nivelScore)] })
  const docScore = P.documentos[a.documentos]
  const AD = AREAS.documentacion
  califs.push({ area: AD.area, score: docScore, rec: { bien: AD.bien, atencion: land.copiaSimple ? AD.atencionCopiaSimple : AD.atencion, critico: AD.critico }[banda(docScore)] })
  const tramScore = P.tramite[a.solicitud]
  califs.push({ area: AREAS.tramite.area, score: tramScore, rec: tramScore >= P.bien ? AREAS.tramite.bien : AREAS.tramite.otro })
  const exScore = fspDone && (kpActuallyDone || !kpNeeded) ? P.examenes.todoAprobado
    : fspDone ? P.examenes.fspAprobada
      : a.fsp === 'Fecha asignada' ? P.examenes.fechaAsignada
        : a.fsp === 'Preparando' ? P.examenes.preparando
          : P.examenes.otro
  const AE = AREAS.examenes
  califs.push({ area: AE.area, score: exScore, rec: AE[banda(exScore)] })
  const logScore = enAlemania ? P.logistica.enAlemania
    : Math.min(100, (visaLista ? P.logistica.visaLista : a.visa === 'Visa en trámite' ? P.logistica.visaEnTramite : P.logistica.otro) + (viviendaOk ? P.logistica.vivienda : 0))
  const AL = AREAS.logistica
  califs.push({
    area: AL.area, score: logScore,
    rec: { bien: AL.bien, atencion: viviendaOk ? AL.atencionVivienda : AL.atencion, critico: visa16d ? AL.critico16d : AL.critico }[banda(logScore)],
  })
  const ritScore = P.ritmo[a.horas]
  const AR = AREAS.ritmo
  califs.push({ area: AR.area, score: ritScore, rec: AR[banda(ritScore)] })
  const overall = Math.round(califs.reduce((x, c) => x + c.score, 0) / califs.length)

  /* What to sort out in parallel, and when */
  const paralelo: TareaParalela[] = []
  const PI = PARALELO.idioma
  if (nivelB2 || a.cursoIdioma === 'Ya lo concluí') paralelo.push({ n: PI.n, c: CUANDO.hecho, d: PI.hecho })
  else if (a.cursoIdioma === 'En mi país') paralelo.push({ n: PI.n, c: CUANDO.proximo, d: PI.enMiPais })
  else if (a.cursoIdioma === 'En Alemania') paralelo.push({ n: PI.n, c: CUANDO.proximo, d: (necesitaVisa && !nivelBajo) ? PI.enAlemaniaSinVisaCurso : PI.enAlemania })
  else paralelo.push({ n: PI.n, c: CUANDO.ahora, d: PI.ninguno })
  const PV = PARALELO.visa
  if (enAlemania || visaLista) paralelo.push({ n: PV.n, c: CUANDO.hecho, d: enAlemania ? PV.enAlemania : PV.lista })
  else if (a.visa === 'Visa en trámite' && !visa16d) paralelo.push({ n: PV.n, c: CUANDO.proximo, d: PV.enTramite })
  else if (visa16f) paralelo.push({ n: PV.n, c: CUANDO.ahora, d: PV.curso16f })
  else paralelo.push({ n: PV.n, c: done[3] ? CUANDO.proximo : CUANDO.masAdelante, d: PV.reconocimiento16d })
  const PW = PARALELO.vivienda
  if (enAlemania) paralelo.push({ n: PW.n, c: CUANDO.hecho, d: PW.enAlemania })
  else if (viviendaOk) paralelo.push({ n: PW.n, c: CUANDO.hecho, d: PW.resuelta + (a.bundesland === 'bw' ? PW.resueltaFinBw : PW.resueltaFin) })
  else paralelo.push({ n: PW.n, c: necesitaVisa ? CUANDO.proximo : CUANDO.ahora, d: PW.otro })
  const PH = PARALELO.hospitationen
  if (a.hospitacion === 'Realizada') paralelo.push({ n: PH.n, c: CUANDO.hecho, d: PH.realizada })
  else if (['En curso', 'Planificada'].includes(a.hospitacion)) paralelo.push({ n: PH.n, c: CUANDO.proximo, d: PH.enCurso })
  else {
    const listo = ['B1', 'B2', 'C1', 'FSP aprobado'].includes(a.nivel)
    if (listo && !necesitaVisa) paralelo.push({ n: PH.n, c: CUANDO.ahora, d: PH.ahora })
    else paralelo.push({ n: PH.n, c: CUANDO.masAdelante, d: PH.despues })
  }

  /* Priorities now */
  const R = PRIORIDADES
  const prio: Prioridad[] = []
  if (!done[1]) prio.push({ t: R.documentacion.t, d: conFicha ? regla('docs') ?? '' : R.documentacion.sinFicha(landNombre) })
  if (conFicha && !enAlemania && !done[3]) prio.push({ t: R.competencia.t(landNombre), d: regla('competencia') ?? '' })
  if (!nivelB2 && !done[2]) prio.push({ t: R.aleman.t, d: b2AntesDePresentar ? R.aleman.d : R.aleman.b2Despues(landNombre) })
  if (visa16f) prio.push(R.visaCurso)
  if (visa16d && !done[3]) prio.push({ t: R.visaAntes.t, d: R.visaAntes.d(reglaVisa ? reglaVisa.d : null) })
  if (visa16d && done[3]) prio.push({ t: R.visaDespues.t, d: R.visaDespues.d(reglaVisa ? reglaVisa.d : null) })
  if (done[1] && (done[2] || !b2AntesDePresentar) && !done[3]) prio.push({ t: R.solicitud.t, d: R.solicitud.d(landNombre) })
  if (nivelB2 && !fspDone) {
    prio.push({
      t: R.fsp.t,
      d: (land.fspInscribe === 'admision' ? R.fsp.admision(landNombre) : land.fspInscribe === 'acuse' ? R.fsp.acuse(landNombre) : R.fsp.otro) +
        (conSueldo ? R.fsp.conSueldo : R.fsp.sinSueldo),
    })
  }
  if (done[3] && !done[4]) {
    prio.push({
      t: viaGut ? R.seguir.gutachten : R.seguir.kp,
      d: viaGut ? R.seguir.dGutachten(landNombre)
        : land.fspInscribe === 'admision' ? R.seguir.dAdmision(landNombre, visa16d && cartaVisaConAdmision)
          : R.seguir.dOtro,
    })
  }
  if (a.via === 'Aún no lo decido' && !done[3]) prio.push(R.decidirVia)
  const listoHosp = ['B1', 'B2', 'C1', 'FSP aprobado'].includes(a.nivel)
  if (listoHosp && !necesitaVisa && !['En curso', 'Realizada'].includes(a.hospitacion)) prio.push(R.hospitationen)
  if (done[4] && kpNeeded && !kpActuallyDone) prio.push(R.kp)
  if (conSueldo && fspDone && !done[7]) prio.push({ t: R.berufserlaubnis.t, d: R.berufserlaubnis.d(beVentana) })

  const alertaB2 = b2AntesDePresentar && a.documentos === 'Completo y verificado' && !nivelB2

  return {
    rem, done, actual, totalMin, totalMax, prio: prio.slice(0, 4), paralelo, alertaB2,
    axisMax, mainRows, parRows, seg, segTotal, kpNeeded, kpAsumida, budget, califs, overall,
    landRev: revLand, nombreRev, viaGut, ingresoMes, ingresoMin: conSueldo ? Math.round(lo.ingreso) : null,
    ingresoMax: conSueldo ? Math.round(hi.ingreso) : null, conSueldo, quiereBE, beYa, beVentana,
    finBEMin: conSueldo ? Math.round(lo.finBE) : null, finBEMax: conSueldo ? Math.round(hi.finBE) : null,
    llegadaMin: Math.round(lo.llegada), llegadaMax: Math.round(hi.llegada), visa16d, visa16f,
    fspInscribe: land.fspInscribe || null, conFicha, reglas: land.reglas || null, ficha: land.ficha || null,
    tasasComprobadas,
    admRev: [Math.round(lo.admision - lo.submit), Math.round(hi.admision - hi.submit)], admPublicado: !!land.admRango, admTexto: land.admTexto || null,
    extra: { llegada: [lo.llegada, hi.llegada], fspEnd: [lo.fspEnd, hi.fspEnd], admision: [lo.admision, hi.admision] },
  }
}

/** The capital to gather: the owner's calcularCapital(). mesesManual =
    the months without salary typed by hand (null = the calculation's). */
export interface Capital {
  vida: Rango
  manual: boolean
  mMin: number
  mMax: number
  vidaMin: number
  vidaMax: number
  baseMin: number
  baseMax: number
  huecoMin: number
  huecoMax: number
  tasasMin: number
  tasasMax: number
  totalMin: number
  totalMax: number
}

export function calcularCapital(b: Presupuesto, tier: Tier, mesesManual: number | null): Capital {
  const vida = b.vidaTiers[tier]
  const manual = mesesManual !== null
  const mMin = mesesManual !== null ? mesesManual : b.mesesBolsilloMin
  const mMax = mesesManual !== null ? mesesManual : b.mesesBolsilloMax
  const vidaMin = vida[0] * mMin, vidaMax = vida[1] * mMax
  const baseMin = b.sperr ? Math.max(vidaMin, b.sperr[0]) : vidaMin
  const baseMax = b.sperr ? Math.max(vidaMax, b.sperr[1]) : vidaMax
  /* Months without salary AFTER the Berufserlaubnis (2-year limit): added on top */
  const huecoMin = vida[0] * b.mesesHuecoMin, huecoMax = vida[1] * b.mesesHuecoMax
  let tasasMin = 0, tasasMax = 0
  for (const i of b.items) {
    if (i.fase === 'sueldo' || i.pendiente) continue
    tasasMin += i.min
    tasasMax += i.max
  }
  return {
    vida, manual, mMin, mMax, vidaMin, vidaMax, baseMin, baseMax, huecoMin, huecoMax, tasasMin, tasasMax,
    totalMin: tasasMin + baseMin + huecoMin, totalMax: tasasMax + baseMax + huecoMax,
  }
}

/* ===========================================================================
   The report's pieces, as the owner's file draws them
   =========================================================================== */

export type TonoScore = 'bien' | 'atencion' | 'critico'

/** A score's band: 75+ "Bien", 45+ "Atención", below "Crítico" */
export function tonoScore(s: number): TonoScore {
  return s >= PUNTAJES.bien ? 'bien' : s >= PUNTAJES.atencion ? 'atencion' : 'critico'
}

/** A score's word */
export function textoScore(s: number): string {
  return { bien: TEXTOS.bien, atencion: TEXTOS.atencion, critico: TEXTOS.critico }[tonoScore(s)]
}

/** The header: the name, "país · perfil", the figures and the line under them */
export interface Cabecera {
  nombre: string
  sub: string
  metricas: { k: string; v: string; hl: boolean }[]
  /** The line under the figures: `inicio` + " en " + the Land (bold) + `resto` */
  pieInicio: string
  land: string
  pieResto: string
}

export function cabecera(a: Respuestas, r: Analisis, hoy: Date): Cabecera {
  const fase = FASES.find((f) => f.n === r.actual)
  const land = nombreLand(a.bundesland)
  const metricas: Cabecera['metricas'] = [
    { k: TEXTOS.faseActual, v: r.actual + '. ' + fase?.nombre, hl: false },
    { k: TEXTOS.tiempoRestante, v: TEXTOS.meses(r.totalMin, r.totalMax), hl: false },
  ]
  if (a.ubicacion !== 'Ya vivo en Alemania') {
    metricas.push({ k: TEXTOS.llegada, v: sumarMeses(hoy, r.llegadaMin) + ' – ' + sumarMeses(hoy, r.llegadaMax), hl: false })
  }
  metricas.push({
    k: TEXTOS.primerSueldo,
    v: r.conSueldo && r.ingresoMin !== null && r.ingresoMax !== null
      ? sumarMeses(hoy, r.ingresoMin) + ' – ' + sumarMeses(hoy, r.ingresoMax)
      : TEXTOS.sinBerufserlaubnis,
    hl: r.conSueldo,
  })
  metricas.push({ k: TEXTOS.approbationAprox, v: sumarMeses(hoy, r.totalMin) + ' – ' + sumarMeses(hoy, r.totalMax), hl: false })
  const rev = r.viaGut ? r.landRev : r.admRev
  return {
    nombre: a.nombre || TEXTOS.sinNombre,
    sub: [a.pais, a.perfil].filter(Boolean).join(' · '),
    metricas,
    pieInicio: r.viaGut ? TEXTOS.pieInicioGutachten : TEXTOS.pieInicioKp,
    land,
    pieResto: TEXTOS.pieRango(rev[0], rev[1], r.nombreRev, !r.viaGut) +
      (r.viaGut ? TEXTOS.pieGutachten
        : r.fspInscribe === 'admision' ? TEXTOS.pieAdmision(land)
          : r.fspInscribe === 'acuse' ? TEXTOS.pieAcuse(land)
            : TEXTOS.pieAdmite) +
      (r.admTexto ? ' ' + r.admTexto : TEXTOS.pieNoPublica),
  }
}

/** "Reglas de <Land> que aplican a mi caso" (a Land with a ficha), or the
    note for a Land without one */
export type ReglasLand =
  | { tipo: 'ficha'; titulo: string; sub: string; reglas: { t: string; d: string; m: Marca; tag: string }[] }
  | { tipo: 'sinFicha'; b: string; t: string }

export function reglasLand(a: Respuestas, r: Analisis): ReglasLand {
  const land = nombreLand(a.bundesland)
  if (r.conFicha && r.reglas && r.ficha) {
    return {
      tipo: 'ficha',
      titulo: TEXTOS.reglasTitulo(land),
      sub: TEXTOS.reglasSub(r.ficha),
      reglas: r.reglas.map((x) => ({ t: x.t, d: x.d, m: x.m, tag: MARCAS[x.m] || x.m })),
    }
  }
  return {
    tipo: 'sinFicha',
    b: TEXTOS.sinFicha(land),
    t: (r.tasasComprobadas ? TEXTOS.sinFichaTasasOk : TEXTOS.sinFichaTasasFalta) + TEXTOS.sinFichaResto,
  }
}

/** "¿Kenntnisprüfung directa o Gutachten?": only while the vía is
    undecided. The same answers, calculated with each vía. */
export interface ColumnaVia {
  titulo: string
  filas: [string, string][]
}

export function comparacionVias(a: Respuestas): ColumnaVia[] | null {
  if (a.via !== 'Aún no lo decido') return null
  const rK = analizar({ ...a, via: 'Directo a la Kenntnisprüfung' })
  const rG = analizar({ ...a, via: 'Gutachten (evaluación de equivalencia)' })
  const rGeq = analizar({ ...a, via: 'Gutachten (evaluación de equivalencia)', kp: 'No me la exigen (equivalencia)' })
  const L = landDe(a.bundesland)
  const gut = L.gut || [0, 0]
  return [
    {
      titulo: TEXTOS.viaKp,
      filas: [
        [TEXTOS.viaKpRevision, TEXTOS.meses(rK.landRev[0], rK.landRev[1])],
        [TEXTOS.viaApprobation, TEXTOS.meses(rK.totalMin, rK.totalMax)],
        [TEXTOS.viaPeritaje, TEXTOS.viaPeritajeKp],
        [TEXTOS.viaExamen, TEXTOS.viaExamenSiempre],
      ],
    },
    {
      titulo: TEXTOS.viaGutachten,
      filas: [
        [TEXTOS.viaEspera, TEXTOS.meses(rG.landRev[0], rG.landRev[1])],
        [TEXTOS.viaEquivalente, TEXTOS.meses(rGeq.totalMin, rGeq.totalMax)],
        [TEXTOS.viaExigeExamen, TEXTOS.meses(rG.totalMin, rG.totalMax)],
        [L.gutPend ? TEXTOS.viaPeritaje : (L.gutTexto ? TEXTOS.viaPeritaje : TEXTOS.viaPeritajeEstimado),
          L.gutPend ? TEXTOS.aConfirmar : (L.gutTexto || rango(gut[0], gut[1]))],
      ],
    },
  ]
}

/** The month numbers over the timeline */
export function ticksEje(axisMax: number): number[] {
  const step = axisMax <= 6 ? 1 : axisMax <= 12 ? 2 : axisMax <= 24 ? 3 : 4
  const ticks: number[] = []
  for (let m = 0; m <= axisMax; m += step) ticks.push(m)
  if (ticks[ticks.length - 1] !== axisMax) ticks.push(axisMax)
  return ticks
}

/** What a timeline row shows inside its track */
export type DentroFila =
  | { tipo: 'hecho' }
  | { tipo: 'chip'; texto: string }
  | { tipo: 'barra'; tono: 'fase' | 'ahora' | 'par' | 'hecho'; left: number; width: number }

/** A timeline row's contents: "✓ hecho", a word, or a bar (left and width
    in % of the track; at least 3%, as in the owner's file) */
export function dentroFila(row: FilaGantt, axisMax: number): DentroFila {
  if (row.done) return { tipo: 'hecho' }
  if (row.na) return { tipo: 'chip', texto: row.chip ?? '' }
  const start = row.start ?? 0, end = row.end ?? 0
  return {
    tipo: 'barra',
    tono: row.current ? 'ahora' : (row.tone || 'fase'),
    left: (start / axisMax) * 100,
    width: Math.max(((end - start) / axisMax) * 100, 3),
  }
}

/** "¿De dónde sale ese tiempo?": each stretch's text and its share in % */
export function tramos(r: Analisis): { texto: string; pct: number }[] {
  return r.seg.map((s) => ({ texto: TEXTOS.tramo(s.l, Math.round(s.m)), pct: (s.m / r.segTotal) * 100 }))
}

/** "Detalle de las fases": a phase's status word */
export function estadoFase(n: number, r: Analisis): string {
  const naKP = n === 6 && !r.kpNeeded
  return naKP ? TEXTOS.estadoNoAplica : r.done[n] ? TEXTOS.estadoCompletado : n === r.actual ? TEXTOS.estadoEnCurso : TEXTOS.estadoPendiente
}

/** "Detalle de las fases": a phase's text, from the Land's ficha when it
    has a rule for it, otherwise the general one */
export function descFase(f: Fase, code: string): string {
  const land = LAND[code]
  const k = CLAVE_FASE[f.n]
  const r = land && land.reglas && k ? land.reglas.find((x) => x.k === k) : undefined
  return r ? r.d : f.desc
}

/** "01" … "07" */
export const numeroFase = (n: number): string => String(n).padStart(2, '0')

/* ---------- "Meses sin sueldo", typed by hand ---------- */

/** What was typed → the months to use: null (use the calculation) when it
    isn't a number, otherwise kept between 0 and 99 */
export function mesesDesdeTexto(v: string): number | null {
  const n = parseInt(v, 10)
  return isNaN(n) ? null : Math.max(MESES_MANUAL_LIMITES[0], Math.min(MESES_MANUAL_LIMITES[1], n))
}

/** "−" / "+": one month less or more than what is shown */
export function pasoMeses(d: number, calcMedio: number, manual: number | null): number | null {
  const base = manual === null ? calcMedio : manual
  return mesesDesdeTexto(String(base + d))
}

/* ---------- "Mi presupuesto estimado" ---------- */

export interface FilaPresupuesto {
  l: string
  estimado: boolean
  /** "falta comprobar": a fee with a cited source, not checked again */
  revisar: boolean
  pendiente: boolean
  /** "300 € – 800 €", "hasta 2.500 €" or "a confirmar" */
  valor: string
}

export interface Nota {
  /** The bold start, with its colon */
  b: string
  t: string
}

export interface VistaPresupuesto {
  capitalDatos: Capital
  manual: boolean
  /** The months the calculation gives, in the middle of its range */
  calcMedio: number
  /** The number in the "Meses sin sueldo" field */
  valorMeses: number
  /** "volver al cálculo (4–9)" (manual) or "calculado: 4–9 · …" */
  textoMeses: string
  reunirSub: string
  /** The lines paid from savings, then the cost-of-living lines */
  capital: FilaPresupuesto[]
  vida: { l: string; valor: string }
  sperr: { l: string; valor: string } | null
  hueco: { l: string; valor: string } | null
  total: { sinPendientes: boolean; valor: string }
  /** The lines under the table */
  sumaSperr: string | null
  enMiPais: string | null
  /** The salary box; else one of the two grey boxes */
  sueldo: { titulo: string; texto: string; filas: FilaPresupuesto[] } | null
  sinSueldo: string | null
  /** "La Berufserlaubnis se acaba antes de la Approbation" (null: it doesn't) */
  huecoCaja: { titulo: string; texto: string } | null
  /** The box of fees "a confirmar" (null: none) */
  pendientes: { titulo: string; items: Nota[] } | null
  notas: Nota[]
}

function filaPresupuesto(i: Partida): FilaPresupuesto {
  return {
    l: i.l,
    estimado: !i.pendiente && i.estimado === true,
    revisar: !i.pendiente && i.revisar === true,
    pendiente: i.pendiente === true,
    valor: i.pendiente ? TEXTOS.aConfirmar : (i.texto || rango(i.min, i.max)),
  }
}

/** The owner's budget block: the lines paid from savings, the cost of
    living (by city size and months without salary; months typed by hand
    win), the Sperrkonto, the months without salary after the 2-year limit,
    the total without the fees "a confirmar", the boxes and the notes. */
export function presupuesto(b: Presupuesto, tier: Tier, mesesManual: number | null): VistaPresupuesto {
  const k = calcularCapital(b, tier, mesesManual)
  const vida = k.vida
  const calcMedio = Math.round((b.mesesBolsilloMin + b.mesesBolsilloMax) / 2)
  const cap = b.items.filter((i) => i.fase !== 'sueldo')
  const post = b.items.filter((i) => i.fase === 'sueldo')
  const pendientes = b.items.filter((i) => i.pendiente)
  const conNota = b.items.filter((i) => i.nota)
  const hayHueco = b.mesesHuecoMax > 0
  const m = TEXTOS.mesesTexto

  const notas: Nota[] = []
  if (b.necesitaVisa) notas.push(TEXTOS.notaSperrkonto)
  if (b.visa16d) notas.push(TEXTOS.notaVisa16d)
  notas.push(TEXTOS.notaSueldo)
  if (b.quiereBE) notas.push(TEXTOS.notaTope)
  for (const i of conNota) if (!i.pendiente) notas.push({ b: i.l + ':', t: i.nota ?? '' })
  notas.push(TEXTOS.notaTasas)

  return {
    capitalDatos: k,
    manual: k.manual,
    calcMedio,
    valorMeses: mesesManual !== null ? mesesManual : calcMedio,
    textoMeses: k.manual
      ? TEXTOS.volverAlCalculo(b.mesesBolsilloMin, b.mesesBolsilloMax)
      : TEXTOS.calculado(b.mesesBolsilloMin, b.mesesBolsilloMax),
    reunirSub: TEXTOS.reunirSub(hayHueco),
    capital: cap.map(filaPresupuesto),
    vida: { l: TEXTOS.costoDeVida(m(k.mMin, k.mMax), eur(vida[0]), eur(vida[1])), valor: eur(k.vidaMin) + ' – ' + eur(k.vidaMax) },
    sperr: b.sperr ? { l: TEXTOS.sperrkonto, valor: eur(b.sperr[0]) + ' – ' + eur(b.sperr[1]) } : null,
    hueco: hayHueco
      ? { l: TEXTOS.costoDespues(m(b.mesesHuecoMin, b.mesesHuecoMax), eur(vida[0]), eur(vida[1])), valor: eur(k.huecoMin) + ' – ' + eur(k.huecoMax) }
      : null,
    total: { sinPendientes: pendientes.length > 0, valor: eur(k.totalMin) + ' – ' + eur(k.totalMax) },
    sumaSperr: b.sperr ? TEXTOS.sumaSperr(hayHueco) : null,
    enMiPais: !b.enAlemania ? TEXTOS.enMiPais(b.llegadaMin === b.llegadaMax ? String(b.llegadaMin) : b.llegadaMin + '–' + b.llegadaMax) : null,
    sueldo: b.conSueldo
      ? { titulo: TEXTOS.sueldoTitulo(Math.round(b.ingresoMes ?? 0)), texto: TEXTOS.sueldoTexto(b.mesesSueldo), filas: post.map(filaPresupuesto) }
      : null,
    sinSueldo: b.conSueldo ? null : (b.quiereBE && b.beVentana <= 0 ? TEXTOS.topeUsadoCaja : TEXTOS.sinBerufserlaubnisCaja),
    huecoCaja: hayHueco
      ? { titulo: TEXTOS.huecoTitulo, texto: TEXTOS.huecoTexto(b.beYa, b.beVentana, m(b.mesesHuecoMin, b.mesesHuecoMax)) }
      : null,
    pendientes: pendientes.length
      ? { titulo: TEXTOS.pendientesTitulo(pendientes.length, b.bundesland), items: pendientes.map((i) => ({ b: i.l + ':', t: i.nota ?? '' })) }
      : null,
    notas,
  }
}
