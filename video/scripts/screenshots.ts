import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium, type Browser, type Locator, type Page } from 'playwright'
import { cvDraft, LUCIA, makeData, NOW, type Stage } from './fake/data.ts'
import { makePictures, type Picture } from './fake/pictures.ts'
import { AUTH_STORAGE_KEY, fakeSession, installFake } from './fake/supabase.ts'
import { buildSite, serveSite } from './site.ts'

/* npm run screenshots

   Builds the website with a fake database address, serves it on this
   computer, opens each page the video needs in a browser (1440 × 900, at 2×
   sharpness, as on a computer) and saves:

   - public/screens/<name>.png: the screen
   - public/screens/<name>.json: where the elements each scene highlights
     are on it (their "boxes", in pixels of the 1440 px wide page), so a
     highlight follows the element when a page changes

   A screen the video scrolls through is saved as the whole page, without the
   dark column, plus public/screens/<name>-menu.png: the dark column alone,
   which stays in place on screen while the page scrolls (as on the site).

   Every answer from "the database" is made-up data from fake/data.ts. The
   browser can reach only the local site and the fake: everything else is
   blocked. Nothing is written anywhere but public/screens/ and video/.site/. */

const OUT = fileURLToPath(new URL('../public/screens/', import.meta.url))
const VIEW = { width: 1440, height: 900 }
const SCALE = 2

interface Box { x: number; y: number; width: number; height: number }

/** What a scene may highlight on a screen: an element, a few together, or
    every element a locator finds ({ allMatches }) */
type Target = Locator | Locator[] | { allMatches: Locator }

interface CaptureOptions {
  /** Elements whose boxes the scenes use, by name */
  boxes?: Record<string, Target>
  /** Save the whole page (the video scrolls through it) */
  scroll?: boolean
  /** What the drawn address bar shows (default: the page's own address) */
  address?: string
}

/** Saved next to each screenshot: everything the video needs to know */
interface ScreenInfo {
  /** The picture of the page (the whole page for a scrolling screen) */
  image: string
  /** What the video's address bar shows */
  address: string
  /** The page's size in CSS pixels (the picture is SCALE times larger) */
  width: number
  height: number
  scale: number
  /** The dark column, drawn over the page in place (scrolling screens) */
  menu: { image: string; box: Box } | null
  /** Boxes on the page, in CSS pixels from the page's top left corner */
  boxes: Record<string, Box>
  /** Boxes inside the dark column (they don't scroll) */
  menuBoxes: Record<string, Box>
}

const round = (b: Box): Box => ({
  x: Math.round(b.x * 10) / 10, y: Math.round(b.y * 10) / 10,
  width: Math.round(b.width * 10) / 10, height: Math.round(b.height * 10) / 10,
})

async function boxOf(name: string, screen: string, target: Target, scrollY: number): Promise<Box> {
  let list: Locator[]
  if ('allMatches' in target) {
    list = await target.allMatches.all()
    if (list.length === 0) throw new Error(`Screen "${screen}": no element found for "${name}". Did the page change?`)
  } else {
    list = Array.isArray(target) ? target : [target]
  }
  const found: Box[] = []
  for (const loc of list) {
    if ((await loc.count()) !== 1) {
      throw new Error(`Screen "${screen}": the element "${name}" was found ${await loc.count()} times (expected once). Did the page change?`)
    }
    const b = await loc.boundingBox()
    if (!b) throw new Error(`Screen "${screen}": the element "${name}" is not visible.`)
    found.push({ ...b, y: b.y + scrollY })
  }
  const x = Math.min(...found.map((b) => b.x))
  const y = Math.min(...found.map((b) => b.y))
  const right = Math.max(...found.map((b) => b.x + b.width))
  const bottom = Math.max(...found.map((b) => b.y + b.height))
  return round({ x, y, width: right - x, height: bottom - y })
}

/** Waits until the page has loaded its data, fonts and pictures */
async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await page.waitForFunction(() => Array.from(document.images).every((img) => img.complete))
  await page.waitForTimeout(400)
}

const MENU = 'nav[aria-label="Menú"]'

