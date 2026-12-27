import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { supabase, fetchProfileById, type AuthProfile } from '../../lib/supabase'

type Profile = AuthProfile

interface AuthContextValue {
  session: Session | null
  profile: Profile | null
  isAuthenticated: boolean
  isLoading: boolean
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [isAuthInitialized, setIsAuthInitialized] = useState(false)
  const [isProfileLoading, setIsProfileLoading] = useState(false)
  const currentUserId = useRef<string | null>(null)
  const accessVersion = useRef<string | null>(null)

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      const nextUserId = nextSession?.user.id ?? null

      if (currentUserId.current !== nextUserId) {
        currentUserId.current = nextUserId
        setProfile(null)
        accessVersion.current = null
        void queryClient.cancelQueries()
        queryClient.clear()
        setIsProfileLoading(nextUserId !== null)
      }

      setSession(nextSession)
      setIsAuthInitialized(true)
    })

    return () => subscription.unsubscribe()
  }, [queryClient])

  useEffect(() => {
    const userId = session?.user.id
    if (!isAuthInitialized || !userId) return

    let cancelled = false

    let requestId = 0
    const refreshProfile = async () => {
      const request = ++requestId
      const nextProfile = await fetchProfileById(userId)
      if (cancelled || request !== requestId) return
      const version = JSON.stringify([nextProfile?.id, nextProfile?.role, nextProfile?.is_active, nextProfile?.customer_permissions])
      if (accessVersion.current !== null && accessVersion.current !== version) {
        await queryClient.cancelQueries()
        if (cancelled || request !== requestId) return
        queryClient.clear()
      }
      accessVersion.current = version
      setProfile(nextProfile)
      setIsProfileLoading(false)
    }

    void refreshProfile()
    window.addEventListener('focus', refreshProfile)
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshProfile()
    }, 15_000)

    return () => {
      cancelled = true
      window.removeEventListener('focus', refreshProfile)
      window.clearInterval(timer)
    }
  }, [isAuthInitialized, session?.user.id, queryClient])

  async function signOut() {
    await supabase.auth.signOut()
  }

  const isLoading = !isAuthInitialized || isProfileLoading

  return (
    <AuthContext.Provider value={{ session, profile, isAuthenticated: !!session, isLoading, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
