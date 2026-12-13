import { useNavigate } from 'react-router'
import AdminLayout from './AdminLayout.tsx'
import AdminNewsComposer from './AdminNewsComposer.tsx'
import { usePageTitle } from '../lib/usePageTitle.ts'

/** What the post's page is told after the new-post screen (AdminNovedad.tsx
    shows it once) */
export interface PublishedNotice {
  published: true
  /** null = visible now; otherwise the scheduled moment */
  scheduledAt: string | null
}

/** /admin/novedades/nueva: the new-post screen, in one step (DECISIONS.md,
    13 Dec 2026, late night: "Publishing in one step"). Once the post is
    visible or scheduled, its page opens. */
export default function AdminNovedadNueva() {
  usePageTitle('Nueva novedad · Administración · Medical Network')
  const navigate = useNavigate()

  return (
    <AdminLayout title="Nueva novedad" compact back={{ to: '/admin/novedades', label: 'Novedades' }}>
      <AdminNewsComposer
        onPublished={(postId, scheduledAt) => {
          const notice: PublishedNotice = { published: true, scheduledAt }
          navigate('/admin/novedades/' + postId, { state: notice })
        }}
      />
    </AdminLayout>
  )
}
