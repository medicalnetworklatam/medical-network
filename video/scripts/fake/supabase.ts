import { randomUUID } from 'node:crypto'
import type { BrowserContext, Route } from 'playwright'
import { LUCIA, NOW, type FakeData, type Row } from './data.ts'

/* A fake Supabase, inside the screenshot script.

   The site is built with a made-up project address (FAKE_URL below). Every
   request the browser makes to it is answered here, from the made-up data
   in data.ts, and never leaves this computer. Every other request outside
   the local site is blocked, so a mistake can't reach the real project or
   any other server.

   It understands only what the site's own pages ask for:
   - the database (PostgREST, "/rest/v1/<table>?..."): reading rows with
     simple filters (eq, neq, is, in, lt, lte, gt, gte), order, limit,
     offset, single rows and counts; adding, changing and deleting rows in
     memory (so ticking a step or saving "Mis dudas" works on screen and is
     forgotten when the script ends)
   - two database functions (expediente_news, and an empty answer for any
     other)
   - signed links for files ("/storage/v1/object/sign/...") and the files
     themselves (the placeholder pictures and PDFs from pictures.ts)
   - the login service ("/auth/v1/..."): who is logged in */

/** The made-up project address the site is built with. ".localhost" always
    means "this computer", so even a request that slipped past the fake
    could never reach the internet. */
export const FAKE_URL = 'http://mnl-fake.localhost:54321'
/** A made-up public key (the site only needs something there) */
export const FAKE_KEY = 'sb_publishable_video-screenshots-fake-key'
/** Where supabase-js keeps the login in the browser, for FAKE_URL */
export const AUTH_STORAGE_KEY = 'sb-mnl-fake-auth-token'

function b64url(s: string): string {
  return Buffer.from(s).toString('base64url')
}

/** The made-up login of Lucía, as supabase-js keeps it in the browser.
    The token is not signed: nothing ever checks it but this fake. */
export function fakeSession(): Record<string, unknown> {
  const exp = Math.floor(NOW.getTime() / 1000) + 10 * 365 * 24 * 3600
  const token = b64url(JSON.stringify({ alg: 'none', typ: 'JWT' })) + '.'
    + b64url(JSON.stringify({ sub: LUCIA.id, role: 'authenticated', aud: 'authenticated', exp, email: LUCIA.email }))
    + '.fake'
  return {
    access_token: token,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: exp,
    refresh_token: 'fake-refresh-token',
    user: fakeUser(),
  }
}

function fakeUser(): Record<string, unknown> {
  return {
    id: LUCIA.id, aud: 'authenticated', role: 'authenticated', email: LUCIA.email,
    email_confirmed_at: '2026-11-01T10:00:00Z', app_metadata: { provider: 'email' }, user_metadata: {},
    created_at: '2026-11-01T10:00:00Z', updated_at: '2026-11-01T10:00:00Z',
  }
}

/* ---------- Filters ---------- */

type Test = (row: Row) => boolean

function asText(v: unknown): string {
  return v === null || v === undefined ? 'null' : String(v)
}

function unquote(s: string): string {
  return s.length >= 2 && s.startsWith('"') && s.endsWith('"') ? s.slice(1, -1) : s
}

/** One PostgREST filter, e.g. "eq.bw", "is.null", "in.(a,b)" */
function filterTest(column: string, expr: string): Test | null {
  const negate = expr.startsWith('not.')
  const e = negate ? expr.slice(4) : expr
  const dot = e.indexOf('.')
  if (dot < 0) return null
  const op = e.slice(0, dot)
  const value = unquote(e.slice(dot + 1))
  let test: Test
  switch (op) {
    case 'eq': test = (r) => asText(r[column]) === value; break
    case 'neq': test = (r) => asText(r[column]) !== value; break
    case 'is': test = (r) => asText(r[column]) === value; break
    case 'in': {
      const list = value.replace(/^\(|\)$/g, '').split(',').map(unquote)
      test = (r) => list.includes(asText(r[column]))
      break
    }
    case 'lt': test = (r) => asText(r[column]) < value; break
    case 'lte': test = (r) => asText(r[column]) <= value; break
    case 'gt': test = (r) => asText(r[column]) > value; break
    case 'gte': test = (r) => asText(r[column]) >= value; break
    default: return null
  }
  return negate ? (r) => !test(r) : test
}

const NOT_FILTERS = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'])

/** Every row of `rows` that passes the address's filters. "or" filters are
    left out: the pages use them only for "this state or all states" (the
    made-up data has nothing else) and for the chat's "newer than" refresh,
    which gets an empty answer instead. */
