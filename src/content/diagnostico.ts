/* The owner's diagnostic, "Mi ruta a la Approbation" (the admin-only page
   /admin/diagnostico, DECISIONS.md, "Changes on 22 Nov 2026 (evening)" and
   "Changes on 15 Dec 2026").

   This file holds the CONTENT of the owner's version of 15 Dec 2026: the 18
   questions and their answers, the 7 phases, the rules and exam fees per
   Bundesland, every month and euro figure, the scores, and every Spanish
   text of the report, copied word for word from his file. The CALCULATION
   that uses them is in src/lib/diagnostico.ts. When the owner changes a
   question, a fee or a rule, only these two files change.

   Our own changes to his file (DECISIONS.md, 15 Dec 2026) are marked
   "Changed on our side": the list TASAS_FALTA_COMPROBAR (and the sentences
   made from it) and the reason for Bayern's Kenntnisprüfung.

   Bundesland names are German and come from the site's own list of the
   16 states (src/estados/mapShapes.ts); the two-letter codes ("bw", "nw")
   are only internal keys and are never shown.

   The owner's Claude reads the printed report to fill in his client notes,
   so the report texts must stay exactly as they are here unless the owner
   asks for a change. tests/diagnostico.test.ts checks them against the
   owner's own results (tests/fixtures/diagnostico-casos.json). */

import { MAP_SHAPES } from '../estados/mapShapes.ts'

/** [shortest, longest]: months or euros */
export type Rango = readonly [number, number]

/* ===========================================================================
   The answers
   =========================================================================== */

export interface Respuestas {
  nombre: string
  pais: string
  perfil: string
  ubicacion: string
  nivel: string
  cursoIdioma: string
  documentos: string
  solicitud: string
  /** A state code ("nw"); its German name is shown */
  bundesland: string
  fsp: string
  via: string
  kp: string
  vivienda: string
  hospitacion: string
  berufserlaubnis: string
  /** Months of Berufserlaubnis already granted ("0 meses" … "24 meses o más") */
  beMeses: string
  horas: string
  visa: string
}

export type Clave = keyof Respuestas

/** One question: a text field, a row of choices, or a list. `ayuda` is
    the small line under it. */
export type Campo =
  | { k: Clave; tipo: 'texto'; label: string; ph: string; ayuda?: string }
  | { k: Clave; tipo: 'opciones'; label: string; ops: readonly string[]; ayuda?: string }
  | { k: Clave; tipo: 'select'; label: string; ops: readonly string[]; ayuda?: string }

export interface Grupo {
  grupo: string
  campos: readonly Campo[]
}

/* ===========================================================================
   Months and money that aren't per Bundesland
   =========================================================================== */

/** Months between passing the FSP and the first salary with the
    Berufserlaubnis. The aim is to go straight into a job; up to 3 months of
    margin in case the search takes longer. No official deadline: the
    owner's own rule. */
export const COLCHON_PUESTO: Rango = [0, 3]

/** Months between having what the embassy asks for and holding the visa.
    The owner's estimate: each embassy has its own waiting lists. */
export const VISA_TRAMITE: Rango = [1, 3]

/** Sperrkonto per year (the blocked account for the visa): 992 €/month for
    a study visa; 1,091 €/month for a language course, Chancenkarte or job
    search. To confirm with the embassy. */
export const SPERR_ANUAL: Rango = [11904, 13092]

/** The Berufserlaubnis's limit: § 10 Abs. 2 BÄO, «nur bis zu einer
    Gesamtdauer der ärztlichen Tätigkeit von höchstens zwei Jahren». Those
    granted in any Bundesland add up, and the time granted counts, not the
    time used (NiZzA's FAQ, Stand Dezember 2026). The exceptional extension
    of § 10 Abs. 3 isn't counted. */
export const BE_TOPE = 24

/** The answers to "¿Cuántos meses de Berufserlaubnis me concedieron ya…?":
    "0 meses", "1 mes", "2 meses" … "23 meses", "24 meses o más" (25) */
export const BE_MESES_OPS: readonly string[] = ['0 meses']
  .concat(Array.from({ length: 22 }, (_, i) => (i + 1) + (i === 0 ? ' mes' : ' meses')), ['23 meses', '24 meses o más'])

/** Month names, for the dates of the header */
export const MESES: readonly string[] = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/* ===========================================================================
   The 7 phases
   =========================================================================== */

export interface Fase {
  n: number
  nombre: string
  desc: string
}

export const FASES: readonly Fase[] = [
  { n: 1, nombre: 'Documentación', desc: 'Reunir título, Fächerindex, constancia del internado, habilitación y certificados, con traducción jurada. La forma (copia simple, copia certificada, apostilla) depende de cada Land.' },
  { n: 2, nombre: 'Alemán hasta B2', desc: 'Certificado B2 (telc/Goethe). Lo piden para la FSP; en muchos Länder también para presentar la solicitud.' },
  { n: 3, nombre: 'Solicitud al Bundesland', desc: 'Presentación del expediente (Antrag) ante la autoridad del Land. Primero llega la confirmación de recibo (Eingangsbestätigung).' },
  { n: 4, nombre: 'Revisión de la autoridad', desc: 'Por ley federal, desde el 01/11/2026 la Kenntnisprüfung es la regla y el Gutachten se elige dentro de las 4 semanas después de presentar; la decisión es vinculante. La autoridad revisa el expediente y admite a los exámenes.' },
  { n: 5, nombre: 'FSP', desc: 'Fachsprachprüfung: examen de alemán médico, en persona en Alemania. Aprobarla permite pedir la Berufserlaubnis; el sueldo llega cuando la tienes concedida y un puesto.' },
  { n: 6, nombre: 'Kenntnisprüfung', desc: 'Examen de conocimientos médicos. Desde el 01/11/2026 es la regla (ley federal); solo te libras si eliges el Gutachten y sale equivalente. Se puede preparar trabajando con la Berufserlaubnis.' },
  { n: 7, nombre: 'Approbation', desc: 'Licencia médica plena y definitiva.' },
]

/** Which rule of a Land's ficha replaces a phase's text ("Detalle de las
    fases"); a Land without a ficha keeps the general text */
export const CLAVE_FASE: Readonly<Record<number, string>> = { 1: 'docs', 3: 'solicitud', 4: 'revision', 5: 'fsp', 6: 'kp' }

/* ===========================================================================
   Rules and exam fees per Bundesland
   ===========================================================================
   Each figure cites its source (the Gebührenordnung or Gebührensatzung of
   the Ärztekammer, or a page or document of the Land's Approbation
   authority).
   RULE: sinDato = NOT FOUND IN AN OFFICIAL SOURCE. Never filled in with an
   estimate: shown as "a confirmar" and left OUT of the total.
   rev = months from the application to the Bescheid with the Gutachten;
   gut = the cost of the Gutachten, in euros. The other fields are only set
   for the Länder with a ficha (BW, Berlin, Niedersachsen). */

export interface TasaOk {
  ok: true
  min: number
  max: number
  src: string
  nota?: string
}
export interface TasaSinDato {
  ok: false
  nota: string
}
export type Tasa = TasaOk | TasaSinDato

const tasa = (min: number, max: number, src: string, nota?: string): TasaOk => ({ min, max, ok: true, src, nota })
const fija = (v: number, src: string, nota?: string): TasaOk => tasa(v, v, src, nota)
const sinDato = (nota: string): TasaSinDato => ({ ok: false, nota })

/** Where a rule of a ficha comes from: its tag in "Reglas de <Land>" */
export type Marca = 'OFICIAL' | 'FREIBURG' | 'SUPOSICION' | 'PENDIENTE'

export interface Regla {
  /** What it is about: "docs", "competencia", "solicitud", "revision", "fsp", "kp", "visa", "be", "caduca", "b2" */
  k: string
  t: string
  m: Marca
  d: string
}

export interface Land {
  /** The ficha the rules come from (only Länder with an up-to-date ficha) */
  ficha?: string
  rev: Rango
  /** Months to the admission to the KP, when the authority published them */
  revKP?: Rango
  gut?: Rango
  /** How the Gutachten's cost is written, when the authority publishes it */
  gutTexto?: string
  gutNota?: string
  /** The Gutachten's cost isn't published: why ("a confirmar") */
  gutPend?: string
  /** Who books the FSP: the authority at admission, or the client with the acknowledgement */
  fspInscribe?: 'admision' | 'acuse'
  /** Plain copies are enough (no apostille) */
  copiaSimple?: boolean
  /** false: the B2 can be sent after applying */
  b2AlPresentar?: boolean
  /** Official waiting lists (months), not shortened by more study hours */
  fspEspera?: Rango
  kpEspera?: Rango
  /** Months from the application to the admission, when published */
  admRango?: Rango
  /** Months from the application to the acknowledgement, when published */
  acuseRango?: Rango
  admTexto?: string
  admNota?: string
  /** The Approbation's fee (approbKP: with the Kenntnisprüfung, if it differs) */
  approb?: Tasa
  approbKP?: Tasa
  /** The Berufserlaubnis's fee */
  be?: Tasa
  fsp: Tasa
  kp: Tasa
  reglas?: readonly Regla[]
}

