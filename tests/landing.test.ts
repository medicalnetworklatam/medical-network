/* Tests for where people go after logging in and which pages admins aren't
   offered (src/lib/landing.ts; DECISIONS.md, 13 Dec 2026, late night).

   Run with:  npm test
   It needs no database and no internet: every profile below is made up
   here. It ends with "ALL LANDING TESTS PASSED", or lists what failed.

   Node.js 22 runs this TypeScript file directly. */

import {
  adminRedirect, afterNameStep, CLIENT_ONLY_PAGES, homeFor, landingAfterLogin, nameStepRedirect,
} from '../src/lib/landing.ts'
import type { Profile } from '../src/lib/profile.ts'

let passed = 0
const failures: string[] = []

function same(name: string, actual: unknown, expected: unknown): void {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)]
  if (a === e) passed++
  else failures.push(`${name}\n    expected ${e}\n    got      ${a}`)
}

const admin: Profile = { first_name: 'Ana', last_names: 'Ruiz', main_state: null, plan: 'paid', is_admin: true }
const adminNoName: Profile = { ...admin, first_name: '' }
const adminSpacesName: Profile = { ...admin, first_name: '   ' }
const client: Profile = { first_name: 'Luis', last_names: 'Pérez', main_state: 'by', plan: 'paid', is_admin: false }
const clientNoName: Profile = { ...client, first_name: null }

/* ===========================================================================
   After logging in, with no "page you wanted"
   =========================================================================== */

same('admin lands on /admin', landingAfterLogin(undefined, admin), '/admin')
same('client lands on /novedades', landingAfterLogin(undefined, client), '/novedades')
same('profile not loaded (error or missing): /novedades, whose guard shows the message',
  landingAfterLogin(undefined, null), '/novedades')
same('homeFor admin', homeFor(admin), '/admin')
same('homeFor client', homeFor(client), '/novedades')
same('homeFor no profile', homeFor(null), '/novedades')

/* ===========================================================================
   The safe "return to the page you wanted" rule stays first
   =========================================================================== */

same('admin with a saved page goes there', landingAfterLogin('/admin/clientes', admin), '/admin/clientes')
same('client with a saved page goes there', landingAfterLogin('/chat', client), '/chat')
same('admin: another website is refused, /admin instead', landingAfterLogin('https://evil.example', admin), '/admin')
same('admin: //other.site is refused', landingAfterLogin('//evil.example', admin), '/admin')
same('client: another website is refused, /novedades instead', landingAfterLogin('https://evil.example', client), '/novedades')
same('admin: the login page (a loop) is refused', landingAfterLogin('/iniciar-sesion', admin), '/admin')

/* ===========================================================================
   The name step: first for everyone, then on to /admin for admins
   =========================================================================== */

// An admin WITH a first name: no name step, straight to /admin
same('admin with a name: no name step on /admin', nameStepRedirect(admin, '/admin'), null)

// An admin WITHOUT a first name: /admin first sends them to /perfil...
const landing = landingAfterLogin(undefined, adminNoName)
same('admin without a name: login sends to /admin', landing, '/admin')
same('…whose guard sends to /perfil first', nameStepRedirect(adminNoName, landing), '/perfil')
same('only spaces counts as no name', nameStepRedirect(adminSpacesName, '/admin'), '/perfil')
// ...and "Guardar" on /perfil goes on to /admin (the guard saved it as "from")
same('…then "Guardar" goes on to /admin', afterNameStep(landing, true, admin), '/admin')
same('first time with no saved page: admin goes to /admin', afterNameStep(undefined, true, admin), '/admin')
same('on /perfil itself: no loop', nameStepRedirect(adminNoName, '/perfil'), null)

// Clients, as before
same('client without a name: to /perfil first', nameStepRedirect(clientNoName, '/novedades'), '/perfil')
same('…then on to /novedades', afterNameStep('/novedades', true, client), '/novedades')
same('client first time with no saved page: /novedades', afterNameStep(undefined, true, client), '/novedades')
same('changing the name later: stay on /perfil', afterNameStep(undefined, false, admin), null)
same('never back to /perfil', afterNameStep('/perfil', true, admin), '/admin')
same('a refused address after the name step: first page', afterNameStep('https://evil.example', true, admin), '/admin')

/* ===========================================================================
   Client-only pages send admins to /admin
   =========================================================================== */

for (const page of [
  '/novedades', '/novedades/9b2f1c3e-0000-4000-8000-000000000001', '/chat',
  '/expediente', '/expediente/1', '/expediente/sobre', '/expediente/dudas', '/expediente/x/y',
  '/documentos', '/documentos/algo', '/curriculum', '/curriculum/2', '/curriculum/4',
  '/calendario', '/contacto', '/estados', '/estados/by', '/comunidad',
]) {
  same('admin on ' + page + ' goes to /admin', adminRedirect(page, true), '/admin')
  same('client on ' + page + ' stays', adminRedirect(page, false), null)
}
same('capitals count the same (the router ignores them)', adminRedirect('/Expediente', true), '/admin')
same('an encoded address counts the same', adminRedirect('/%65xpediente', true), '/admin')
same('a trailing slash counts the same', adminRedirect('/documentos/', true), '/admin')
same('every listed page is covered', CLIENT_ONLY_PAGES.every((p) => adminRedirect(p, true) === '/admin'), true)

// Pages that stay open to admins
for (const page of [
  '/perfil', '/admin', '/admin/clientes', '/admin/vista', '/admin/vista/by/novedades',
  '/admin/vista/by/chat', '/admin/novedades', '/',
]) {
  same('admin on ' + page + ' stays', adminRedirect(page, true), null)
}
// Only whole names: a page that merely starts with the same letters isn't caught
same('"/novedadesx" is not /novedades', adminRedirect('/novedadesx', true), null)
same('"/chats" is not /chat', adminRedirect('/chats', true), null)

/* =========================================================================== */

if (failures.length) {
  console.error(`${failures.length} FAILED, ${passed} passed\n`)
  for (const failure of failures) console.error('FAIL: ' + failure + '\n')
  process.exitCode = 1
} else {
  console.log(`ALL LANDING TESTS PASSED (${passed} checks)`)
}