function applyFilters(rows: Row[], params: URLSearchParams): Row[] {
  const tests: Test[] = []
  for (const [key, value] of params) {
    if (NOT_FILTERS.has(key) || key === 'or' || key === 'and') continue
    const t = filterTest(key, value)
    if (t) tests.push(t)
  }
  return rows.filter((r) => tests.every((t) => t(r)))
}

function applyOrder(rows: Row[], order: string | null): Row[] {
  if (!order) return rows
  const keys = order.split(',').map((part) => {
    const [column, dir] = part.split('.')
    return { column, desc: dir === 'desc' }
  })
  return [...rows].sort((a, b) => {
    for (const k of keys) {
      const x = a[k.column]
      const y = b[k.column]
      if (x === y) continue
      const cmp = typeof x === 'number' && typeof y === 'number'
        ? x - y
        : typeof x === 'boolean' && typeof y === 'boolean'
          ? Number(x) - Number(y)
          : asText(x) < asText(y) ? -1 : 1
      return k.desc ? -cmp : cmp
    }
    return 0
  })
}

/* ---------- The fake ---------- */

export interface Fake {
  data: FakeData
  /** Files by "<bucket>/<path>" */
  files: Map<string, { body: Buffer; type: string }>
}

/** Adds the related rows a select asks for, like PostgREST's "embedding":
    a post's files and its number of comments. */
function embed(table: string, rows: Row[], select: string, fake: Fake): Row[] {
  const t = fake.data.tables
  if (table !== 'news_posts') return rows
  return rows.map((post) => {
    const out: Row = { ...post }
    if (select.includes('news_attachments(')) {
      out.news_attachments = (t.news_attachments ?? []).filter((a) => a.post_id === post.id)
    }
    if (select.includes('news_comments(count)')) {
      out.news_comments = [{ count: (t.news_comments ?? []).filter((c) => c.post_id === post.id).length }]
    }
    return out
  })
}

function json(route: Route, status: number, body: unknown, headers: Record<string, string> = {}): Promise<void> {
  return route.fulfill({
    status,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range', ...headers },
    body: body === undefined ? '' : JSON.stringify(body),
  })
}

/** Fills in what the database would add by itself to a new row */
function withDefaults(table: string, row: Row): Row {
  const now = NOW.toISOString()
  const out: Row = { ...row }
  if (!('id' in out) && !['progress', 'client_dudas', 'expediente_seen', 'client_details', 'client_item_settings'].includes(table)) {
    out.id = randomUUID()
  }
  if (table === 'progress') out.done_at ??= now
  if (table === 'client_dudas') out.updated_at = now
  if (table === 'expediente_seen') out.seen_at = now
  if (table === 'community_posts' || table === 'news_comments') {
    out.created_at = now
    out.author_id = LUCIA.id
    out.author_name = 'Lucía A.'
    out.is_staff = false
  }
  out.created_at ??= now
  return out
}

