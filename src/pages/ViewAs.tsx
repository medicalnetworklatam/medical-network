import { useMemo } from 'react'
import { Navigate, Outlet, useParams } from 'react-router'
import { ReaderContext, type Reader } from '../lib/reader.ts'
import { isStateId, viewAsPaths } from '../lib/viewAs.ts'

/** /admin/vista/<state>/…: "Ver como cliente" for one Bundesland
    (DECISIONS.md, 13 Dec 2026, late night). Inside RequireAdmin, so only
    admins get here. It checks the state code in the address (anything
    that isn't one of the 16 goes back to /admin/vista) and tells
    Novedades, the full post and the chat which state to show and which
    addresses to link to. They then draw the view mode's frame
    (ViewAsLayout.tsx) instead of the dark column. */
export default function ViewAs() {
  const { estado = '' } = useParams()
  const valid = isStateId(estado)
  const reader = useMemo<Reader | null>(() => {
    if (!valid) return null
    const paths = viewAsPaths(estado)
    return { stateId: estado, viewAs: true, listPath: paths.list, postPath: paths.post, chatPath: paths.chat }
  }, [valid, estado])

  if (!reader) return <Navigate to="/admin/vista" replace />
  return (
    <ReaderContext.Provider value={reader}>
      <Outlet />
    </ReaderContext.Provider>
  )
}

/** /admin/vista/<state> itself, or any other address under it: the
    state's Novedades */
export function ViewAsStart() {
  const { estado = '' } = useParams()
  return <Navigate to={isStateId(estado) ? viewAsPaths(estado).list : '/admin/vista'} replace />
}