/** Keyed by state code, in the owner's (alphabetical) order */
export const LAND: Readonly<Record<string, Land>> = {
  /* BW: the owner's "FICHA BADEN-WUERTTEMBERG" (Antrag 01.11.2026, Anlage 1
     and 6 of 29.10.2026). In BW the RP books the FSP AFTER it receives the
     application, and the FSP and KP waits are waiting lists: more study hours
     don't shorten them. */
  bw: { ficha: 'FICHA BADEN-WUERTTEMBERG, recomprobada el 21/11/2026',
    rev: [12, 15], gut: [0, 2500],
    gutTexto: 'hasta 2.500 €', gutNota: 'El RP cobra en general hasta 2.500 € (en casos puntuales más, y avisa antes) y pide un anticipo de hasta 2.000 € antes de encargarlo. No publica un mínimo. Fuente: Anlage 1 BW, Stand 29.10.2026.',
    fspInscribe: 'admision', copiaSimple: true, b2AlPresentar: true, fspEspera: [4, 6], kpEspera: [8, 10],
    approb: fija(450, 'Anlage 1 BW, sección E, Stand 29.10.2026'),
    be: tasa(250, 350, 'Anlage 1 BW, sección E, Stand 29.10.2026', '250 € si es de hasta 1 año; 350 € si es de más de 1 año.'),
    fsp: fija(420, 'Página de FSP del RP Stuttgart, recomprobada el 21/11/2026', 'La Ärztekammer pide la transferencia por adelantado, antes de proponer la fecha.'),
    kp: fija(1100, 'Anlage 1 BW, Stand 29.10.2026', '1.100 € por intento. La cobra la Landesärztekammer.'),
    reglas: [
      { k: 'docs', t: 'Documentos', m: 'OFICIAL', d: 'Todo en copia simple: desde el 01/11/2026 ya no hacen falta apostilla, copias certificadas ni originales. Traducción jurada al alemán o al inglés, hecha en Alemania o en el extranjero; lo que está en alemán o inglés no se traduce. Cada traducción va grapada a una copia simple del documento. El B2 va dentro del sobre.' },
      { k: 'competencia', t: 'Probar que el RP Stuttgart es competente', m: 'OFICIAL', d: 'Desde el exterior basta UNO: Beratungsnachweis gratuito (IQ-Netzwerk o Bundesagentur für Arbeit, se puede hacer online), vínculo familiar en BW o promesa de empleo de BW (Anlage 3). Al llegar hay que vivir en BW como domicilio principal: si te instalas en otro Land, el RP deja de ser competente.' },
      { k: 'solicitud', t: 'Presentar', m: 'OFICIAL', d: 'Solo por correo postal al Regierungspräsidium Stuttgart, Referat 98, y solo con todos los documentos, en particular el B2. Si falta algo lo piden una sola vez y dan 3 meses; después, en general, rechazo con tasa de 100 €.' },
      { k: 'revision', t: 'Kenntnisprüfung o Gutachten', m: 'OFICIAL', d: 'La Kenntnisprüfung es la regla: no se marca nada y va la Anlage 4. El Gutachten solo si se marca en la página 4 del Antrag o se pide por escrito dentro de las 4 semanas después de que la solicitud llega al RP. La decisión es vinculante.' },
      { k: 'fsp', t: 'FSP', m: 'OFICIAL', d: 'La inscribe el RP cuando admite la solicitud completa; la espera es de unos 4 a 6 meses (dato del RP) y corre aunque sigas en tu país. La organiza la Landesärztekammer, 420 € por adelantado. Se rinde en persona en Alemania. Aprobarla permite pedir la Berufserlaubnis.' },
      { k: 'kp', t: 'Kenntnisprüfung', m: 'OFICIAL', d: 'Con la FSP aprobada, el RP inscribe automáticamente. Espera de unos 8 a 10 meses (dato del RP). 1.100 € por intento, 3 intentos en total. Las fechas no se mueven, tampoco para hacer un curso.' },
      { k: 'visa', t: 'Escrito para la visa (§16d)', m: 'FREIBURG', d: 'Según el Beratungszentrum Freiburg, a quien vive fuera el RP le manda por e-mail el acuse de recibo y la carta para la visa, que llega con la admisión. La Anlage 1 nueva ya no lo menciona.' },
      { k: 'be', t: 'Berufserlaubnis', m: 'OFICIAL', d: 'Requiere la FSP aprobada y una promesa de empleo de BW en el formulario Anlage 3. Se puede pedir en cualquier momento del procedimiento. Solo en BW, bajo supervisión, máximo 2 años en toda Alemania.' },
      { k: 'caduca', t: 'Papeles que se mandan después', m: 'OFICIAL', d: 'Good Standing, antecedentes penales y certificado médico (Anlage 2, firmado por un médico que ejerza en Alemania) se pueden mandar después, con menos de 3 meses al llegar al RP.' },
    ] },
  by: { rev: [8, 14], gut: [0, 1800],
    fsp: fija(550, 'BLÄK, página de Fachsprachenprüfung (06.07.2026)', 'La BLÄK dice «derzeit 550 Euro», sin ordenanza de tasas enlazada.'),
    /* Changed on our side (DECISIONS.md, 15 Dec 2026): the owner's file says
       the fee went up on 01/08/2026, which couldn't be confirmed */
    kp: sinDato('La Regierung von Oberbayern solo publica un máximo («bis zu 1.200 Euro» por intento), no el importe exacto. Pídelo por escrito a la Berufszulassungsstelle antes de dar una cifra.') },
  be: { ficha: 'FICHA BERLIN, verificada el 27/11/2026 y completada con las respuestas del LAGeSo por e-mail del 30/11 y del 03/12/2026',
    rev: [8, 16], gut: [1773, 2400], gutTexto: '1.773 – 2.400 € en promedio',
    gutNota: 'Antrag del LAGeSo (01/11/2026): en promedio 1.773 a 2.400 € según el trabajo, aparte de la tasa. Si sale que no eres equivalente, igual tienes que dar y pagar la Kenntnisprüfung.',
    fspInscribe: 'acuse', copiaSimple: true, b2AlPresentar: false, admRango: [9, 12], acuseRango: [3, 4], revKP: [9, 12],
    admTexto: 'El LAGeSo escribió (03/12/2026): el acuse de recibo con lo que falta llega 3 a 4 meses después de que entra la solicitud y, con el expediente completo, la admisión o el Feststellungsbescheid llegan 6 a 8 meses después. La suma de los dos tramos es cálculo nuestro.',
    admNota: 'acuse 3–4 meses + admisión 6–8 meses (LAGeSo)',
    approb: fija(430, 'Gebührenübersicht LAGeSo, Tarifstelle 51011', '430 € si eliges el Gutachten.'),
    approbKP: fija(250, 'Respuesta del LAGeSo por e-mail, 30/11/2026', '250 € si al presentar te decides por la Kenntnisprüfung (respuesta del LAGeSo, 30/11/2026).'),
    be: fija(150, 'Gebührenübersicht LAGeSo, Tarifstelle 51010', 'Con la formación terminada. Prórroga o cambio: 150 €.'),
    fsp: fija(550, 'Ärztekammer Berlin, Hinweise zum Fachsprachentest, Stand marzo 2026', 'Por transferencia, dentro de 2 semanas. Intentos sin límite, 550 € cada vez.'),
    kp: fija(540, 'LAGeSo, Gebührenübersicht, Tarifstelle 51036', 'La Gebührenübersicht dice «Stand Dezember 2022» y se republicó el 20/11/2026 con las mismas cifras.'),
    reglas: [
      { k: 'docs', t: 'Documentos', m: 'OFICIAL', d: 'Para solicitudes desde el 01/11/2026 el LAGeSo acepta SOLO copias simples y renuncia por completo a la apostilla y a la legalización (checklist de noviembre 2026 y respuesta del LAGeSo por e-mail del 30/11/2026). Todo lo que no esté en alemán va con traducción de un traductor público o jurado, también lo que esté en inglés. Se aceptan traductores jurados de tu país.' },
      { k: 'competencia', t: 'Probar que Berlín es competente', m: 'OFICIAL', d: 'Desde el exterior, UNO de estos: Standortvermerk de la ZSBA (gratis), mínimo 3 postulaciones a vacantes en Berlín, o invitaciones a entrevista. Viviendo en Berlín: promesa de empleo en Berlín o registro de domicilio principal.' },
      { k: 'solicitud', t: 'Presentar', m: 'OFICIAL', d: 'En copia por correo al LAGeSo (Postfach 31 09 29, 10639 Berlin) o en el buzón de Turmstraße 21. Desde el exterior la trabajan solo después de que llega el pago de la tasa. El B2 y la FSP se pueden mandar después de presentar.' },
      { k: 'revision', t: 'Kenntnisprüfung o Gutachten', m: 'OFICIAL', d: 'La Kenntnisprüfung es la regla. El Gutachten se elige dentro de 4 semanas desde que la solicitud LLEGA al LAGeSo (respuesta del 30/11/2026) y es vinculante. Si al presentar te decides por la Kenntnisprüfung, la tasa de la Approbation es 250 € (con Gutachten, 430 €). Plazos que dio el LAGeSo por e-mail (03/12/2026): acuse de recibo con todo lo que falta, 3 a 4 meses después de que entra la solicitud; con el expediente completo, 6 a 8 meses más hasta la admisión a la Kenntnisprüfung.' },
      { k: 'fsp', t: 'FSP', m: 'OFICIAL', d: 'No inscribe el LAGeSo: te inscribes tú en la Ärztekammer Berlin cuando recibes el acuse de recibo del LAGeSo que dice que tienes que dar la FSP; según el LAGeSo, ese acuse llega 3 a 4 meses después de que entra la solicitud (03/12/2026). 550 €, tres partes de 20 minutos, en persona. La espera no está publicada: el tiempo de la herramienta es estimación nuestra.' },
      { k: 'kp', t: 'Kenntnisprüfung', m: 'OFICIAL', d: 'La toma una comisión del LAGeSo, no la Kammer, normalmente de abril a junio y de octubre a diciembre. 540 €. Dos repeticiones; los intentos de otros Länder cuentan. Cuánto se espera: el LAGeSo dice que no lo puede responder en general (30/11/2026), así que el tiempo de la herramienta es estimación nuestra.' },
      { k: 'visa', t: 'Escrito para la visa (§16d)', m: 'OFICIAL', d: 'El LAGeSo respondió por escrito (03/12/2026): si sigues en el exterior, en lugar de la admisión a la Kenntnisprüfung recibes el Feststellungsbescheid (antes llamado Defizitbescheid) para pedir la visa, 6 a 8 meses después de completar el expediente. No se pide aparte: lo mandan por e-mail. El acuse de recibo no basta para la embajada.' },
      { k: 'be', t: 'Berufserlaubnis', m: 'OFICIAL', d: 'Se pide en el mismo Antrag. Requiere la FSP C1 aprobada. Solo en Berlín, máximo 2 años en toda Alemania. El LAGeSo puede condicionarla a una Kenntnisprüfung.' },
      { k: 'caduca', t: 'Papeles que caducan', m: 'OFICIAL', d: 'Führungszeugnis alemán (se pide siempre, también desde el exterior al Bundesamt für Justiz, 13 €), antecedentes de tu país, Good Standing y certificado médico (de un médico autorizado en Alemania): máximo 3 meses al llegar al LAGeSo. Se pueden mandar después.' },
    ] },
  bb: { rev: [3, 7], gut: [0, 1800],
    fsp: fija(487, 'LAVG, Hinweise zum Fachsprachtest (Ärzte), Stand abril 2026', 'El texto dice «z. Z. 487,00 Euro», o sea «por ahora».'),
    kp: fija(799, 'LAVG, Hinweise zur ärztlichen Kenntnisprüfung, Stand abril 2024', 'El texto dice «z.Z. 799,00 Euro», o sea «por ahora».') },
  hb: { rev: [5, 12], gut: [0, 1800],
    fsp: fija(530, 'Gebührenordnung ÄK Bremen del 26.06.2023, pos. 5.02, vigente desde el 08.08.2023'),
    kp: fija(730, 'Gebührenordnung ÄK Bremen del 26.06.2023, pos. 5.01, vigente desde el 08.08.2023', 'Reorganizar una fecha de examen cuesta 300 € aparte.') },
  hh: { rev: [5, 12], gut: [0, 1800],
    fsp: fija(550, 'Gebührenordnung ÄK Hamburg, pos. 4.1', 'Cancelar la FSP tras la citación cuesta 200 €.'),
    kp: fija(900, 'Gebührenordnung ÄK Hamburg, pos. 3.2 (mündlich-praktische Prüfung)', 'La ordenanza no dice literalmente «Kenntnisprüfung»: distingue prueba oral (470 €) de oral-práctica (900 €). La Kenntnisprüfung es oral-práctica, pero conviene que la Kammer lo confirme por escrito.') },
  he: { rev: [8, 14], gut: [0, 1800],
    fsp: tasa(500, 800, 'Kostensatzung LÄK Hessen, pos. 6200, Stand 01.07.2026', 'La Kammer publica un RANGO, no una cifra fija, y se paga por adelantado. No uses el punto medio: pídele el importe exacto a la LÄKH.'),
    kp: fija(1350, 'Kostensatzung LÄK Hessen, pos. 6100, Stand 01.07.2026') },
  mv: { rev: [5, 12], gut: [0, 1800],
    fsp: fija(700, 'Gebührenverzeichnis ÄK M-V, pos. 2.6, vigente desde el 01.04.2026'),
    kp: fija(640, 'Gebührenverzeichnis ÄK M-V, pos. 2.5, vigente desde el 01.04.2026') },
  ni: { ficha: 'FICHA NIEDERSACHSEN, actualizada el 04/12/2026 con los papeles de NiZzA Stand 11/2026 y su respuesta por e-mail del 03/12/2026',
    rev: [6, 12], gutPend: 'NiZzA no publica cuánto cuesta el Gutachten: el Antrag solo avisa que se cobra aparte (Auslagen).',
    fspInscribe: 'admision', copiaSimple: true, b2AlPresentar: true,
    approb: tasa(100, 600, 'Antrag NiZzA, Stand junio 2024', 'La tasa no es el total: el Antrag avisa que se suman gastos (copias, Gutachten, exámenes).'),
    be: fija(200, 'Antrag NiZzA, Stand junio 2024'),
    fsp: fija(595, 'NiZzA, aviso oficial de costos, vigente desde el 01.01.2026'),
    kp: fija(980, 'NiZzA, Informationsblatt Kenntnisprüfung, Stand 01.01.2026', 'Por adelantado y solo cuando NiZzA lo pide.'),
    reglas: [
      { k: 'docs', t: 'Documentos', m: 'OFICIAL', d: 'Checklist de NiZzA Stand 11/2026: los papeles se mandan en copia simple, bien legible. NiZzA puede pedir después originales o copias certificadas si lo necesita. Los papeles nuevos no mencionan la apostilla. Lo que no esté en alemán, sobre todo los títulos, va con traducción al alemán de un traductor público o jurado, hecha en Alemania o en el extranjero. Los antecedentes penales de otros países y el Good Standing pueden ir traducidos al alemán o al inglés. Sin fundas plásticas.' },
      { k: 'competencia', t: 'Probar que Niedersachsen es competente', m: 'OFICIAL', d: 'Desde el exterior basta UNA de estas: promesa de empleo escrita de un empleador de Niedersachsen, contrato o confirmación escrita de una Hospitation de al menos 3 meses con un empleador de Niedersachsen, o el Standortvermerk de la ZSBA (checklist Stand 11/2026). Viviendo en Alemania: domicilio principal en Niedersachsen.' },
      { k: 'solicitud', t: 'Presentar', m: 'OFICIAL', d: 'Por correo postal o mensajería a NiZzA, Berliner Allee 20 A, Hannover. Va con la Erklärung zu Parallelverfahren (formulario nuevo): no se puede tener una solicitud abierta en otro Land. Cerrado del 24/12/2026 al 03/01/2027. No hacer consultas de estado. NiZzA no publica en cuánto tiempo responde.' },
      { k: 'b2', t: 'B2 al presentar', m: 'SUPOSICION', d: 'Nuestra ficha no dice si NiZzA acepta la solicitud sin el B2. La herramienta calcula que se presenta con el B2 ya aprobado.' },
      { k: 'revision', t: 'Kenntnisprüfung o Gutachten', m: 'OFICIAL', d: 'La Kenntnisprüfung es la regla: si no eliges nada, NiZzA te anota para la Kenntnisprüfung sin trámite aparte. El Gutachten se elige con el formulario que NiZzA manda junto con el acuse de recibo, dentro de 4 semanas contadas desde la fecha de entrada que figura en ese acuse; la decisión es vinculante. Los papeles extra del Gutachten (resumen de materias con horas, contenidos de cada materia, pruebas de experiencia) tienen que llegar dentro de 6 meses (Informationsblatt Stand 11/2026).' },
      { k: 'fsp', t: 'FSP', m: 'OFICIAL', d: 'Solo existe dentro de un procedimiento abierto: la inscribe NiZzA y la Ärztekammer Niedersachsen da la fecha por lista de espera. 595 €. En persona. NiZzA no publica cuánto se espera: el tiempo de la herramienta es estimación nuestra.' },
      { k: 'kp', t: 'Kenntnisprüfung', m: 'OFICIAL', d: 'En Hannover, en alemán, un día. 980 €, por adelantado y solo cuando NiZzA lo pide; la fecha la da la Ärztekammer por lista de espera. Espera de "varios meses", sin cifra oficial: el tiempo de la herramienta es estimación nuestra. Tres intentos en total.' },
      { k: 'visa', t: 'Escrito para la visa (§16d)', m: 'OFICIAL', d: 'NiZzA respondió por escrito (03/12/2026): en medicina no emite ningún Defizitbescheid ni cartas especiales para la visa. El estado del trámite se prueba con sus últimas cartas y correos (acuse de recibo, carta de papeles faltantes, factura o fecha de la FSP, Berufserlaubnis), y si eso le alcanza a la embajada lo decide solo la embajada. Un acuse de recibo con fecha actual se pide a abteilung1@nizza.niedersachsen.de. Antes de calcular el viaje, confirmar con la embajada qué papel acepta.' },
      { k: 'be', t: 'Berufserlaubnis', m: 'OFICIAL', d: 'Requiere una promesa de empleo o un contrato con el período exacto; aquí no sirven ni el domicilio ni la Hospitation. NiZzA recomienda pedir Approbation y Berufserlaubnis juntas. 200 €. Los 2 años corren aunque no se use.' },
      { k: 'caduca', t: 'Papeles que caducan', m: 'OFICIAL', d: 'Certificado médico (de un médico que ejerza en Alemania o del médico asesor de la embajada alemana), antecedentes penales de cada país y Good Standing: máximo 3 meses al presentarlos (checklist Stand 11/2026). El Führungszeugnis alemán solo si viviste o vives en Alemania.' },
    ] },
  nw: { rev: [10, 18], gut: [0, 1800],
    fsp: tasa(400, 430, 'Gebührenordnung ÄK Nordrhein 2026 y Verwaltungsgebührenordnung ÄK Westfalen-Lippe', 'NRW tiene DOS Ärztekammern y cobran distinto: 430 € en Nordrhein y 400 € en Westfalen-Lippe.'),
    kp: fija(1050, 'Verwaltungsgebührenordnung ÄK Westfalen-Lippe, secc. F', 'La Kenntnisprüfung de TODO NRW la hace y la cobra la Ärztekammer Westfalen-Lippe, aunque el cliente viva en zona Nordrhein.') },
  rp: { rev: [3, 8], gut: [0, 1800],
    fsp: fija(470, 'Bezirksärztekammer Rheinhessen, Stand 01.01.2026', 'Si se cancela con menos de 14 días de antelación o no se presenta, se pierde el 100 %.'),
    kp: sinDato('Ni el LSJV, ni su hoja informativa de la Kenntnisprüfung, ni el portal de derecho del Land publican la tasa. Hay que pedirla por escrito al LSJV Koblenz.') },
  sl: { rev: [5, 12], gut: [0, 1800],
    fsp: sinDato('La Ärztekammer des Saarlandes no tiene página de FSP y su ordenanza de tasas no la contempla. Antes de presupuestar, confirma con el Landesamt für Soziales si el Saarland exige FSP o acepta un certificado C1.'),
    kp: sinDato('No aparece ni en la hoja informativa del Landesamt für Soziales, ni en el FAQ del Landesprüfungsamt, ni en la ordenanza de tasas de la Kammer.') },
  sn: { rev: [4, 10], gut: [220, 2860],
    fsp: fija(590, 'Gebührenverzeichnis 2026 de la Sächsische LÄK, pos. 5.4'),
    kp: sinDato('La Landesdirektion Sachsen no publica una tasa propia de la Kenntnisprüfung. Lo que sí publica es «Feststellung der Gleichwertigkeit nach Prüfungsaufwand im Einzelfall: 220–2.860 €», que es discrecional y ya está recogido arriba como peritaje.') },
  st: { rev: [3, 6], gut: [0, 1800],
    fsp: fija(500, 'Ärztekammer Sachsen-Anhalt, página de Sprachtest', 'La Kammer no publica fecha de vigencia.'),
    kp: sinDato('La toma el Landesverwaltungsamt de Halle, que no publica la tasa. Hay que pedirla al Landesprüfungsamt für Gesundheitsberufe.') },
  sh: { rev: [4, 8], gut: [0, 1800],
    fsp: fija(600, 'SHIBB, FAQ de médicos, Stand marzo 2024', 'La FSP no la toma la Kammer de Schleswig-Holstein sino la de Mecklenburg-Vorpommern, por encargo del SHIBB.'),
    kp: fija(400, 'Gebührensatzung ÄK Schleswig-Holstein, secc. VIII, consolidada al 18.12.2025', '400 € el primer intento. La repetición cuesta 750 €.') },
  th: { rev: [12, 22], gut: [0, 1800],
    fsp: fija(600, 'Landesärztekammer Thüringen, página de Fachsprachenprüfung', 'Su ordenanza fija un rango de 400 a 600 €; la Kammer concreta 600 € en su web.'),
    kp: sinDato('La cobra el Thüringer Landesverwaltungsamt, que no la publica. CUIDADO: los «400 €» que circulan salen de la posición J.6.b de la ordenanza de la Kammer, que es la prueba para homologar un título de ESPECIALISTA, no la Kenntnisprüfung de la Approbation. Son exámenes distintos.') },
}