async function answerRest(route: Route, url: URL, fake: Fake): Promise<void> {
  const req = route.request()
  const method = req.method()
  const path = url.pathname.replace(/^\/rest\/v1\//, '')
  const headers = req.headers()
  const wantsOne = (headers.accept ?? '').includes('application/vnd.pgrst.object+json')
  const prefer = headers.prefer ?? ''
  const tables = fake.data.tables

  // Database functions
  if (path.startsWith('rpc/')) {
    const name = path.slice(4)
    if (name === 'expediente_news') {
      const seen = (tables.expediente_seen ?? []).length > 0
      return json(route, 200, seen ? [] : fake.data.expedienteNews)
    }
    return json(route, 200, [])
  }

  const table = path
  const rows = (tables[table] ??= [])
  const params = url.searchParams

  const reply = (list: Row[], total: number, offset = 0): Promise<void> => {
    const range = list.length === 0 ? '*/' + total : offset + '-' + (offset + list.length - 1) + '/' + total
    const extra = { 'content-range': range }
    if (method === 'HEAD') {
      return route.fulfill({
        status: 200,
        headers: { ...extra, 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range' },
      })
    }
    if (wantsOne) {
      if (list.length !== 1) {
        return json(route, 406, {
          code: 'PGRST116', details: 'The result contains ' + list.length + ' rows',
          hint: null, message: 'JSON object requested, multiple (or no) rows returned',
        })
      }
      return json(route, 200, list[0], extra)
    }
    if (method !== 'GET' && !prefer.includes('return=representation')) return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } })
    return json(route, method === 'POST' ? 201 : 200, list, extra)
  }

  if (method === 'GET' || method === 'HEAD') {
    // The chat's "anything newer?" refresh: nothing new in the made-up data
    if (table === 'community_posts' && (params.get('or') ?? '').includes('.gt.')) return reply([], 0)
    let list = applyOrder(applyFilters(rows, params), params.get('order'))
    const total = list.length
    const offset = Number(params.get('offset') ?? 0)
    const limit = params.get('limit')
    list = list.slice(offset, limit === null ? undefined : offset + Number(limit))
    return reply(embed(table, list, params.get('select') ?? '*', fake), total, offset)
  }

  const body = req.postData() ? JSON.parse(req.postData() as string) : null
  if (method === 'POST') {
    const added = (Array.isArray(body) ? body : [body]).map((r: Row) => withDefaults(table, r))
    rows.push(...added)
    return reply(added, added.length)
  }
  if (method === 'PATCH') {
    const matched = applyFilters(rows, params)
    for (const r of matched) {
      Object.assign(r, body)
      if (table === 'client_dudas' || table === 'client_item_settings') r.updated_at = NOW.toISOString()
      if (table === 'expediente_seen') r.seen_at = NOW.toISOString()
    }
    return reply(matched, matched.length)
  }
  if (method === 'DELETE') {
    const matched = applyFilters(rows, params)
    tables[table] = rows.filter((r) => !matched.includes(r))
    return reply(matched, matched.length)
  }
  return json(route, 405, { message: 'not in the fake' })
}

async function answerStorage(route: Route, url: URL, fake: Fake): Promise<void> {
  const req = route.request()
  const rest = decodeURIComponent(url.pathname.replace(/^\/storage\/v1\//, ''))
  // Many signed links in one request: POST object/sign/<bucket> {paths}
  const many = /^object\/sign\/([^/]+)$/.exec(rest)
  if (many && req.method() === 'POST') {
    const bucket = many[1]
    const { paths } = JSON.parse(req.postData() ?? '{}') as { paths: string[] }
    return json(route, 200, paths.map((p) => fake.files.has(bucket + '/' + p)
      ? { path: p, signedURL: '/object/sign/' + bucket + '/' + p + '?token=fake', error: null }
      : { path: p, signedURL: null, error: 'Object not found' }))
  }
  const one = /^object\/sign\/([^/]+)\/(.+)$/.exec(rest)
  if (one && req.method() === 'POST') {
    const key = one[1] + '/' + one[2]
    if (!fake.files.has(key)) return json(route, 400, { statusCode: '404', error: 'not_found', message: 'Object not found' })
    return json(route, 200, { signedURL: '/object/sign/' + key + '?token=fake' })
  }
  if (one && req.method() === 'GET') {
    const file = fake.files.get(one[1] + '/' + one[2])
    if (!file) return route.fulfill({ status: 404, body: '' })
    return route.fulfill({ status: 200, contentType: file.type, body: file.body, headers: { 'access-control-allow-origin': '*' } })
  }
  return json(route, 400, { message: 'not in the fake' })
}

async function answerAuth(route: Route, url: URL): Promise<void> {
  const path = url.pathname.replace(/^\/auth\/v1\//, '')
  if (path === 'user') return json(route, 200, fakeUser())
  if (path === 'token') return json(route, 200, fakeSession())
  if (path === 'logout') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } })
  return json(route, 200, {})
}

/** Sends every request of this browser context to the local site, the fake,
    or nowhere (blocked). `siteOrigin` is the local server's address. */
export async function installFake(context: BrowserContext, fake: Fake, siteOrigin: string): Promise<void> {
  const fakeOrigin = new URL(FAKE_URL).origin
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin === siteOrigin || url.protocol === 'data:' || url.protocol === 'blob:') return route.continue()
    if (url.origin !== fakeOrigin) return route.abort('blockedbyclient')
    if (route.request().method() === 'OPTIONS') {
      return route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': '*',
          'access-control-allow-methods': 'GET, POST, PATCH, DELETE, HEAD, OPTIONS',
          'access-control-expose-headers': 'content-range',
        },
      })
    }
    if (url.pathname.startsWith('/rest/v1/')) return answerRest(route, url, fake)
    if (url.pathname.startsWith('/storage/v1/')) return answerStorage(route, url, fake)
    if (url.pathname.startsWith('/auth/v1/')) return answerAuth(route, url)
    return json(route, 404, { message: 'not in the fake' })
  })
}
