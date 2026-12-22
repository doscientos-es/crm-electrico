import { Megaphone, Plus } from 'lucide-react'
import { Navigate } from 'react-router-dom'
import { PageHeader } from '../components/data-table/Toolbar'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { useAuth } from '../features/auth/AuthContext'
import { canViewAnnouncements } from '../lib/permissions'

export function AnnouncementsRoute() {
  const { profile } = useAuth()
  const role = profile?.role

  if (!canViewAnnouncements(role)) return <Navigate to="/dashboard" replace />

  return (
    <div className="w-full max-w-3xl overflow-y-auto">
      <PageHeader
        title="Anuncios"
        description="Noticias y comunicados de la empresa."
        action={(role === 'admin' || role === 'owner') && (
          <Button size="sm" disabled><Plus /> Publicar anuncio</Button>
        )}
      />
      <section aria-labelledby="latest-announcements" className="overflow-hidden rounded-lg border border-border bg-card">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-5">
          <h3 id="latest-announcements" className="text-sm font-semibold">Últimos anuncios</h3>
          <Badge variant="warning">
            <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
            En desarrollo
          </Badge>
        </header>
        <div className="flex flex-col items-center px-5 py-12 text-center sm:py-16">
          <span className="mb-3 grid size-10 place-items-center rounded-lg bg-muted text-muted-foreground" aria-hidden="true">
            <Megaphone className="size-5" />
          </span>
          <p className="max-w-xs text-sm text-muted-foreground">
            Cuando se habilite esta sección, los anuncios más recientes aparecerán primero.
          </p>
        </div>
      </section>
    </div>
  )
}