/** Used when the answer isn't a known state (as in the owner's file) */
export const LAND_POR_DEFECTO = 'nw'

/** The state codes, in the order of the list */
export const BUNDESLAENDER: readonly string[] = Object.keys(LAND)

/** A state's German name, from the site's list ("nw" → "Nordrhein-Westfalen") */
export function nombreLand(code: string): string {
  return MAP_SHAPES.find((s) => s.id === code)?.name ?? code
}

/** Changed on our side (DECISIONS.md, 15 Dec 2026): the Länder whose exam
    fees have a cited source but haven't been checked again. Only their FSP
    and Kenntnisprüfung fees get the tag "falta comprobar" (they still count
    in the total). The fees of every other Land were checked in the official
    source by the owner's Claude on 15 Dec 2026. The budget note and the
    closing line name exactly these Länder. Reversible: one list. */
export const TASAS_FALTA_COMPROBAR: readonly string[] = ['hh', 'st', 'sh']

/** "Hamburg, Sachsen-Anhalt y Schleswig-Holstein" */
function enumerar(nombres: readonly string[]): string {
  return nombres.length <= 1 ? nombres.join('') : nombres.slice(0, -1).join(', ') + ' y ' + nombres[nombres.length - 1]
}
const LAENDER_FALTA_COMPROBAR = enumerar(TASAS_FALTA_COMPROBAR.map(nombreLand))

