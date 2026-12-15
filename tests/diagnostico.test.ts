/* Tests for the owner's diagnostic (src/lib/diagnostico.ts and
   src/content/diagnostico.ts, used by the admin page /admin/diagnostico).

   Run with:  npm test
   It needs no database and no internet. It ends with
   "ALL DIAGNOSTICO TESTS PASSED", or lists what failed.

   The expected values come from the owner's version of 15 Dec 2026:
   - tests/fixtures/diagnostico-casos.json: 8 made-up people, with the
     results his own file gives ("today" = 15 Dec 2026). Every one of them
     is checked below: months, dates, the Berufserlaubnis, the budget lines,
     the capital, the scores, the priorities.
   - the texts quoted below were copied from his own report for those cases.
   The owner's Claude reads these texts from the printed PDF, so if one of
   these fails after a change, a figure or a text in the report changed.

   Our two changes to his file (DECISIONS.md, 15 Dec 2026) are the only
   allowed differences, and are checked on their own:
   1. "falta comprobar" only for Hamburg, Sachsen-Anhalt and
      Schleswig-Holstein (TASAS_FALTA_COMPROBAR). In the cases this changes
      tasas_del_land_comprobadas, and therefore the tag of the FSP and
      Kenntnisprüfung fees of the other Länder;
   2. the reason for Bayern's Kenntnisprüfung "a confirmar".

   Node.js 22 runs this TypeScript file directly. */

import { readFileSync } from 'node:fs'
import {
  BE_MESES_OPS, BUNDESLAENDER, COSTOS, DEFAULTS, LAND, PLAZOS, PREGUNTAS, PUNTAJES, RITMO,
  TASAS_FALTA_COMPROBAR, TEXTOS, nombreLand,
  type Respuestas, type Tier,
} from '../src/content/diagnostico.ts'
import {
  analizar, cabecera, calcularCapital, comparacionVias, dentroFila, descFase, eur, mesesDesdeTexto,
  numeroFase, pasoMeses, presupuesto, rango, reglasLand, sumarMeses, textoScore, ticksEje, tonoScore,
  type Partida,
} from '../src/lib/diagnostico.ts'
import { MAP_SHAPES } from '../src/estados/mapShapes.ts'

let passed = 0
const failures: string[] = []

function same(name: string, actual: unknown, expected: unknown): void {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)]
  if (a === e) passed++
  else failures.push(`${name}\n    expected ${e}\n    got      ${a}`)
}

/** The day the owner's results were made */
const HOY = new Date(2026, 11, 15)

const codigo = (nombre: string): string => MAP_SHAPES.find((s) => s.name === nombre)?.id ?? nombre

/* ===========================================================================
   Formats: exactly the owner's
   =========================================================================== */

same('eur: thousands with a dot', eur(11904), '11.904 €')
same('eur: zero', eur(0), '0 €')
same('rango: one number', rango(75, 75), '75 €')
same('rango: two numbers', rango(400, 430), '400 € – 430 €')
same('sumarMeses: this month', sumarMeses(HOY, 0), 'diciembre 2026')
same('sumarMeses: into the next year', sumarMeses(HOY, 1), 'enero 2027')
same('sumarMeses: half months are rounded', sumarMeses(HOY, 1.5), 'febrero 2027')
same('numeroFase', numeroFase(4), '04')
same('textoScore: 75 is Bien', textoScore(75), 'Bien')
same('textoScore: 74 is Atención', textoScore(74), 'Atención')
same('textoScore: 44 is Crítico', textoScore(44), 'Crítico')
same('tonoScore: 100', tonoScore(100), 'bien')
same('ticks: up to 6 months, every month', ticksEje(5), [0, 1, 2, 3, 4, 5])
same('ticks: 39 months, every 4, ending on 39', ticksEje(39), [0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 39])
same('a bar is at least 3% wide', dentroFila({ name: 'x', start: 0, end: 0.1 }, 39),
  { tipo: 'barra', tono: 'fase', left: 0, width: 3 })

/* ===========================================================================
   The content
   =========================================================================== */

