import type { Browser } from 'playwright'

/* Placeholder pictures and PDFs for the made-up posts and documents.

   Everything is drawn here, as simple shapes and text (no photos, never a
   real person), and turned into a JPEG or a PDF by the same browser that
   takes the screenshots. Nothing is downloaded. */

const TEAL = '#113b40'
const CREAM = '#f6f0df'
const MINT = '#33db95'
const MUTED = '#4a7875'

/** A desk with a form on it, seen from above (the "photo" of the BW post) */
function deskSvg(): string {
  const lines = Array.from({ length: 9 }, (_, i) =>
    `<rect x="560" y="${300 + i * 58}" width="${i % 3 === 2 ? 380 : 620}" height="16" rx="8" fill="#c9c3b3"/>`).join('')
  const boxes = Array.from({ length: 4 }, (_, i) =>
    `<rect x="${560 + i * 170}" y="860" width="140" height="60" rx="6" fill="none" stroke="#c9c3b3" stroke-width="6"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200" viewBox="0 0 1600 1200">
    <defs>
      <linearGradient id="wood" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#b98a5c"/><stop offset="1" stop-color="#8d6440"/>
      </linearGradient>
      <filter id="shadow" x="-10%" y="-10%" width="130%" height="130%">
        <feDropShadow dx="18" dy="24" stdDeviation="22" flood-color="#000" flood-opacity=".35"/>
      </filter>
    </defs>
    <rect width="1600" height="1200" fill="url(#wood)"/>
    ${Array.from({ length: 14 }, (_, i) => `<path d="M0 ${60 + i * 85} C 400 ${30 + i * 85}, 1200 ${110 + i * 85}, 1600 ${70 + i * 85}" stroke="#7a5535" stroke-opacity=".25" stroke-width="5" fill="none"/>`).join('')}
    <g transform="rotate(-6 800 600)" filter="url(#shadow)">
      <rect x="480" y="140" width="780" height="960" fill="#fbfaf6"/>
      <rect x="560" y="200" width="420" height="34" rx="6" fill="${TEAL}"/>
      ${lines}${boxes}
      <rect x="560" y="980" width="260" height="10" fill="#c9c3b3"/>
    </g>
    <g transform="rotate(28 1330 820)" filter="url(#shadow)">
      <rect x="1250" y="520" width="34" height="560" rx="10" fill="${TEAL}"/>
      <polygon points="1250,1080 1284,1080 1267,1140" fill="#e9d9b0"/>
    </g>
    <g filter="url(#shadow)">
      <circle cx="250" cy="300" r="150" fill="${CREAM}"/>
      <circle cx="250" cy="300" r="112" fill="#e3d6b8"/>
      <path d="M380 300 q90 0 90 80 v40 h-40 v-40 q0-40-50-40 z" fill="${CREAM}"/>
    </g>
    <g filter="url(#shadow)">
      <path d="M140 820 c0 -120 220 -120 220 0 v120 c0 60 -60 100 -110 100 s-110 -40 -110 -100 z" fill="none" stroke="#2b2b2b" stroke-width="22" stroke-linecap="round"/>
      <circle cx="250" cy="1040" r="46" fill="#2b2b2b"/><circle cx="250" cy="1040" r="24" fill="#8a8a8a"/>
    </g>
  </svg>`
}

/** The welcome post's picture: the wordmark on teal, with soft shapes */
function welcomeSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
    <rect width="1600" height="900" fill="${TEAL}"/>
    <circle cx="1320" cy="160" r="300" fill="${MUTED}" fill-opacity=".35"/>
    <circle cx="180" cy="820" r="260" fill="${MINT}" fill-opacity=".18"/>
    <rect x="160" y="300" width="18" height="300" fill="${MINT}"/>
    <text x="220" y="420" font-family="Albert Sans, Arial, sans-serif" font-size="150" font-weight="700" fill="${CREAM}">MNL</text>
    <text x="224" y="520" font-family="Albert Sans, Arial, sans-serif" font-size="54" fill="${CREAM}">Tu plataforma, paso a paso</text>
    <text x="224" y="585" font-family="Albert Sans, Arial, sans-serif" font-size="34" fill="${CREAM}" fill-opacity=".75">Medical Network LATAM</text>
  </svg>`
}

/** One page of a made-up PDF, as HTML (A4 at 96 px per inch) */
function documentHtml(title: string, subtitle: string, rows: string[]): string {
  const list = rows.map((r, i) =>
    `<li><span class="n">${i + 1}</span><span>${r}</span><span class="box"></span></li>`).join('')
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>
    @page { size: A4; margin: 0 }
    html, body { margin: 0 }
    body { width: 794px; height: 1123px; font-family: Arial, Helvetica, sans-serif; color: #1d2b2a; background: #fff; }
    .head { background: ${TEAL}; color: ${CREAM}; padding: 46px 60px 38px; }
    .brand { font-weight: 700; letter-spacing: .14em; font-size: 15px; color: ${MINT}; }
    h1 { margin: 18px 0 8px; font-size: 34px; line-height: 1.15; }
    .sub { font-size: 17px; opacity: .85; }
    ol { list-style: none; margin: 34px 60px 0; padding: 0; }
    li { display: flex; align-items: center; gap: 18px; padding: 15px 0; border-bottom: 1px solid #d7dedd; font-size: 17px; }
    .n { width: 32px; height: 32px; border-radius: 50%; background: #e6efed; display: grid; place-items: center; font-weight: 700; font-size: 14px; flex: none; }
    li span:nth-child(2) { flex: 1; }
    .box { width: 22px; height: 22px; border: 2px solid ${MUTED}; border-radius: 4px; flex: none; }
    .foot { position: absolute; bottom: 44px; left: 60px; right: 60px; font-size: 13px; color: #5c6d6b; border-top: 1px solid #d7dedd; padding-top: 14px; }
  </style></head><body>
    <div class="head"><div class="brand">MEDICAL NETWORK LATAM</div><h1>${title}</h1><div class="sub">${subtitle}</div></div>
    <ol>${list}</ol>
    <div class="foot">Documento de ejemplo para el video de la plataforma · datos inventados</div>
  </body></html>`
}