/* ===========================================================================
   The questions and their starting answers
   =========================================================================== */

export const PREGUNTAS: readonly Grupo[] = [
  { grupo: 'Mi perfil', campos: [
    { k: 'nombre', tipo: 'texto', label: 'Mi nombre', ph: 'Nombre y apellido' },
    { k: 'pais', tipo: 'texto', label: 'Mi país de origen', ph: 'Ej. Ecuador, Colombia, México…' },
    { k: 'perfil', tipo: 'opciones', label: 'Mi perfil profesional', ops: ['Recién graduado', 'Con experiencia', 'Especialista'] },
    { k: 'ubicacion', tipo: 'opciones', label: '¿Dónde estoy ahora?', ops: ['En mi país de origen', 'En otro país', 'Ya vivo en Alemania'] },
  ] },
  { grupo: 'Mi alemán', campos: [
    { k: 'nivel', tipo: 'opciones', label: 'Mi nivel de alemán', ops: ['Ninguno/A1', 'A2', 'B1', 'B2', 'C1', 'FSP aprobado'] },
    { k: 'cursoIdioma', tipo: 'opciones', label: '¿Tomo un curso de alemán ahora?', ops: ['Ninguno', 'En mi país', 'En Alemania', 'Ya lo concluí'] },
  ] },
  { grupo: 'Mis documentos', campos: [
    { k: 'documentos', tipo: 'opciones', label: 'Estado de mi expediente', ops: ['No iniciado', 'En proceso', 'Traducidos y apostillados', 'Completo y verificado'] },
  ] },
  { grupo: 'Mi solicitud', campos: [
    { k: 'solicitud', tipo: 'opciones', label: 'Estado de mi solicitud', ops: ['No presentada', 'En preparación', 'Presentada, esperando', 'Bescheid recibido'] },
    { k: 'bundesland', tipo: 'select', label: 'Bundesland al que apunto', ops: BUNDESLAENDER },
  ] },
  { grupo: 'Reconocimiento', campos: [
    { k: 'fsp', tipo: 'opciones', label: 'Mi FSP (alemán médico)', ops: ['No iniciado', 'Preparando', 'Fecha asignada', 'Aprobado'] },
    { k: 'via', tipo: 'opciones', label: '¿Qué vía elijo?', ops: ['Directo a la Kenntnisprüfung', 'Gutachten (evaluación de equivalencia)', 'Aún no lo decido'] },
    { k: 'kp', tipo: 'opciones', label: 'Estado de mi Kenntnisprüfung', ops: ['No aplica aún', 'Preparando', 'Fecha asignada', 'Aprobado', 'No me la exigen (equivalencia)'] },
  ] },
  { grupo: 'Complementos', campos: [
    { k: 'vivienda', tipo: 'opciones', label: '¿Tengo vivienda para cuando llegue a Alemania?', ops: ['Todavía no', 'Sí, resuelta'] },
    { k: 'hospitacion', tipo: 'opciones', label: 'Mis Hospitationen (prácticas)', ops: ['No iniciada', 'Planificada', 'En curso', 'Realizada'] },
    { k: 'berufserlaubnis', tipo: 'opciones', label: '¿Quiero la Berufserlaubnis provisional?', ops: ['Sí', 'No', 'No lo sé'] },
    { k: 'beMeses', tipo: 'select', label: '¿Cuántos meses de Berufserlaubnis me concedieron ya en Alemania?', ops: BE_MESES_OPS,
      ayuda: 'Suma las de cualquier Bundesland. Cuentan los meses concedidos, aunque no hayas trabajado con ellas. El máximo en toda Alemania es de 2 años.' },
  ] },
  { grupo: 'Mis recursos', campos: [
    { k: 'horas', tipo: 'opciones', label: 'Mis horas de estudio por semana', ops: ['<5', '5-15', '15-30', '30+ (tiempo completo)'] },
    { k: 'visa', tipo: 'opciones', label: 'Mi situación migratoria', ops: ['Necesito visa', 'Visa en trámite', 'Ya tengo permiso', 'Ciudadanía UE'] },
  ] },
]