same('18 questions', PREGUNTAS.flatMap((g) => g.campos).length, 18)
same('16 Bundesländer', BUNDESLAENDER.length, 16)
same('every Bundesland is a state of the map', BUNDESLAENDER.every((c) => MAP_SHAPES.some((s) => s.id === c)), true)
same('German names, in the owner\'s order', BUNDESLAENDER.map(nombreLand), [
  'Baden-Württemberg', 'Bayern', 'Berlin', 'Brandenburg', 'Bremen', 'Hamburg', 'Hessen',
  'Mecklenburg-Vorpommern', 'Niedersachsen', 'Nordrhein-Westfalen', 'Rheinland-Pfalz', 'Saarland',
  'Sachsen', 'Sachsen-Anhalt', 'Schleswig-Holstein', 'Thüringen',
])
same('the months already granted: 25 answers', [BE_MESES_OPS.length, BE_MESES_OPS[0], BE_MESES_OPS[1], BE_MESES_OPS[2], BE_MESES_OPS[23], BE_MESES_OPS[24]],
  [25, '0 meses', '1 mes', '2 meses', '23 meses', '24 meses o más'])
same('the new question\'s help text', PREGUNTAS.flatMap((g) => g.campos).find((c) => c.k === 'beMeses')?.ayuda,
  'Suma las de cualquier Bundesland. Cuentan los meses concedidos, aunque no hayas trabajado con ellas. El máximo en toda Alemania es de 2 años.')
same('the fees "a confirmar"',
  BUNDESLAENDER.flatMap((c) => [['FSP', LAND[c].fsp], ['KP', LAND[c].kp]].filter(([, t]) => !(t as { ok: boolean }).ok).map(([k]) => nombreLand(c) + ' ' + k)),
  ['Bayern KP', 'Rheinland-Pfalz KP', 'Saarland FSP', 'Saarland KP', 'Sachsen KP', 'Sachsen-Anhalt KP', 'Thüringen KP'])
same('the Länder with a ficha', BUNDESLAENDER.filter((c) => LAND[c].reglas).map(nombreLand), ['Baden-Württemberg', 'Berlin', 'Niedersachsen'])

/* Every answer the rules look up must be one of the question's answers,
   so a typo in a table can't silently fall back to a default */
{
  const ops = (k: keyof Respuestas): readonly string[] => {
    for (const g of PREGUNTAS) for (const c of g.campos) if (c.k === k && c.tipo !== 'texto') return c.ops
    return []
  }
  const dentro = (name: string, keys: string[], k: keyof Respuestas) =>
    same(name + ': every key is an answer', keys.filter((x) => !ops(k).includes(x)), [])
  dentro('RITMO', Object.keys(RITMO), 'horas')
  dentro('PLAZOS.aleman', Object.keys(PLAZOS.aleman), 'nivel')
  dentro('PLAZOS.documentos', Object.keys(PLAZOS.documentos), 'documentos')
  dentro('PLAZOS.fsp', Object.keys(PLAZOS.fsp), 'fsp')
  dentro('PLAZOS.kp', Object.keys(PLAZOS.kp), 'kp')
  dentro('COSTOS.cursoAleman', Object.keys(COSTOS.cursoAleman), 'nivel')
  dentro('PUNTAJES.nivel', Object.keys(PUNTAJES.nivel), 'nivel')
  dentro('PUNTAJES.documentos', Object.keys(PUNTAJES.documentos), 'documentos')
  dentro('PUNTAJES.tramite', Object.keys(PUNTAJES.tramite), 'solicitud')
  dentro('PUNTAJES.ritmo', Object.keys(PUNTAJES.ritmo), 'horas')
  const faltan: string[] = []
  for (const g of PREGUNTAS) for (const c of g.campos) {
    if (c.tipo !== 'texto' && !c.ops.includes(DEFAULTS[c.k])) faltan.push(c.k)
  }
  same('every starting answer is one of its answers', faltan, [])
}

/* ===========================================================================
   Our two changes to the owner's file
   =========================================================================== */

