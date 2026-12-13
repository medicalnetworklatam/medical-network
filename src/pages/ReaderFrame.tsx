import type { ReactNode } from 'react'
import AreaLayout from './AreaLayout.tsx'
import ViewAsLayout from './ViewAsLayout.tsx'
import { useReader } from '../lib/reader.ts'

/** The frame of Novedades, the full post and the chat: the dark column for
    a client, the view mode's banner for an admin in "Ver como cliente" */
export default function ReaderFrame({ current, children }: { current: 'novedades' | 'chat'; children: ReactNode }) {
  const reader = useReader()
  if (reader.viewAs && reader.stateId) {
    return <ViewAsLayout current={current} reader={reader}>{children}</ViewAsLayout>
  }
  return <AreaLayout current={current}>{children}</AreaLayout>
}