export const DEFAULTS: Readonly<Respuestas> = {
  nombre: '', pais: '', perfil: 'Especialista', ubicacion: 'En mi país de origen',
  nivel: 'B1', cursoIdioma: 'Ninguno', documentos: 'En proceso',
  solicitud: 'No presentada', bundesland: 'nw',
  fsp: 'No iniciado', via: 'Aún no lo decido', kp: 'No aplica aún',
  vivienda: 'Todavía no', hospitacion: 'No iniciada', berufserlaubnis: 'No lo sé', beMeses: '0 meses',
  horas: '5-15', visa: 'Necesito visa',
}

/* ===========================================================================
   Months per phase, by answer
   =========================================================================== */

/** Study hours per week → how much the study phases stretch or shrink */
export const RITMO: Readonly<Record<string, number>> = {
  '<5': 1.25, '5-15': 1.0, '15-30': 0.85, '30+ (tiempo completo)': 0.7,
}

export const PLAZOS = {
  aleman: { 'Ninguno/A1': [12, 18], 'A2': [8, 12], 'B1': [5, 8], 'B2': [0, 0], 'C1': [0, 0], 'FSP aprobado': [0, 0] } as Readonly<Record<string, Rango>>,
  documentos: { 'No iniciado': [2, 4], 'En proceso': [1, 2], 'Traducidos y apostillados': [0, 1], 'Completo y verificado': [0, 0] } as Readonly<Record<string, Rango>>,
  /** Preparing and handing in the application, when not yet handed in */
  solicitud: [1, 2] as Rango,
  /** Already handed in ("Presentada, esperando"): this share of the Land's
      months is left, but at least this many months */
  revisionEnCurso: { factor: [0.4, 0.6] as Rango, minimo: [1, 2] as Rango },
  /** The file's review and the admission to the KP (the owner's estimate) */
  revKP: [1, 3] as Rango,
  fsp: { 'Aprobado': [0, 0], 'Fecha asignada': [1, 2], 'Preparando': [2, 4], 'No iniciado': [3, 5] } as Readonly<Record<string, Rango>>,
  /** The authority reviews the application and admits it (the owner's
      estimate where the Land doesn't publish it) */
  admision: [1, 3] as Rango,
  /** Already handed in: from half a month */
  admisionEnCurso: 0.5,
  /** The acknowledgement of receipt (the owner's estimate) */
  acuse: [0.25, 1] as Rango,
  kp: { 'Aprobado': [0, 0], 'Fecha asignada': [1, 3], 'Preparando': [4, 7], 'No aplica aún': [5, 9] } as Readonly<Record<string, Rango>>,
  kpPorDefecto: [5, 9] as Rango,
  approbation: [1, 2] as Rango,
}

/* ===========================================================================
   Money (euros)
   =========================================================================== */

export const COSTOS = {
  traducciones: [300, 800] as Rango,
  cursoAleman: { 'Ninguno/A1': [2000, 4000], 'A2': [1500, 3000], 'B1': [800, 2000], 'B2': [0, 0], 'C1': [0, 0], 'FSP aprobado': [0, 0] } as Readonly<Record<string, Rango>>,
  examenB2: [155, 230] as Rango,
  preparacionFsp: [0, 2000] as Rango,
  /** The Approbation's fee where the Land has none in its ficha (estimate) */
  approbation: [150, 1000] as Rango,
  visa: [75, 75] as Rango,
}

/** The three city sizes for the cost of living */
export type Tier = 'pequena' | 'media' | 'grande'

/** Cost of living per month in Germany, by city size */
export const VIDA_POR_MES: Readonly<Record<Tier, Rango>> = {
  grande: [1400, 1900], media: [1100, 1500], pequena: [900, 1300],
}
export const TIER_POR_DEFECTO: Tier = 'media'
export const TIERS: readonly { id: Tier; label: string }[] = [
  { id: 'pequena', label: 'Ciudad pequeña' },
  { id: 'media', label: 'Ciudad media / este' },
  { id: 'grande', label: 'Ciudad grande (München, Berlín…)' },
]

/** "Meses sin sueldo" typed by hand: kept between these */
export const MESES_MANUAL_LIMITES: Rango = [0, 99]

/* ===========================================================================
   Scores (0–100)
   =========================================================================== */

export const PUNTAJES = {
  nivel: { 'FSP aprobado': 100, 'C1': 90, 'B2': 75, 'B1': 45, 'A2': 25, 'Ninguno/A1': 10 } as Readonly<Record<string, number>>,
  /** Points added to the language score while taking a course */
  bonoCurso: 5,
  documentos: { 'Completo y verificado': 100, 'Traducidos y apostillados': 70, 'En proceso': 40, 'No iniciado': 10 } as Readonly<Record<string, number>>,
  tramite: { 'Bescheid recibido': 100, 'Presentada, esperando': 75, 'En preparación': 45, 'No presentada': 15 } as Readonly<Record<string, number>>,
  examenes: { todoAprobado: 100, fspAprobada: 75, fechaAsignada: 60, preparando: 45, otro: 20 },
  logistica: { enAlemania: 100, visaLista: 90, visaEnTramite: 60, otro: 25, vivienda: 10 },
  ritmo: { '30+ (tiempo completo)': 100, '15-30': 75, '5-15': 50, '<5': 25 } as Readonly<Record<string, number>>,
  /** From this score up: "Bien"; from `atencion` up: "Atención"; below: "Crítico" */
  bien: 75,
  atencion: 45,
}

/* ===========================================================================
   Texts made by the calculation
   =========================================================================== */

/** "Mi evaluación por áreas": each area's name and advice */
export const AREAS = {
  idioma: {
    area: 'Idioma',
    bien: 'Nivel sólido; enfocar el alemán médico (FSP).',
    atencion: 'Vas por buen camino: mantener ritmo constante hacia el B2 y planear el salto al alemán médico.',
    critico: 'Punto crítico: sin B2 no hay solicitud. Inscribirse ya en un curso con plan definido.',
    /** In a Land where the B2 can be sent after applying */
    criticoB2Despues: 'Punto crítico: sin B2 no hay FSP. Inscribirse ya en un curso con plan definido.',
  },
  documentacion: {
    area: 'Documentación',
    bien: 'Expediente listo: deja de ser el cuello de botella.',
    atencion: 'Avanzar con traducciones y, si el Land las pide, apostillas: los tiempos de apostilla (4–8 semanas) suelen sorprender.',
    /** In a Land where plain copies are enough */
    atencionCopiaSimple: 'Avanzar con las traducciones juradas y pedir a tiempo lo que tarda (Fächerindex, constancias).',
    critico: 'Empezar ya: reunir títulos, plan de estudios y certificados. Es la base de todo lo demás.',
  },
  tramite: {
    area: 'Trámite oficial',
    bien: 'En marcha; dar seguimiento activo a la autoridad.',
    /* One text for "Atención" and "Crítico", as in the owner's file */
    otro: 'La solicitud define todo el calendario: prepararla en cuanto documentos y B2 estén listos.',
  },
  examenes: {
    area: 'Exámenes',
    bien: 'Bien encaminado; asegurar plaza para lo que falte.',
    atencion: 'Mantener preparación estructurada; reservar fecha cuanto antes (listas largas).',
    critico: 'Empezar ya con el alemán médico (FSP): la espera de la autoridad es tiempo para prepararse.',
  },
  logistica: {
    area: 'Logística (visa/vivienda)',
    bien: 'Resuelto; enfocar energía en idioma y exámenes.',
    atencionVivienda: 'Vivienda resuelta: queda dar seguimiento a la visa.',
    atencion: 'Seguimiento a la visa y asegurar alojamiento inicial para el Anmeldung.',
    critico16d: 'Con B1 o más la visa depende del escrito de la autoridad (§16d): planificar el viaje desde la solicitud, no antes.',
    critico: 'Pedir cita en la embajada pronto: las listas de espera pueden tardar meses.',
  },
  ritmo: {
    area: 'Ritmo de estudio',
    bien: 'Ritmo excelente: cada mes de estudio intenso acorta la ruta.',
    atencion: 'Ritmo aceptable; si puedes subir horas, la ruta se acorta visiblemente.',
    critico: 'Con menos de 5 h/semana la ruta se alarga mucho: buscar bloques fijos de estudio.',
  },
}

