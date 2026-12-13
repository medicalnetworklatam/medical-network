import AdminNewsPage from './AdminNewsPage.tsx'
import AdminNewsFiles from './AdminNewsFiles.tsx'

/** /admin/novedades/<id>/archivos: the post's photos and PDF
    (AdminNewsFiles.tsx), for a post that already exists (a new post gets
    its files on the new-post screen, AdminNewsComposer.tsx). Drawn only
    once the post is loaded (AdminNewsPage.tsx). */
export default function AdminNovedadArchivos() {
  return (
    <AdminNewsPage section="Fotos y PDF">
      {({ postId, post, loading }) => (
        <AdminNewsFiles key={postId} postId={postId} postTitle={post.title} disabled={loading} />
      )}
    </AdminNewsPage>
  )
}