same('change 1: "falta comprobar" only for three Länder', TASAS_FALTA_COMPROBAR.map(nombreLand), ['Hamburg', 'Sachsen-Anhalt', 'Schleswig-Holstein'])
same('change 1: the budget note', TEXTOS.notaTasas.t,
  'de la ordenanza de tasas o la página oficial de cada Ärztekammer o autoridad del Land. Están comprobadas en la fuente oficial en todos los Länder menos Hamburg, Sachsen-Anhalt y Schleswig-Holstein: ahí la cifra tiene fuente citada, pero falta volver a comprobarla, suma en el total y va marcada «falta comprobar». Lo marcado como «estimado» es cálculo nuestro, no dato oficial. Las tasas cambian: confirmar antes de comprometer un presupuesto.')
same('change 1: the closing line', TEXTOS.firma,
  'Medical Network LATAM · Análisis orientativo generado con mis respuestas · Tasas de examen comprobadas en la fuente oficial en todos los Länder menos Hamburg, Sachsen-Anhalt y Schleswig-Holstein, que tienen fuente citada pero falta volver a comprobar. Fichas al día con la reforma del 01/11/2026: Baden-Württemberg (21/11/2026), Niedersachsen (04/12/2026) y Berlin (04/12/2026). El resto son estimaciones sujetas a cambio')
{
  const etiquetas = (code: string) => analizar({ ...DEFAULTS, bundesland: code, via: 'Directo a la Kenntnisprüfung' }).budget.items
    .filter((i) => i.l.startsWith('Tasa FSP') || i.l.startsWith('Tasa Kenntnisprüfung'))
    .map((i) => i.l + (i.pendiente ? ' = a confirmar' : i.revisar ? ' = falta comprobar' : ' = con fuente'))
  same('change 1: Hamburg keeps the tag', etiquetas('hh'), ['Tasa FSP (Hamburg) = falta comprobar', 'Tasa Kenntnisprüfung (Hamburg) = falta comprobar'])
  same('change 1: Schleswig-Holstein keeps the tag', etiquetas('sh'), ['Tasa FSP (Schleswig-Holstein) = falta comprobar', 'Tasa Kenntnisprüfung (Schleswig-Holstein) = falta comprobar'])
  same('change 1: Sachsen-Anhalt: tagged, and still "a confirmar" without a source', etiquetas('st'), ['Tasa FSP (Sachsen-Anhalt) = falta comprobar', 'Tasa Kenntnisprüfung (Sachsen-Anhalt) = a confirmar'])
  same('change 1: Brandenburg loses the tag', etiquetas('bb'), ['Tasa FSP (Brandenburg) = con fuente', 'Tasa Kenntnisprüfung (Brandenburg) = con fuente'])
  const nota = (code: string) => {
    const a = { ...DEFAULTS, bundesland: code }
    const x = reglasLand(a, analizar(a))
    return x.tipo === 'sinFicha' ? x.t.split(',')[0] : x.tipo
  }
  same('change 1: the note of a Land without a ficha, checked', nota('mv'), 'Las tasas de examen de este Land están comprobadas en la fuente oficial')
  same('change 1: the note of a Land without a ficha, not checked', nota('hh'), 'Las tasas de examen de este Land tienen fuente citada')
}
same('change 2: Bayern\'s Kenntnisprüfung stays "a confirmar"', [LAND.by.kp.ok, LAND.by.kp.nota], [false,
  'La Regierung von Oberbayern solo publica un máximo («bis zu 1.200 Euro» por intento), no el importe exacto. Pídelo por escrito a la Berufszulassungsstelle antes de dar una cifra.'])

/* ===========================================================================
   The owner's 8 cases (tests/fixtures/diagnostico-casos.json)
   =========================================================================== */

interface Caso {
  id: string
  descripcion: string
  respuestas: Record<string, string>
  costo_de_vida_elegido: Tier
  resultados: Record<string, unknown> & {
    presupuesto: Record<string, unknown> & { partidas_del_capital: { partida: string; importe: unknown; etiqueta: string }[] }
    tasas_del_land_comprobadas: boolean
  }
}

