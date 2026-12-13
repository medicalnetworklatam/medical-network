/* Where people go after logging in, after the name step, and which pages
   admins aren't offered (DECISIONS.md, 13 Dec 2026, late night).

   - Clients land on Novedades, admins on Administración (/admin).
   - The safe "return to the page they wanted" rule (safePath.ts) comes
     first, for everyone, exactly as before.
   - The name step comes before anything else, for everyone (RequireLogin).
   - Admins have no dark column: every page drawn inside it (and /estados,
     the map) sends an admin to /admin. Only /perfil stays open to them.

   Plain functions, so tests/landing.test.ts can check them without a
   browser or a database. */

import { needsName, type Profile } from './profile.ts'
import { safeInternalPath } from './safePath.ts'

/** The pages an admin is never offered: the client pages drawn inside the
    dark column, and the state map. Each also covers every address under it
    ("/expediente/3", "/novedades/<id>"). */
export const CLIENT_ONLY_PAGES: readonly string[] = [
  '/novedades', '/chat', '/expediente', '/documentos', '/curriculum', '/calendario', '/contacto', '/estados',
  // hidden since 30 Nov 2026: it only forwards to /novedades
  '/comunidad',
]

/** The first page of the logged-in area: /admin for admins, /novedades for
    everyone else (also when the profile couldn't be loaded: that page then
    shows the profile's own message, as before) */
export function homeFor(profile: Pick<Profile, 'is_admin'> | null): string {
  return profile?.is_admin === true ? '/admin' : '/novedades'
}

/** Right after logging in: the page they wanted (only an address on this
    site), else their first page */
export function landingAfterLogin(from: unknown, profile: Pick<Profile, 'is_admin'> | null): string {
  return safeInternalPath(from) ?? homeFor(profile)
}

/** The name step: '/perfil' while the first name is empty (and they aren't
    on it already), else null */
export function nameStepRedirect(profile: Profile, pathname: string): string | null {
  return needsName(profile) && pathname !== '/perfil' ? '/perfil' : null
}

/** After "Guardar" on /perfil. Sent there by the name step: on to the page
    they were going to (only an address on this site, never /perfil
    again). The first time without one: their first page. Changing the
    name later: null (stay on /perfil). */
export function afterNameStep(from: unknown, firstTime: boolean, profile: Pick<Profile, 'is_admin'> | null): string | null {
  const wanted = safeInternalPath(from)
  if (wanted && !wanted.startsWith('/perfil')) return wanted
  return firstTime ? homeFor(profile) : null
}

/** '/admin' when an admin opens a client-only page (or any address under
    one), else null. Addresses are compared without capitals, as the
    router does ("/Expediente" opens Mi expediente too). */
export function adminRedirect(pathname: string, isAdmin: boolean): string | null {
  if (!isAdmin) return null
  let path = pathname
  try {
    path = decodeURI(pathname)
  } catch {
    /* not a valid encoded address: compare it as it is */
  }
  path = path.toLowerCase()
  const hit = CLIENT_ONLY_PAGES.some((page) => path === page || path.startsWith(page + '/'))
  return hit ? '/admin' : null
}