/** "Qué resolver en paralelo y cuándo": the "cuándo" words */
export const CUANDO = {
  ahora: 'Ahora',
  proximo: 'Próximo',
  masAdelante: 'Más adelante',
  hecho: 'Hecho / no aplica',
} as const

export const PARALELO = {
  idioma: {
    n: 'Escuela de idiomas',
    hecho: 'Nivel de alemán suficiente para avanzar.',
    enMiPais: 'Avanzar hasta ~B1 en mi país y planificar un intensivo en Alemania para cerrar el B2 y el alemán médico.',
    /** A course in Germany with B1 or more, while still needing a visa */
    enAlemaniaSinVisaCurso: 'Ojo: con B1 la visa de curso de idioma ya no aplica (es solo hasta B1). Conviene cerrar el B2 en mi país o confirmar con la embajada antes de reservar el curso en Alemania.',
    enAlemania: 'Intensivo en Alemania hasta B2 aprovechando la inmersión; luego enfocar el alemán médico (FSP).',
    ninguno: 'Inscribirme ya: empezar en mi país hasta ~B1 y continuar con un intensivo en Alemania hasta B2. Es el tramo más largo de la ruta.',
  },
  visa: {
    n: 'Visa / embajada',
    enAlemania: 'Ya vivo en Alemania.',
    lista: 'Ya tengo permiso o ciudadanía UE.',
    enTramite: 'Dar seguimiento a la solicitud y preparar los documentos para el Anmeldung al llegar.',
    curso16f: 'Con A1/A2 y curso en Alemania: visa de curso de idioma (§16f), solo hasta B1. Pedir cita pronto (listas largas). Orientativo: confirmar con la embajada.',
    reconocimiento16d: 'Con B1 o más: visa de reconocimiento (§16d). La embajada pide un escrito de la autoridad (Feststellungs-, Teilanerkennungs-, Zwischen-, Ersatz- o Defizitbescheid); la Eingangsbestätigung no basta. Se pide después de la admisión. Orientativo: confirmar con la embajada o un asesor de migración.',
  },
  vivienda: {
    n: 'Vivienda',
    enAlemania: 'Ya vivo en Alemania.',
    resuelta: 'Ya tengo dónde vivir al llegar (por la escuela, el empleador o por mi cuenta). Al llegar: registrar el domicilio (Anmeldung)',
    /** The end of "resuelta" in Baden-Württemberg, and elsewhere */
    resueltaFinBw: ' como domicilio principal en Baden-Württemberg, porque el RP Stuttgart solo sigue siendo competente si vivo en el Land.',
    resueltaFin: '.',
    otro: 'Dos momentos: un alojamiento inicial (temporal o reservado) que puede ser necesario para el expediente de visa, y la vivienda definitiva con el registro de domicilio (Anmeldung) al llegar.',
  },
  hospitationen: {
    n: 'Hospitationen',
    realizada: 'Prácticas de observación clínica ya realizadas.',
    enCurso: 'Aprovechar para pulir el alemán médico, conseguir referencias y abrir puertas a un puesto y a la Berufserlaubnis.',
    ahora: 'Gestionar prácticas de observación; solaparlas con la preparación de FSP y de la Kenntnisprüfung.',
    despues: 'Planificarlas para cuando alcance ~B1 y esté en Alemania; van en paralelo a la preparación de idioma y conocimientos.',
  },
}

/** "Mis prioridades ahora" (at most 4 are shown). `land` is the German name. */
export const PRIORIDADES = {
  documentacion: {
    t: 'Cerrar documentación',
    /** A Land with a ficha uses its "docs" rule instead */
    sinFicha: (land: string) => 'Completar traducciones juradas y, si ' + land + ' lo pide, apostillas o copias certificadas. Este Land no tiene ficha actualizada tras la reforma: confirmar la forma antes de pagar.',
  },
  competencia: { t: (land: string) => 'Probar la competencia de ' + land },
  aleman: {
    t: 'Alemán a B2',
    d: 'Alcanzar el B2 certificado: es la llave para poder solicitar.',
    b2Despues: (land: string) => 'Alcanzar el B2 certificado. En ' + land + ' se puede presentar antes y mandarlo después, pero sin B2 no hay FSP.',
  },
  visaCurso: { t: 'Preparar la visa de curso de idioma', d: 'Con A1/A2 se puede entrar con visa de curso de idioma (§16f) para estudiar hasta B1 en Alemania. Pedir cita en la embajada pronto (listas largas). Orientativo: confirmar con la embajada.' },
  /** reglaVisa: the Land's "visa" rule, if it has one (with a space after it) */
  visaAntes: {
    t: 'Planificar la visa después de presentar',
    d: (reglaVisa: string | null) => 'Con B1 o más la visa va por §16d y la embajada pide un escrito de la autoridad; la Eingangsbestätigung no basta. ' + (reglaVisa ? reglaVisa + ' ' : '') + 'Orientativo: confirmar con la embajada o un asesor de migración.',
  },
  visaDespues: {
    t: 'Visa: esperar el escrito de la autoridad',
    d: (reglaVisa: string | null) => 'Para la visa §16d la embajada pide un Bescheid o escrito de la autoridad; la Eingangsbestätigung no alcanza. ' + (reglaVisa ? reglaVisa + ' ' : '') + 'Orientativo: confirmar con la embajada o un asesor de migración.',
  },
  solicitud: { t: 'Presentar la solicitud', d: (land: string) => 'Entregar el Antrag en ' + land + ': al hacerlo arranca la revisión y, con ella, la espera de los exámenes.' },
  fsp: {
    t: 'Ir por la FSP ya',
    admision: (land: string) => 'En ' + land + ' la fecha te la asigna la autoridad cuando admite tu solicitud: presentarla es lo que arranca la espera, aunque sigas en tu país. ',
    acuse: (land: string) => 'En ' + land + ' te inscribes tú en la Ärztekammer en cuanto llega el acuse de recibo del LAGeSo. ',
    otro: 'No depende del Bescheid: depende del alemán y de estar en Alemania para rendirla. ',
    conSueldo: 'Es el examen que te permite pedir la Berufserlaubnis. Con ella concedida y un puesto en el Land, empiezas a cobrar sueldo de médico.',
    sinSueldo: 'Es requisito para la Approbation.',
  },
  seguir: {
    gutachten: 'Seguir el Gutachten',
    kp: 'Seguir la admisión a la KP',
    dGutachten: (land: string) => 'Dar seguimiento a la autoridad de ' + land + '. El Gutachten corre en paralelo: no frena la FSP ni el sueldo.',
    dAdmision: (land: string, conVisa: boolean) => 'En ' + land + ' la admisión es la que te inscribe a la FSP' + (conVisa ? ' y te da el escrito para la visa' : '') + '. Mientras tanto, preparar la FSP.',
    dOtro: 'La admisión te habilita a los exámenes. Mientras tanto, preparar la FSP.',
  },
  decidirVia: { t: 'Decidir la vía antes de presentar', d: 'Kenntnisprüfung directa o Gutachten: cambia meses de espera y cientos o miles de euros. Mira la comparación de abajo.' },
  hospitationen: { t: 'Arrancar Hospitationen', d: 'Prácticas en paralelo al estudio: idioma médico, contexto clínico y contactos laborales.' },
  kp: { t: 'Reservar la Kenntnisprüfung', d: 'Listas largas: agendar plaza cuanto antes. La preparación puede hacerse trabajando con la Berufserlaubnis.' },
  berufserlaubnis: {
    t: 'Solicitar Berufserlaubnis y buscar puesto',
    d: (quedan: number) => 'Con la FSP aprobada ya puedes trabajar como médico, con el mismo sueldo que tendrás con la Approbation. No hace falta esperar el Bescheid. Me quedan ' + quedan + ' de los 24 meses que permite la ley en toda Alemania.',
  },
}