const fixture = JSON.parse(readFileSync(new URL('./fixtures/diagnostico-casos.json', import.meta.url), 'utf8')) as { hoy_usado: string; casos: Caso[] }
same('the cases were made with today = 15 Dec 2026', fixture.hoy_usado, '2026-12-15')
same('8 cases', fixture.casos.length, 8)

const fechas = (min: number | null, max: number | null) => (min === null || max === null ? null : [sumarMeses(HOY, min), sumarMeses(HOY, max)])
const importe = (i: Partida) => (i.pendiente ? 'a confirmar' : [i.min, i.max])
const etiqueta = (i: Partida) => (i.pendiente ? 'a confirmar' : i.estimado ? 'estimado' : i.revisar ? 'falta comprobar' : 'con fuente')

for (const caso of fixture.casos) {
  const a = { ...caso.respuestas, bundesland: codigo(caso.respuestas.bundesland) } as unknown as Respuestas
  const tier = caso.costo_de_vida_elegido
  const r = analizar(a)
  const k = calcularCapital(r.budget, tier, null)
  const b = r.budget
  const enAlemania = a.ubicacion === 'Ya vivo en Alemania'
  const fase = r.actual + '. ' + cabecera(a, r, HOY).metricas[0].v.split('. ')[1]

  const nuestro = {
    fase_actual: fase,
    tiempo_restante_meses: [r.totalMin, r.totalMax],
    approbation_aprox: fechas(r.totalMin, r.totalMax),
    llegada_a_alemania_aprox: enAlemania ? null : fechas(r.llegadaMin, r.llegadaMax),
    primer_sueldo_aprox: r.conSueldo ? fechas(r.ingresoMin, r.ingresoMax) : TEXTOS.sinBerufserlaubnis,
    berufserlaubnis: {
      quiere: r.quiereBE,
      meses_ya_concedidos: r.beYa,
      meses_que_quedan: r.beVentana,
      con_sueldo: r.conSueldo,
      fin_aprox: fechas(r.finBEMin, r.finBEMax),
      meses_con_sueldo_escenario_medio: b.mesesSueldo,
      meses_sin_sueldo_despues_del_tope: [b.mesesHuecoMin, b.mesesHuecoMax],
    },
    revision_de_la_autoridad: { barra: r.nombreRev, meses: r.viaGut ? r.landRev : r.admRev },
    tramos: r.seg.map((s) => ({ tramo: s.l, meses: Math.round(s.m * 10) / 10 })),
    visa: r.visa16d ? '§16d' : r.visa16f ? '§16f' : 'no hace falta',
    presupuesto: {
      costo_de_vida: tier,
      partidas_del_capital: b.items.filter((i) => i.fase !== 'sueldo').map((i) => ({ partida: i.l, importe: importe(i), etiqueta: etiqueta(i) })),
      partidas_que_salen_del_sueldo: b.items.filter((i) => i.fase === 'sueldo').map((i) => ({ partida: i.l, importe: importe(i) })),
      meses_sin_sueldo_antes_del_primer_sueldo: [b.mesesBolsilloMin, b.mesesBolsilloMax],
      costo_de_vida_eur: [k.vidaMin, k.vidaMax],
      sperrkonto_eur: b.sperr,
      costo_de_vida_despues_del_tope_eur: [k.huecoMin, k.huecoMax],
      tasas_y_gastos_eur: [k.tasasMin, k.tasasMax],
      capital_total_eur: [k.totalMin, k.totalMax],
    },
    evaluacion: { puntaje: r.overall, areas: r.califs.map((c) => ({ area: c.area, puntaje: c.score, texto: c.rec })) },
    prioridades: r.prio.map((p) => p.t),
    en_paralelo: r.paralelo.map((p) => ({ tramite: p.n, cuando: p.c })),
    tasas_del_land_comprobadas: r.tasasComprobadas,
    land_con_ficha: r.conFicha,
  }

  /* The owner's results with change 1 applied: the only allowed difference */
  const esperado = structuredClone(caso.resultados)
  const comprobadas = !TASAS_FALTA_COMPROBAR.includes(a.bundesland)
  esperado.tasas_del_land_comprobadas = comprobadas
  if (comprobadas) {
    for (const p of esperado.presupuesto.partidas_del_capital) if (p.etiqueta === 'falta comprobar') p.etiqueta = 'con fuente'
  }

  for (const campo of Object.keys(esperado)) {
    same(caso.id + ' (' + caso.descripcion + '): ' + campo, (nuestro as Record<string, unknown>)[campo], esperado[campo])
  }
  same(caso.id + ': every field of the owner\'s results is checked', Object.keys(nuestro).sort(), Object.keys(esperado).sort())
  same(caso.id + ': change 1 changes only what it should',
    caso.resultados.tasas_del_land_comprobadas === comprobadas ? 'igual' : 'cambia',
    ['Bayern', 'Hessen', 'Thüringen', 'Sachsen'].includes(caso.respuestas.bundesland) ? 'cambia' : 'igual')
}