async function capture(page: Page, name: string, options: CaptureOptions = {}): Promise<void> {
  await settle(page)
  const boxes: Record<string, Box> = {}
  const menuBoxes: Record<string, Box> = {}
  let menu: ScreenInfo['menu'] = null
  let size = VIEW

  if (options.scroll) {
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(200)
    const column = page.locator(MENU)
    if ((await column.count()) === 1) {
      const box = round((await column.boundingBox()) as Box)
      await page.screenshot({ path: OUT + name + '-menu.png', clip: box })
      menu = { image: 'screens/' + name + '-menu.png', box }
    }
    // Boxes inside the column don't scroll: measured in place
    for (const [key, target] of Object.entries(options.boxes ?? {})) {
      const first = 'allMatches' in target ? target.allMatches.first() : Array.isArray(target) ? target[0] : target
      const inMenu = await first.evaluate((el, sel) => el.closest(sel) !== null, MENU)
      if (inMenu) menuBoxes[key] = await boxOf(key, name, target, 0)
      else boxes[key] = await boxOf(key, name, target, 0)
    }
    // The whole page, without the column (the video draws it on top)
    const hide = await page.addStyleTag({ content: `${MENU} { visibility: hidden !important; }` })
    await page.screenshot({ path: OUT + name + '.png', fullPage: true })
    await hide.evaluate((el) => (el as Element).remove())
    size = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight }))
  } else {
    for (const [key, target] of Object.entries(options.boxes ?? {})) {
      boxes[key] = await boxOf(key, name, target, 0)
    }
    await page.screenshot({ path: OUT + name + '.png' })
  }

  const info: ScreenInfo = {
    image: 'screens/' + name + '.png',
    address: options.address ?? 'medicalnetworklatam.com' + new URL(page.url()).pathname,
    width: size.width, height: size.height, scale: SCALE,
    menu, boxes, menuBoxes,
  }
  writeFileSync(OUT + name + '.json', JSON.stringify(info, null, 2) + '\n')
  console.log('  saved ' + name + (options.scroll ? ' (whole page, ' + size.height + ' px tall)' : ''))
}

/* ---------- A browser for one stage of Lucía's account ---------- */

interface Session { page: Page; close: () => Promise<void>; data: ReturnType<typeof makeData> }

async function open(browser: Browser, origin: string, pictures: Map<string, Picture>, stage: Stage, loggedIn = true): Promise<Session> {
  const data = makeData(stage)
  const files = new Map<string, Picture>()
  for (const f of data.files) {
    const picture = pictures.get(f.picture)
    if (!picture) throw new Error('Missing placeholder ' + f.picture)
    files.set(f.bucket + '/' + f.path, picture)
  }
  const context = await browser.newContext({
    viewport: VIEW, deviceScaleFactor: SCALE, locale: 'es-ES', timezoneId: 'Europe/Berlin',
    // The final state of every animation, right away
    reducedMotion: 'reduce',
  })
  await installFake(context, { data, files }, origin)
  if (loggedIn) {
    // Logged in as Lucía (only in this browser, which forgets it at the end)
    await context.addInitScript(([key, value]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, value)
    }, [AUTH_STORAGE_KEY, JSON.stringify(fakeSession())] as const)
  }
  const page = await context.newPage()
  page.on('pageerror', (err) => console.warn('  page error: ' + err.message))
  await page.clock.setFixedTime(NOW)
  return { page, data, close: () => context.close() }
}

/** A CSS-module class of the site's pages, by the name the code uses
    (styles.postMeta is "post-meta" in the CSS, "_post-meta_x1y2z_12" built) */
const cls = (name: string): string => `[class*="_${name.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}_"]`

