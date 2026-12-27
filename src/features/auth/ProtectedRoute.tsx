import { Navigate, useLocation } from 'react-router-dom'
import { Fragment } from 'react'
import { Button } from '../../components/ui/button'
import { useAuth } from './AuthContext'

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading, profile, signOut } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <main className="grid min-h-dvh place-items-center bg-background p-6" aria-busy="true">
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-border border-t-primary" />
          Cargando aplicacion...
        </div>
      </main>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (!profile || profile.is_active === false) {
    return (
      <main className="grid min-h-dvh place-items-center bg-background p-6">
        <div className="w-full max-w-sm space-y-3 rounded-lg border border-border bg-card p-6">
          <h1 className="text-xl font-semibold">{profile ? 'Acceso desactivado' : 'Perfil no disponible'}</h1>
          <p className="text-sm text-muted-foreground">
            {profile
              ? 'Contacta con un administrador para volver a acceder al CRM.'
              : 'No hemos podido cargar tu perfil. Vuelve a iniciar sesión para intentarlo de nuevo.'}
          </p>
          <Button variant="outline" onClick={() => void signOut()}>Cerrar sesión</Button>
        </div>
      </main>
    )
  }

  // Discard open dialogs and other local customer state after a permission change.
  return <Fragment key={JSON.stringify([profile.id, profile.role, profile.customer_permissions])}>{children}</Fragment>
}
