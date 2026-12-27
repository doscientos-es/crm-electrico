import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { canAccessModule } from '../../lib/permissions'
import { useAuth } from '../auth/AuthContext'

export function SettlementAccess({ children }: { children: ReactNode }) {
  const { profile } = useAuth()
  return canAccessModule(profile, 'settlements.own') ? children : <Navigate to="/dashboard" replace />
}
