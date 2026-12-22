import { Megaphone } from 'lucide-react'
import { Navigate } from 'react-router-dom'
import { PageHeader } from '../components/data-table/Toolbar'
import { FileViewerDialog } from '../components/documents/FileViewerDialog'
import { SkeletonText } from '../components/feedback/Skeleton'
import { Button } from '../components/ui/button'
import { PublishAnnouncementDialog } from '../features/announcements/PublishAnnouncementDialog'
import { useAuth } from '../features/auth/AuthContext'
import { formatDocumentSize } from '../lib/document-upload-limits'
import { formatDateTime } from '../lib/formatters'
import { canPublishAnnouncements, canViewAnnouncements } from '../lib/permissions'
import { announcementsBucket, readAnnouncementAttachments, useAnnouncements } from '../services/announcements.service'
import type { AppRole } from '../types/database.types'

export function AnnouncementsRoute() {
  const { profile } = useAuth()
  if (!profile || !canViewAnnouncements(profile.role)) return <Navigate to="/dashboard" replace />
  return <AnnouncementFeed key={profile.id} userId={profile.id} role={profile.role} />
}

function AnnouncementFeed({ userId, role }: { userId: string; role: AppRole }) {
  const feed = useAnnouncements(userId)
  const posts = feed.data?.pages.flat() ?? []

  return (
    <div className="w-full max-w-3xl overflow-y-auto pb-5">
      <PageHeader
        title="Anuncios"
        description="Noticias y comunicados de la empresa."
        action={canPublishAnnouncements(role) && <PublishAnnouncementDialog userId={userId} />}
      />
      <section aria-label="Noticias del equipo" aria-busy={feed.isPending} className="rounded-lg border border-border bg-card">
        {feed.isPending && <div aria-label="Cargando noticias" className="p-5"><SkeletonText lines={4} /></div>}
        {feed.isError && !posts.length && (
          <div className="space-y-3 p-5 text-sm" role="alert">
            <p>No se pudieron cargar las noticias.</p>
            <Button size="sm" variant="outline" onClick={() => void feed.refetch()}>Reintentar</Button>
          </div>
        )}
        {feed.isSuccess && posts.length === 0 && (
          <div className="flex flex-col items-center px-5 py-12 text-center">
            <Megaphone className="mb-3 size-6 text-muted-foreground" aria-hidden="true" />
            <h3 className="font-semibold">Todavía no hay noticias</h3>
            <p className="mt-1 text-sm text-muted-foreground">Aquí aparecerán los comunicados del equipo.</p>
          </div>
        )}
        <ol className="divide-y divide-border">
          {posts.map((post) => {
            const attachments = readAnnouncementAttachments(post.attachments)
            return (
              <li key={post.id}>
                <article className="p-4 sm:p-5">
                  <h3 className="break-words text-base font-semibold">{post.title}</h3>
                  <time className="mt-1 block text-xs text-muted-foreground" dateTime={post.published_at}>
                    {formatDateTime(post.published_at)}
                  </time>
                  <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6">{post.body}</p>
                  {attachments.length > 0 && (
                    <ul aria-label="Adjuntos" className="mt-4 grid gap-2">
                      {attachments.map((file) => (
                        <li key={file.key} className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-1.5">
                          <span className="min-w-0 break-all text-sm">{file.name} <span className="text-xs text-muted-foreground">{formatDocumentSize(file.bytes)}</span></span>
                          <FileViewerDialog
                            source={{ bucket: announcementsBucket, file_path: `${post.author_id}/${post.id}/${file.key}`, file_name: file.name, mime_type: file.mimeType }}
                            description={post.title}
                            buttonLabel="Ver archivo"
                            buttonClassName="shrink-0"
                            showPath={false}
                            signedUrlExpiresIn={300}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              </li>
            )
          })}
        </ol>
        {feed.hasNextPage && (
          <div className="flex flex-wrap items-center justify-center gap-2 border-t border-border p-3">
            {feed.isFetchNextPageError && <p role="alert" className="text-sm text-destructive">No se pudieron cargar más noticias.</p>}
            <Button size="sm" variant="outline" disabled={feed.isFetching} onClick={() => void feed.fetchNextPage()}>
              {feed.isFetchingNextPage ? 'Cargando…' : 'Ver más noticias'}
            </Button>
          </div>
        )}
      </section>
    </div>
  )
}