const DOCUMENTS: Record<string, { title: string; subtitle: string; rows: string[] }> = {
  lista: {
    title: 'Lista de documentos<br>Baden-Württemberg',
    subtitle: 'Lucía Andrade Pérez · Médica · título de fuera de la UE',
    rows: [
      'Beratungsnachweis', 'Pasaporte vigente', 'Lebenslauf en alemán', 'Título de medicina',
      'Fächerindex con horas y notas', 'Constancia del internado', 'Habilitación para ejercer',
      'Certificado de alemán B2', 'Traducciones juradas', 'Antrag y Anlage 4',
    ],
  },
  plan: {
    title: 'Plan de trabajo<br>diciembre – marzo',
    subtitle: 'Lucía Andrade Pérez · lo que toca cada mes',
    rows: [
      'Diciembre: pedir la constancia del colegio médico', 'Diciembre: traducción del título',
      'Enero: examen de alemán B2', 'Enero: llenar el Antrag nuevo', 'Febrero: certificado médico',
      'Febrero: revisar el sobre en la llamada', 'Marzo: mandar el sobre', 'Marzo: preparar la FSP',
    ],
  },
  antrag: {
    title: 'Lo que cambia en el Antrag<br>del 01/11/2026',
    subtitle: 'Regierungspräsidium Stuttgart · resumen del equipo MNL',
    rows: [
      'Formulario nuevo, una sola versión', 'La Anlage 4 se manda aparte', 'Datos de contacto en Alemania',
      'Firma en la página 3', 'Copias simples, no legalizadas', 'Traducciones al alemán o al inglés',
    ],
  },
}

export interface Picture {
  body: Buffer
  type: string
}

/** Makes every placeholder the made-up data needs, by name */
export async function makePictures(browser: Browser): Promise<Map<string, Picture>> {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1200 }, deviceScaleFactor: 1 })
  // Nothing outside this page may load
  await page.route('**/*', (route) => route.request().url().startsWith('data:') ? route.continue() : route.abort())
  const out = new Map<string, Picture>()

  async function svgJpeg(name: string, svg: string, width: number, height: number, small: number): Promise<void> {
    await page.setViewportSize({ width, height })
    await page.setContent(`<html><body style="margin:0">${svg}</body></html>`)
    const big = await page.screenshot({ type: 'jpeg', quality: 86 })
    out.set(name, { body: big, type: 'image/jpeg' })
    // The small copy (about 480 px wide, like the site's own)
    await page.setContent(`<html><body style="margin:0"><div style="width:${small}px">${svg.replace(/width="\d+" height="\d+"/, `width="${small}" height="${Math.round(small * height / width)}"`)}</div></body></html>`)
    await page.setViewportSize({ width: small, height: Math.round(small * height / width) })
    out.set(name + '-small', { body: await page.screenshot({ type: 'jpeg', quality: 82 }), type: 'image/jpeg' })
  }
  await svgJpeg('photo-antrag', deskSvg(), 1600, 1200, 480)
  await svgJpeg('photo-welcome', welcomeSvg(), 1600, 900, 480)

  for (const [key, doc] of Object.entries(DOCUMENTS)) {
    const html = documentHtml(doc.title, doc.subtitle, doc.rows)
    await page.setViewportSize({ width: 794, height: 1123 })
    await page.setContent(html)
    out.set('pdf-' + key, { body: await page.pdf({ format: 'A4', printBackground: true }), type: 'application/pdf' })
    // The first page as a picture: the preview the admin's browser makes
    out.set('pdf-' + key + '-preview', { body: await page.screenshot({ type: 'jpeg', quality: 84 }), type: 'image/jpeg' })
    // A larger one, for the "opened PDF" screen of scene 7
    out.set('pdf-' + key + '-page', { body: await page.screenshot({ type: 'png' }), type: 'image/png' })
  }
  await page.close()
  return out
}