/** The timeline's rows: names, notes and the words inside a row */
export const GANTT = {
  siGutachtenExige: ' (si el Gutachten la exige)',
  notaFsp: 'abre la puerta a la Berufserlaubnis',
  noAplicaEquivalencia: 'No aplica (equivalencia)',
  revisionGutachten: 'Gutachten → Bescheid',
  revisionKp: 'Revisión → admisión a la KP',
  bescheidRecibido: 'Bescheid recibido',
  notaGutachten: 'solo condiciona la KP y la Approbation',
  notaInscribeVisa: 'inscribe a la FSP y da el escrito para la visa',
  notaInscribe: 'inscribe a la FSP',
  notaAdmite: 'admite a los exámenes',
  trabajo: 'Trabajo con Berufserlaubnis',
  notaQuedan: (quedan: number) => 'sueldo; me quedan ' + quedan + ' de 24 meses',
  notaMismoSueldo: 'sueldo: mismo que con Approbation',
  sinBerufserlaubnis: 'Sin Berufserlaubnis',
  notaTope: 'se acabó el tope de 2 años',
  berufserlaubnis: 'Berufserlaubnis',
  descartada: 'Descartada',
  topeUsado: 'Tope de 2 años ya usado',
  requiereFsp: 'Requiere FSP aprobada',
  enMiPais: 'En mi país',
  notaEnMiPais: 'sin costo de vida en Alemania',
  visa: 'Visa / embajada',
  visa16d: ' (§16d)',
  visa16f: ' (§16f)',
  notaVisa16d: 'necesita el escrito de la autoridad',
  notaVisa16f: 'visa de curso de idioma',
  resuelto: 'Resuelto',
  anmeldung: 'Anmeldung al llegar',
  notaViviendaResuelta: 'vivienda ya resuelta',
  viviendaAnmeldung: 'Vivienda y Anmeldung',
  enAlemania: 'En Alemania',
  vivienda: 'Vivienda',
  hospitationen: 'Hospitationen',
  hecho: 'Hecho',
}

/** "¿De dónde sale ese tiempo?": the stretches of the critical path */
export const TRAMOS = {
  solicitud: 'Idioma, documentos y solicitud',
  admision: 'Admisión y espera de la FSP',
  acuse: 'Acuse, inscripción y FSP',
  fspEnAlemania: 'FSP',
  fspDeFuera: 'Visa, viaje y FSP',
  kpGutachten: 'Bescheid y Kenntnisprüfung',
  kp: 'Espera y Kenntnisprüfung',
  approbation: 'Approbation',
}

/** The budget's lines. `land` is the German name. */
export const PARTIDAS = {
  traducciones: 'Traducciones juradas',
  traduccionesApostillas: 'Traducciones juradas + apostillas',
  cursos: 'Cursos de alemán hasta B2',
  examenB2: 'Examen B2 (telc/Goethe)',
  preparacionFsp: 'Preparación alemán médico FSP (hay recursos gratuitos)',
  tasaFsp: (land: string) => 'Tasa FSP (' + land + ')',
  tasaKp: (land: string, siGutachten: boolean) => 'Tasa Kenntnisprüfung (' + land + ')' + (siGutachten ? ' · solo si el Gutachten la exige' : ''),
  peritaje: (land: string) => 'Peritaje del Gutachten (' + land + ') · lo pagas tú',
  approbationLand: (land: string) => 'Tasa de Approbation (' + land + ')',
  approbation: 'Tasa de Approbation',
  berufserlaubnis: (land: string) => 'Tasa de la Berufserlaubnis (' + land + ')',
  visa: 'Visa nacional (categoría D)',
}

/* ===========================================================================
   Texts of the page and the report, in the report's order
   =========================================================================== */

/** "Reglas de <Land>": the tag of each kind of rule */
export const MARCAS: Readonly<Record<Marca, string>> = {
  OFICIAL: 'Oficial', FREIBURG: 'Asesoría Freiburg', SUPOSICION: 'Suposición', PENDIENTE: 'Por confirmar',
}

const mesesTexto = (x: number, y: number) => (x === y ? x + (x === 1 ? ' mes' : ' meses') : x + '–' + y + ' meses')

