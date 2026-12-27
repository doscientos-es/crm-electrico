import type { ReactNode } from 'react'
import { canOpenModule } from '../../config/nav'
import { canAccessCustomers } from '../../lib/permissions'
import { useAuth } from '../auth/AuthContext'

export function CustomerAccess({ children }: { children: ReactNode }) {
  const { profile } = useAuth()
  if (!canAccessCustomers(profile)) {
    return (
      <div className="space-y-2 p-6" role="status">
        <h1 className="text-xl font-semibold">Acceso a clientes desactivado</h1>
        <p className="text-sm text-muted-foreground">Un administrador puede activar este permiso desde Equipo.</p>
      </div>
    )
  }
  return children
}

export function ModuleAccess({ path, children }: { path: string; children: ReactNode }) {
  const { profile } = useAuth()
  return profile && canOpenModule(path, profile) ? children : (
    <div className="space-y-2 p-6" role="status">
      <h1 className="text-xl font-semibold">Acceso restringido</h1>
      <p className="text-sm text-muted-foreground">Un administrador puede revisar este permiso desde Equipo.</p>
    </div>
  )
}