/* ===========================================================================
   Report texts of the cases, copied from the owner's own report
   =========================================================================== */

const caso = (id: string) => {
  const c = fixture.casos.find((x) => x.id === id)!
  const a = { ...c.respuestas, bundesland: codigo(c.respuestas.bundesland) } as unknown as Respuestas
  return { a, r: analizar(a), tier: c.costo_de_vida_elegido }
}

{
  /* caso-3: Berlin, vía sin decidir */
  const { a, r, tier } = caso('caso-3')
  const cab = cabecera(a, r, HOY)
  same('caso-3: the five header figures', cab.metricas.map((m) => m.k + ': ' + m.v), [
    'Fase actual: 1. Documentación', 'Tiempo estimado restante: 19–31 meses', 'Llegada a Alemania aprox.: diciembre 2027 – julio 2028',
    'Primer sueldo aprox.: enero 2028 – noviembre 2028', 'Approbation aprox.: julio 2028 – julio 2029',
  ])
  same('caso-3: the line under them', cab.pieInicio + TEXTOS.pieEn + cab.land + cab.pieResto,
    'Admisión a la KP en Berlin: rango estimado 9–12 meses (barra "Revisión → admisión a la KP", vía Kenntnisprüfung directa). En Berlin la FSP se pide con el acuse de recibo; la admisión cuenta para la visa y la Kenntnisprüfung. El LAGeSo escribió (03/12/2026): el acuse de recibo con lo que falta llega 3 a 4 meses después de que entra la solicitud y, con el expediente completo, la admisión o el Feststellungsbescheid llegan 6 a 8 meses después. La suma de los dos tramos es cálculo nuestro.')
  same('caso-3: "Reglas de Berlin"', (() => { const x = reglasLand(a, r); return x.tipo === 'ficha' ? [x.titulo, x.reglas.length, x.reglas[0].tag] : x })(),
    ['Reglas de Berlin que aplican a mi caso', 9, 'Oficial'])
  same('caso-3: ¿Kenntnisprüfung directa o Gutachten?', comparacionVias(a), [
    { titulo: 'Directo a la Kenntnisprüfung', filas: [['Revisión → admisión', '9–12 meses'], ['Approbation', '19–31 meses'], ['Peritaje', '0 €'], ['Examen', 'Sí, siempre']] },
    { titulo: 'Gutachten', filas: [['Espera del Bescheid', '8–16 meses'], ['Approbation si eres equivalente', '14–22 meses'], ['Approbation si exige el examen', '19–31 meses'], ['Peritaje', '1.773 – 2.400 € en promedio']] },
  ])
  const p = presupuesto(r.budget, tier, null)
  same('caso-3: cost of living, Sperrkonto, capital', [p.vida.l, p.vida.valor, p.sperr?.l, p.sperr?.valor, p.hueco, p.total.valor], [
    'Costo de vida · 1–4 meses en Alemania sin sueldo × 1.400 €–1.900 €/mes', '1.400 € – 7.600 €',
    'Sperrkonto para la visa (bloqueado; es el mismo dinero con el que vivo al llegar, no se suma)', '11.904 € – 13.092 €',
    null, '14.474 € – 19.437 €',
  ])
  same('caso-3: the salary box', p.sueldo, {
    titulo: 'A partir del mes ~18: sueldo de médico',
    texto: 'Con la FSP aprobada pido la Berufserlaubnis. El sueldo empieza cuando la tengo concedida y empiezo en un puesto (en BW hace falta la promesa de empleo, Anlage 3). Es el mismo sueldo que con la Approbation. Desde ese punto, estos 7 meses de costo de vida y lo que caiga en ese tiempo salen del salario, no de mis ahorros.',
    filas: [{ l: 'Tasa de Approbation (Berlin)', estimado: false, revisar: false, pendiente: false, valor: '250 €' }],
  })
}
{
  /* caso-4: Bayern, no ficha, no Berufserlaubnis */
  const { a, r, tier } = caso('caso-4')
  same('caso-4: no comparison once the vía is chosen', comparacionVias(a), null)
  same('caso-4: the note for a Land without a ficha (with change 1)', reglasLand(a, r), {
    tipo: 'sinFicha',
    b: 'Bayern todavía no tiene ficha actualizada tras la reforma del 01/11/2026.',
    t: 'Las tasas de examen de este Land están comprobadas en la fuente oficial, y los tiempos, la forma de los documentos y la competencia son orientativos: confirmarlos con la autoridad antes de decidir. Por ahora, los Länder con ficha al día son Baden-Württemberg, Niedersachsen y Berlin.',
  })
  const p = presupuesto(r.budget, tier, null)
  same('caso-4: the grey box', [p.sueldo, p.sinSueldo], [null,
    'El cálculo asume que descarto la Berufserlaubnis, así que el costo de vida corre a mi cargo hasta la Approbation. Con la FSP aprobada podría trabajar bastante antes y bajar mucho esta cifra.'])
  same('caso-4: the fee to confirm (with change 2)', p.pendientes, {
    titulo: 'Falta una tasa por confirmar en Bayern',
    items: [{ b: 'Tasa Kenntnisprüfung (Bayern) · solo si el Gutachten la exige:', t: LAND.by.kp.ok ? '' : LAND.by.kp.nota }],
  })
  same('caso-4: capital without it', p.total, { sinPendientes: true, valor: '16.475 € – 40.425 €' })
  same('caso-4: the header says so', cabecera(a, r, HOY).metricas.map((m) => m.v)[3], 'Sin Berufserlaubnis')
}
{
  /* caso-6: Thüringen, 18 months already granted: the route passes the 2-year limit */
  const { a, r, tier } = caso('caso-6')
  same('caso-6: no arrival figure when already in Germany', cabecera(a, r, HOY).metricas.map((m) => m.k), [
    'Fase actual', 'Tiempo estimado restante', 'Primer sueldo aprox.', 'Approbation aprox.',
  ])
  same('caso-6: the timeline rows of the salary', r.parRows.filter((x) => x.tone === 'hecho' || x.name === 'Sin Berufserlaubnis').map((x) => [x.name, x.note]), [
    ['Trabajo con Berufserlaubnis', 'sueldo; me quedan 6 de 24 meses'], ['Sin Berufserlaubnis', 'se acabó el tope de 2 años'],
  ])
  const p = presupuesto(r.budget, tier, null)
  same('caso-6: the months after the limit', [p.hueco?.l, p.hueco?.valor, p.total.valor], [
    'Costo de vida después de la Berufserlaubnis · 13–26 meses sin sueldo hasta la Approbation (tope de 2 años) × 1.100 €–1.500 €/mes',
    '14.300 € – 39.000 €', '14.450 € – 46.300 €',
  ])
  same('caso-6: the box', p.huecoCaja, {
    titulo: 'La Berufserlaubnis se acaba antes de la Approbation',
    texto: 'La ley permite la Berufserlaubnis por un máximo de 2 años en toda Alemania, sumando las de todos los Länder y aunque no se usen. Ya tengo concedidos 18 meses, así que me quedan 6. Con esta ruta me quedarían 13–26 meses sin sueldo antes de la Approbation. Ir más allá de los 2 años es una excepción que hay que justificar y no está garantizada: aquí no se cuenta.',
  })
  same('caso-6: "lo que necesito reunir" mentions them', p.reunirSub,
    'Desde hoy hasta mi primer sueldo como médico, más los meses sin sueldo entre el fin de la Berufserlaubnis y la Approbation.')
}
{
  /* caso-8: 24 months already used */
  const { a, r, tier } = caso('caso-8')
  same('caso-8: the Berufserlaubnis row', dentroFila(r.parRows.find((x) => x.name === 'Berufserlaubnis')!, r.axisMax), { tipo: 'chip', texto: 'Tope de 2 años ya usado' })
  same('caso-8: the grey box', presupuesto(r.budget, tier, null).sinSueldo,
    'Ya me concedieron los 24 meses de Berufserlaubnis que permite la ley en toda Alemania (§ 10 BÄO): no me pueden dar otra, salvo una excepción en un caso particular que no se cuenta aquí. Por eso el costo de vida corre a mi cargo hasta la Approbation.')
  same('caso-8: "Detalle de las fases" uses the general text without a ficha', descFase({ n: 7, nombre: 'Approbation', desc: 'x' }, a.bundesland), 'x')
}
{
  /* caso-1: Baden-Württemberg's ficha replaces the phase texts */
  const { a } = caso('caso-1')
  same('caso-1: phase 1 from the BW ficha', descFase({ n: 1, nombre: 'Documentación', desc: 'x' }, a.bundesland).slice(0, 40), 'Todo en copia simple: desde el 01/11/202')
  same('caso-1: phase 2 keeps the general text', descFase({ n: 2, nombre: 'Alemán hasta B2', desc: 'x' }, a.bundesland), 'x')
}

