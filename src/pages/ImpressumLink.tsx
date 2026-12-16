import { Link } from 'react-router'
import { useShowLegalLinks } from '../lib/useShowLegalLinks.ts'

/** The small "Impressum" link (DECISIONS.md, 16 Dec 2026). Each page
    styles it with its own class. Never shown to admins, nor while the
    login or the profile is still loading (useShowLegalLinks): then it draws
    nothing at all. `wrapClassName`: the link inside a <p> with that class,
    which goes away with it. */
export default function ImpressumLink({ className, wrapClassName }: { className?: string; wrapClassName?: string }) {
  const show = useShowLegalLinks()
  if (!show) return null
  const link = <Link className={className} to="/impressum" lang="de">Impressum</Link>
  return wrapClassName !== undefined ? <p className={wrapClassName}>{link}</p> : link
}