/* ---------- The screens, scene by scene ---------- */

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true })
  for (const f of readdirSync(OUT)) if (/\.(png|json)$/.test(f)) rmSync(OUT + f)
  buildSite()
  const { origin, server } = await serveSite()
  const browser = await chromium.launch()
  try {
    console.log('Drawing the placeholder pictures and PDFs…')
    const pictures = await makePictures(browser)
    const full: Stage = { named: true, stateChosen: true }

    console.log('Scenes 1 and 2: the login screen')
    {
      const { page, close } = await open(browser, origin, pictures, full, false)
      await page.goto(origin + '/iniciar-sesion')
      const email = page.getByLabel('Correo electrónico')
      const password = page.getByLabel('Contraseña')
      const boxes = {
        email: [page.locator('label', { hasText: 'Correo electrónico' }), email],
        password: [page.locator('label', { hasText: 'Contraseña' }), password],
        forgot: page.getByRole('link', { name: '¿Olvidaste tu contraseña?' }),
        submit: page.getByRole('button', { name: 'Entrar' }),
      }
      await capture(page, '01-entrar', { boxes })
      await email.fill(LUCIA.email)
      await password.fill('contraseña-de-ejemplo')
      await password.blur()
      await capture(page, '02-entrar-datos', { boxes })
      await close()
    }

    console.log('Scene 3: the name step')
    {
      const { page, close } = await open(browser, origin, pictures, { named: false, stateChosen: false })
      await page.goto(origin + '/novedades')
      await page.waitForURL('**/perfil')
      const first = page.getByLabel('Nombre(s)')
      const last = page.getByLabel('Apellidos')
      await first.fill(LUCIA.firstName)
      await last.fill(LUCIA.lastNames)
      await last.blur()
      await capture(page, '03-perfil', {
        boxes: {
          first: [page.locator('label', { hasText: 'Nombre(s)' }), first],
          last: [page.locator('label', { hasText: 'Apellidos' }), last],
          preview: page.getByText('Así te verán los demás miembros'),
          save: page.getByRole('button', { name: 'Guardar' }),
          title: page.getByRole('heading', { level: 1 }),
        },
      })
      await close()
    }

    console.log('Scene 4: choosing the state')
    {
      const { page, close } = await open(browser, origin, pictures, { named: true, stateChosen: false })
      await page.goto(origin + '/estados')
      const bw = page.locator('#st-bw')
      const boxes = {
        bw,
        // The country itself (the map's own box is as wide as the page)
        map: { allMatches: page.locator('#map [id^="st-"]') },
        search: page.getByRole('combobox', { name: 'Busca tu ciudad' }),
        unsure: page.getByRole('button', { name: 'No lo sé' }),
        next: page.getByRole('button', { name: 'Siguiente' }),
      }
      await capture(page, '04-estado-mapa', { boxes })
      await bw.click()
      await capture(page, '04-estado-elegido', {
        boxes: { bw, map: boxes.map, search: boxes.search, next: boxes.next },
      })
      await boxes.next.click()
      await page.getByText('¿Confirmas').waitFor()
      await capture(page, '04-estado-confirmar', {
        boxes: {
          dialog: page.locator('dialog'),
          question: page.locator('#confirm-text'),
          confirm: page.getByRole('button', { name: 'Sí, confirmar' }),
        },
      })
      await close()
    }

    console.log('Scene 5: Novedades')
    {
      const { page, data, close } = await open(browser, origin, pictures, full)
      await page.goto(origin + '/novedades')
      const menu = page.locator(MENU)
      const row = (text: string) => menu.getByRole('link', { name: text })
      const post = (title: string) => page.locator('article', { has: page.getByRole('link', { name: title }) })
      const pinned = post('Empieza aquí')
      const antrag = post('Baden-Württemberg: el nuevo formulario')
      const webinar = post('Webinar de diciembre')
      await capture(page, '05-novedades', {
        scroll: true,
        boxes: {
          menu: page.locator(MENU + ' ' + cls('menuBody')),
          rowNovedades: row('Novedades'),
          rowExpediente: row('Mi expediente'),
          rowDocumentos: row('Mis documentos'),
          rowCurriculum: row('Mi currículum'),
          rowChat: row('Chat de Baden-Württemberg'),
          calendar: menu.getByRole('link', { name: 'Calendario' }),
          rowContacto: row('Contacto'),
          title: page.getByRole('heading', { level: 1 }),
          pinned,
          pinnedChip: pinned.getByText('Fijada', { exact: true }),
          bwPost: antrag,
          bwDate: antrag.locator(cls('postMeta')),
          bwTitle: antrag.getByRole('link'),
          mosaic: antrag.locator(cls('mosaic')),
          generalPost: webinar,
          generalDate: webinar.locator(cls('postMeta')),
        },
      })
      await antrag.getByRole('link').click()
      await page.waitForURL('**/novedades/' + data.posts.antrag)
      const article = page.locator('article')
      await capture(page, '05-novedad', {
        scroll: true,
        boxes: {
          post: article,
          title: article.getByRole('heading', { level: 1 }),
          photo: article.locator('img').first(),
          pdf: article.getByText('Lo que cambia en el Antrag.pdf').locator('..'),
          comments: page.locator(cls('comments')).first(),
          staffComment: page.locator('li', { hasText: 'Va aparte, Carlos' }),
          commentBox: page.getByPlaceholder('Escribe un comentario…'),
        },
      })
      await close()
    }

    console.log('Scene 6: Mi expediente')
    {
      const { page, data, close } = await open(browser, origin, pictures, full)
      await page.goto(origin + '/expediente')
      const menu = page.locator(MENU)
      await capture(page, '06-expediente', {
        boxes: {
          rowExpediente: menu.getByRole('link', { name: /Mi expediente/ }),
          dot: menu.getByRole('link', { name: /Mi expediente/ }).locator(cls('newsDot')),
          header: page.getByText('Expediente de Lucía Andrade Pérez'),
          now: page.locator('section, div', { has: page.getByText('Ahora mismo', { exact: true }) }).last(),
          progress: page.locator('section, div', { has: page.getByText('Avance del expediente', { exact: true }) }).last(),
          milestones: page.locator('section, div', { has: page.getByText('Mi avance hacia la Approbation', { exact: true }) }).last(),
          tabs: page.getByRole('navigation', { name: 'Partes del expediente' }),
          tabBlock1: page.getByRole('navigation', { name: 'Partes del expediente' }).getByRole('link', { name: '1 · Papeles' }),
        },
      })

      await page.getByRole('navigation', { name: 'Partes del expediente' }).getByRole('link', { name: '1 · Papeles' }).click()
      await page.waitForURL('**/expediente/1')
      const step = (id: string) => page.locator('#paso-' + id)
      const first = step(data.steps.n1)
      const noAplica = step(data.steps.bw4)
      const habil = step(data.steps.bw9)
      const blockBoxes = () => ({
        rowExpediente: menu.getByRole('link', { name: /Mi expediente/ }),
        dot: menu.getByRole('link', { name: /Mi expediente/ }).locator(cls('newsDot')),
        step1: first,
        step1Where: first.locator(cls('facts')).first(),
        noAplica,
        noAplicaTag: noAplica.getByText('No aplica', { exact: true }),
        habil,
        habilCheck: habil.getByRole('checkbox'),
        note: habil.getByText('Nota para ti', { exact: true }).locator('..'),
      })
      await capture(page, '06-bloque1', { scroll: true, boxes: blockBoxes() })
      await habil.getByRole('checkbox').click()
      await page.waitForTimeout(500)
      await capture(page, '06-bloque1-marcado', { scroll: true, boxes: blockBoxes() })

      await page.goto(origin + '/expediente/dudas')
      const dudas = page.getByRole('textbox')
      await dudas.waitFor()
      await capture(page, '06-dudas', { boxes: { box: dudas } })
      await dudas.pressSequentially('¿Puedo mandar la traducción del título antes de tener el B2?', { delay: 5 })
      await capture(page, '06-dudas-escrita', {
        boxes: {
          box: dudas,
          title: page.getByRole('heading', { name: 'Mis dudas para la próxima llamada' }),
          save: page.getByRole('button', { name: 'Guardar' }),
        },
      })
      await close()
    }

    console.log('Scene 7: Mis documentos')
    {
      const { page, close } = await open(browser, origin, pictures, full)
      await page.goto(origin + '/documentos')
      const cards = page.locator('main li')
      await capture(page, '07-documentos', {
        boxes: {
          grid: page.locator('main ul').first(),
          first: cards.nth(0),
          second: cards.nth(1),
          rowDocumentos: page.locator(MENU).getByRole('link', { name: 'Mis documentos' }),
        },
      })
      await close()
      // What opening the first one looks like: the PDF in a new tab. The
      // browser that takes the screenshots can't show its own PDF viewer,
      // so this one is drawn here: the PDF's first page on a grey viewer.
      const viewer = await browser.newPage({ viewport: VIEW, deviceScaleFactor: SCALE })
      await viewer.route('**/*', (route) => route.request().url().startsWith('data:') ? route.continue() : route.abort())
      const pageImage = (pictures.get('pdf-plan-page') as Picture).body.toString('base64')
      await viewer.setContent(`<!doctype html><html><body style="margin:0;background:#3c3f42;font-family:Arial,sans-serif">
        <div style="height:48px;background:#323639;color:#f1f1f1;display:flex;align-items:center;padding:0 20px;font-size:15px;gap:16px">
          <span>Plan de trabajo – Lucía Andrade.pdf</span><span style="margin-left:auto;opacity:.7">1 / 1</span></div>
        <div style="display:flex;justify-content:center;padding:28px 0">
          <img id="page" src="data:image/png;base64,${pageImage}" style="width:595px;box-shadow:0 4px 18px rgba(0,0,0,.5)"></div>
      </body></html>`)
      await capture(viewer, '07-documento-abierto', {
        boxes: { page: viewer.locator('#page') },
        address: 'Plan de trabajo – Lucía Andrade.pdf',
      })
      await viewer.close()
    }

    console.log('Scene 8: Mi currículum')
    {
      const { page, close } = await open(browser, origin, pictures, full)
      const key = 'mnl-cv-v1:' + LUCIA.id
      await page.goto(origin + '/curriculum')
      await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, cvDraft(true)] as const)
      await page.goto(origin + '/curriculum/2')
      const steps = page.getByRole('navigation', { name: 'Pasos del currículum' })
      const cvBoxes = () => ({
        steps,
        check: page.locator(cls('check')).last(),
      })
      await capture(page, '08-curriculum-huecos', { scroll: true, boxes: cvBoxes() })
      await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, cvDraft(false)] as const)
      await page.reload()
      await capture(page, '08-curriculum-sin-huecos', { scroll: true, boxes: cvBoxes() })
      await page.goto(origin + '/curriculum/4')
      await capture(page, '08-curriculum-enviar', {
        scroll: true,
        boxes: {
          steps,
          send: page.getByRole('button', { name: 'Enviar mi información al equipo MNL' }),
        },
      })
      await close()
    }

    console.log('Scene 9: the state chat')
    {
      const { page, close } = await open(browser, origin, pictures, full)
      await page.goto(origin + '/chat')
      await page.getByText('Ahora mismo están tardando').waitFor()
      const staff = page.locator('li, article, div', { has: page.getByText('Ahora mismo están tardando') }).last()
      await capture(page, '09-chat', {
        boxes: {
          rowChat: page.locator(MENU).getByRole('link', { name: 'Chat de Baden-Württemberg' }),
          messages: page.locator(cls('messages')).first(),
          staffTag: page.getByText('Equipo MNL', { exact: true }).last(),
          staffMessage: staff,
          composer: page.getByPlaceholder('Escribe un mensaje'),
        },
      })
      await close()
    }

    console.log('Scene 10: Contacto')
    {
      const { page, close } = await open(browser, origin, pictures, full)
      await page.goto(origin + '/contacto')
      await capture(page, '10-contacto', {
        boxes: {
          rowContacto: page.locator(MENU).getByRole('link', { name: 'Contacto' }),
          whatsapp: page.getByRole('link', { name: /WhatsApp/i }),
          email: page.getByRole('link', { name: /@medicalnetworklatam\.com$/ }).first(),
        },
      })
      await close()
    }
  } finally {
    await browser.close()
    server.close()
  }
  console.log('Done: the screenshots are in video/public/screens/.')
}

await main()