/* ===========================================================================
   "Meses sin sueldo" typed by hand
   =========================================================================== */

{
  const { r } = caso('caso-1')
  const p = presupuesto(r.budget, 'pequena', 12)
  same('12 months by hand: one number, small city', p.vida, {
    l: 'Costo de vida · 12 meses en Alemania sin sueldo × 900 €–1.300 €/mes',
    valor: '10.800 € – 15.600 €',
  })
  same('12 months by hand: the field and the way back', [p.manual, p.valorMeses, p.textoMeses], [true, 12, 'volver al cálculo (3–6)'])
  same('12 months by hand: still at least the Sperrkonto', [p.capitalDatos.baseMin, p.capitalDatos.baseMax], [11904, 15600])
  same('the calculation\'s months', [presupuesto(r.budget, 'media', null).valorMeses, presupuesto(r.budget, 'media', null).textoMeses], [5, 'calculado: 3–6 · edítalo si sabes el dato real'])
  same('1 month by hand: "1 mes"', presupuesto(r.budget, 'media', 1).vida.l, 'Costo de vida · 1 mes en Alemania sin sueldo × 1.100 €–1.500 €/mes')
  same('typed: a number', mesesDesdeTexto('7'), 7)
  same('typed: empty = back to the calculation', mesesDesdeTexto(''), null)
  same('typed: at most 99', mesesDesdeTexto('150'), 99)
  same('typed: at least 0', mesesDesdeTexto('-3'), 0)
  same('"+" from the calculation (4)', pasoMeses(1, 4, null), 5)
  same('"−" never below 0', pasoMeses(-1, 4, 0), 0)
}

/* ===========================================================================
   Result
   =========================================================================== */

if (failures.length) {
  console.error(`${failures.length} DIAGNOSTICO TEST(S) FAILED (${passed} passed):\n`)
  for (const f of failures) console.error('  ✗ ' + f + '\n')
  process.exit(1)
} else {
  console.log(`ALL DIAGNOSTICO TESTS PASSED (${passed} checks)`)
}