export const TEXTOS = {
  /* The answers column */
  respuestasTitulo: 'Mis respuestas',
  respuestasSub: 'La ruta se recalcula al instante con cada respuesta.',
  reiniciar: 'Reiniciar',
  /* The owner's file says "Descargar PDF" (it makes the PDF itself) */
  guardarPdf: 'Guardar PDF',

  /* Header */
  marca: 'Medical Network LATAM',
  sinNombre: 'Mi caso',
  faseActual: 'Fase actual',
  tiempoRestante: 'Tiempo estimado restante',
  meses: (min: number, max: number) => min + '–' + max + ' meses',
  llegada: 'Llegada a Alemania aprox.',
  primerSueldo: 'Primer sueldo aprox.',
  sinBerufserlaubnis: 'Sin Berufserlaubnis',
  approbationAprox: 'Approbation aprox.',
  /** The line under the figures: "<Bescheid | Admisión a la KP> en <Land>: rango estimado …" */
  pieInicioGutachten: 'Bescheid',
  pieInicioKp: 'Admisión a la KP',
  pieEn: ' en ',
  pieRango: (min: number, max: number, barra: string, viaKp: boolean) => ': rango estimado ' + min + '–' + max + ' meses (barra "' + barra + '"' + (viaKp ? ', vía Kenntnisprüfung directa' : '') + '). ',
  pieGutachten: 'El Gutachten corre en paralelo: no retrasa la FSP ni el sueldo, solo condiciona la Kenntnisprüfung y la Approbation.',
  pieAdmision: (land: string) => 'En ' + land + ' la admisión es la que te inscribe a la FSP: de ella depende cuándo empieza el sueldo.',
  pieAcuse: (land: string) => 'En ' + land + ' la FSP se pide con el acuse de recibo; la admisión cuenta para la visa y la Kenntnisprüfung.',
  pieAdmite: 'La admisión te habilita a los exámenes.',
  pieNoPublica: ' La autoridad no publica este plazo; es cálculo nuestro.',

  /* Reglas de <Land> (only a Land with a ficha) */
  reglasTitulo: (land: string) => 'Reglas de ' + land + ' que aplican a mi caso',
  reglasSub: (ficha: string) => 'Sacadas de la ' + ficha + '. Cada Land tiene sus propias reglas: estas no valen para otro.',
  /* … or, without a ficha, this note */
  sinFicha: (land: string) => land + ' todavía no tiene ficha actualizada tras la reforma del 01/11/2026.',
  sinFichaTasasOk: 'Las tasas de examen de este Land están comprobadas en la fuente oficial',
  sinFichaTasasFalta: 'Las tasas de examen de este Land tienen fuente citada, pero falta volver a comprobarlas',
  sinFichaResto: ', y los tiempos, la forma de los documentos y la competencia son orientativos: confirmarlos con la autoridad antes de decidir. Por ahora, los Länder con ficha al día son Baden-Württemberg, Niedersachsen y Berlin.',

  /* ¿De dónde sale ese tiempo? */
  tiempoTitulo: '¿De dónde sale ese tiempo?',
  tiempoSub: 'Peso de cada tramo de la ruta crítica (estimado).',
  tramo: (l: string, meses: number) => l + ' · ' + meses + ' m',
  tiempoPie: 'Los tramos van uno detrás de otro y suman el total. Lo que manda el calendario es llegar a la FSP: depende del alemán, de la admisión de la solicitud y, si vienes de fuera, de la visa.',

  /* Only when the file is complete without B2 */
  alertaB2Titulo: 'Revisar consistencia · ',
  alertaB2: 'El expediente de solicitud incluye el certificado B2. Con el nivel de alemán indicado, el expediente aún no estaría realmente completo.',

  /* ¿Kenntnisprüfung directa o Gutachten? (only "Aún no lo decido") */
  viaTitulo: '¿Kenntnisprüfung directa o Gutachten?',
  viaSub: 'Desde la reforma del 01/11/2026 la Kenntnisprüfung es la regla. El Gutachten solo se hace si lo pides, y lo pagas tú. La ruta de arriba está calculada con la Kenntnisprüfung directa.',
  viaKp: 'Directo a la Kenntnisprüfung',
  viaKpRevision: 'Revisión → admisión',
  viaApprobation: 'Approbation',
  viaPeritaje: 'Peritaje',
  viaPeritajeEstimado: 'Peritaje (estimado)',
  viaPeritajeKp: '0 €',
  viaExamen: 'Examen',
  viaExamenSiempre: 'Sí, siempre',
  viaGutachten: 'Gutachten',
  viaEspera: 'Espera del Bescheid',
  viaEquivalente: 'Approbation si eres equivalente',
  viaExigeExamen: 'Approbation si exige el examen',
  viaPie: 'El primer sueldo no cambia con la vía: llega con la FSP y la Berufserlaubnis. Lo que cambia es cuándo llega la Approbation y cuánto pagas. Tiempos de revisión y peritaje: estimación nuestra, las autoridades no los publican.',

  /* Mis prioridades ahora */
  prioridadesTitulo: 'Mis prioridades ahora',
  sinPrioridades: 'Sin acciones pendientes según mis respuestas.',

  /* Mi ruta planeada */
  rutaTitulo: 'Mi ruta planeada',
  rutaSub: (land: string) => 'Línea de tiempo (meses desde hoy) con los plazos de ' + land + '. Arriba la ruta principal; abajo, lo que corre en paralelo, incluida la revisión de la autoridad y el periodo con sueldo.',
  rutaPrincipal: 'Ruta principal',
  enParalelo: 'En paralelo',
  hecho: '✓ hecho',
  leyendaFase: 'Fase',
  leyendaEnCurso: 'En curso',
  leyendaParalelo: 'Paralelo',
  leyendaSueldo: 'Sueldo (con Berufserlaubnis y puesto, hasta la Approbation o el tope de 2 años)',

  /* Qué resolver en paralelo y cuándo */
  paraleloTitulo: 'Qué resolver en paralelo y cuándo',
  paraleloSub: 'Trámites que se planifican a la par del idioma y los exámenes.',

  /* Detalle de las fases */
  fasesTitulo: 'Detalle de las fases',
  estadoNoAplica: 'No aplica',
  estadoCompletado: 'Completado',
  estadoEnCurso: 'En curso',
  estadoPendiente: 'Pendiente',
  fasesPie: 'La Berufserlaubnis es opcional: requiere la FSP aprobada y una promesa de empleo del Land (en BW, Anlage 3). No espera al Bescheid. Se trabaja con ella hasta la Approbation o hasta que se cumplen los 2 años en toda Alemania, lo que llegue primero, con el mismo sueldo, y la Kenntnisprüfung se prepara trabajando.',

  /* Mi presupuesto estimado */
  presupuestoTitulo: 'Mi presupuesto estimado',
  presupuestoSub: 'La pregunta no es cuánto cuesta todo el proceso, sino cuánto dinero necesito tener antes de empezar. Lo que cae mientras cobro sueldo ya no sale de mis ahorros.',
  reunirTitulo: 'Lo que necesito reunir',
  reunirSub: (hayHueco: boolean) => 'Desde hoy hasta mi primer sueldo como médico' + (hayHueco ? ', más los meses sin sueldo entre el fin de la Berufserlaubnis y la Approbation' : '') + '.',
  mesesSinSueldo: 'Meses sin sueldo',
  volverAlCalculo: (min: number, max: number) => 'volver al cálculo (' + min + '–' + max + ')',
  calculado: (min: number, max: number) => 'calculado: ' + min + '–' + max + ' · edítalo si sabes el dato real',
  estimado: 'estimado',
  faltaComprobar: 'falta comprobar',
  aConfirmar: 'a confirmar',
  mesesTexto,
  costoDeVida: (meses: string, vidaMin: string, vidaMax: string) => 'Costo de vida · ' + meses + ' en Alemania sin sueldo × ' + vidaMin + '–' + vidaMax + '/mes',
  sperrkonto: 'Sperrkonto para la visa (bloqueado; es el mismo dinero con el que vivo al llegar, no se suma)',
  costoDespues: (meses: string, vidaMin: string, vidaMax: string) => 'Costo de vida después de la Berufserlaubnis · ' + meses + ' sin sueldo hasta la Approbation (tope de 2 años) × ' + vidaMin + '–' + vidaMax + '/mes',
  capital: 'Capital que necesito',
  sinPendientes: ' · sin lo que falta confirmar',
  sumaSperr: (hayHueco: boolean) => 'Tasas + lo que sea mayor entre el costo de vida y el Sperrkonto' + (hayHueco ? ' + los meses sin sueldo después de la Berufserlaubnis' : '') + '.',
  enMiPais: (meses: string) => 'Sigo en mi país unos ' + meses + ' meses: ese tiempo no cuenta como costo de vida en Alemania.',
  sueldoTitulo: (mes: number) => 'A partir del mes ~' + mes + ': sueldo de médico',
  sueldoTexto: (meses: number) => 'Con la FSP aprobada pido la Berufserlaubnis. El sueldo empieza cuando la tengo concedida y empiezo en un puesto (en BW hace falta la promesa de empleo, Anlage 3). Es el mismo sueldo que con la Approbation. Desde ese punto, estos ' + meses + ' meses de costo de vida y lo que caiga en ese tiempo salen del salario, no de mis ahorros.',
  sueldoPie: 'No se suma al capital de arriba: para entonces ya tengo ingresos.',
  topeUsadoCaja: 'Ya me concedieron los 24 meses de Berufserlaubnis que permite la ley en toda Alemania (§ 10 BÄO): no me pueden dar otra, salvo una excepción en un caso particular que no se cuenta aquí. Por eso el costo de vida corre a mi cargo hasta la Approbation.',
  sinBerufserlaubnisCaja: 'El cálculo asume que descarto la Berufserlaubnis, así que el costo de vida corre a mi cargo hasta la Approbation. Con la FSP aprobada podría trabajar bastante antes y bajar mucho esta cifra.',
  huecoTitulo: 'La Berufserlaubnis se acaba antes de la Approbation',
  huecoTexto: (beYa: number, quedan: number, meses: string) => 'La ley permite la Berufserlaubnis por un máximo de 2 años en toda Alemania, sumando las de todos los Länder y aunque no se usen. ' +
    (beYa > 0 ? 'Ya tengo concedidos ' + beYa + ' meses, así que me quedan ' + quedan + '. ' : '') +
    'Con esta ruta me quedarían ' + meses + ' sin sueldo antes de la Approbation. Ir más allá de los 2 años es una excepción que hay que justificar y no está garantizada: aquí no se cuenta.',
  pendientesTitulo: (n: number, land: string) => (n === 1 ? 'Falta una tasa por confirmar' : 'Faltan ' + n + ' tasas por confirmar') + ' en ' + land,
  pendientesPie: 'No las inventamos ni las estimamos: la autoridad no las publica. Quedan fuera del total hasta tenerlas por escrito.',
  notaSperrkonto: { b: 'Sperrkonto (cuenta bloqueada):', t: 'la visa exige tener bloqueado ~11.904 €/año (992 €/mes) para visa de estudios, o ~13.092 €/año (1.091 €/mes) para Chancenkarte, visa de curso de idioma o búsqueda de empleo. Para procesos de más de 12 meses la embajada puede pedir la prueba por toda la duración, así que la cifra real suele ser mayor. No es un gasto perdido: se recupera mes a mes para vivir. Confirmar con la embajada.' },
  notaVisa16d: { b: 'Visa con B1 o más:', t: 'la visa de curso de idioma (§16f) es solo para aprender alemán hasta B1. Con un nivel más alto la visa va por §16d (reconocimiento) y la embajada pide un escrito de la autoridad: Feststellungs-, Teilanerkennungs-, Zwischen-, Ersatz- o Defizitbescheid. La confirmación de recibo (Eingangsbestätigung) no alcanza. Por eso el viaje se calcula después de la admisión. Orientativo: confirmar con la embajada o con un asesor de migración.' },
  notaSueldo: { b: 'Cuándo empieza el sueldo:', t: 'la FSP aprobada no trae sueldo por sí sola. Hacen falta tres cosas: la FSP aprobada, un puesto con promesa de empleo y la Berufserlaubnis concedida. Calculo hasta 3 meses después de la FSP para tener las tres. No hay plazo oficial: el objetivo es entrar directo, pero puede demorar.' },
  notaTope: { b: 'Hasta cuándo dura el sueldo:', t: 'la Berufserlaubnis se concede como máximo por 2 años en toda Alemania (§ 10 BÄO). Se suman las de todos los Länder y cuenta el tiempo concedido, no el trabajado. El cálculo cuenta el sueldo hasta la Approbation o hasta que se acaban esos 2 años, lo que llegue primero.' },
  /* Changed on our side (DECISIONS.md, 15 Dec 2026): the sentence about
     which Länder are checked is made from TASAS_FALTA_COMPROBAR */
  notaTasas: {
    b: 'De dónde salen las tasas de examen:',
    t: 'de la ordenanza de tasas o la página oficial de cada Ärztekammer o autoridad del Land. ' +
      (TASAS_FALTA_COMPROBAR.length
        ? 'Están comprobadas en la fuente oficial en todos los Länder menos ' + LAENDER_FALTA_COMPROBAR + ': ahí la cifra tiene fuente citada, pero falta volver a comprobarla, suma en el total y va marcada «falta comprobar».'
        : 'Están comprobadas en la fuente oficial en todos los Länder.') +
      ' Lo marcado como «estimado» es cálculo nuestro, no dato oficial. Las tasas cambian: confirmar antes de comprometer un presupuesto.',
  },

  /* Mi evaluación por áreas */
  evaluacionTitulo: 'Mi evaluación por áreas',
  de100: '/100',
  bien: 'Bien',
  atencion: 'Atención',
  critico: 'Crítico',

  /* Closing line. Changed on our side (DECISIONS.md, 15 Dec 2026): the
     sentence about the checked fees follows TASAS_FALTA_COMPROBAR */
  firma: 'Medical Network LATAM · Análisis orientativo generado con mis respuestas · ' +
    (TASAS_FALTA_COMPROBAR.length
      ? 'Tasas de examen comprobadas en la fuente oficial en todos los Länder menos ' + LAENDER_FALTA_COMPROBAR + ', que tienen fuente citada pero falta volver a comprobar.'
      : 'Tasas de examen comprobadas en la fuente oficial en todos los Länder.') +
    ' Fichas al día con la reforma del 01/11/2026: Baden-Württemberg (21/11/2026), Niedersachsen (04/12/2026) y Berlin (04/12/2026). El resto son estimaciones sujetas a cambio',
}
