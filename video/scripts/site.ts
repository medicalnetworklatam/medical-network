import { spawnSync } from 'node:child_process'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FAKE_KEY, FAKE_URL } from './fake/supabase.ts'

/* Builds the website into video/.site/ with the fake Supabase address, and
   serves it on this computer only (127.0.0.1), like Cloudflare Pages would:
   any address that isn't a file gets index.html, so the site's own pages
   open. Nothing here changes the site's own dist/ folder or its settings. */

export const ROOT = fileURLToPath(new URL('../../', import.meta.url))
export const SITE_DIR = fileURLToPath(new URL('../.site/', import.meta.url))

/** Runs the site's own Vite build, with the fake address and key. Values
    given here win over any .env.local on this PC (Vite's rule), so the
    real project is never built in. */
export function buildSite(): void {
  const vite = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
  if (!existsSync(vite)) {
    throw new Error('The website\'s tools are missing. Run "npm install" in the main project folder first (not in video/).')
  }
  console.log('Building the website with the fake database address…')
  const result = spawnSync(process.execPath, [vite, 'build', '--outDir', SITE_DIR, '--emptyOutDir', '--logLevel', 'warn'], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, VITE_SUPABASE_URL: FAKE_URL, VITE_SUPABASE_PUBLISHABLE_KEY: FAKE_KEY },
  })
  if (result.status !== 0) throw new Error('The website build failed (see above).')
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json', '.ico': 'image/x-icon',
  '.txt': 'text/plain', '.wasm': 'application/wasm',
}

/** Serves video/.site/ at http://127.0.0.1:<free port> */
export function serveSite(): Promise<{ origin: string; server: Server }> {
  const root = resolve(SITE_DIR)
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)
    let file = normalize(join(root, path))
    if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html')
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' })
    createReadStream(file).pipe(res)
  })
  return new Promise((done) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 0
      done({ origin: 'http://127.0.0.1:' + port, server })
    })
  })
}
