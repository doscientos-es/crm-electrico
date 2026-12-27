import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider, useAuth } from './AuthContext'

const api = vi.hoisted(() => ({
  fetch: vi.fn(), callback: null as null | ((event: string, session: unknown) => void),
}))
vi.mock('../../lib/supabase', () => ({
  fetchProfileById: api.fetch,
  supabase: { auth: {
    onAuthStateChange: (callback: typeof api.callback) => {
      api.callback = callback
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    },
    signOut: vi.fn(),
  } },
}))

function Consumer() {
  const { profile, isLoading } = useAuth()
  return <p>{isLoading ? 'loading' : profile ? JSON.stringify(profile.customer_permissions) : 'no-profile'}</p>
}

describe('actualización de permisos de sesiones abiertas', () => {
  let client: QueryClient
  let root: Root
  let container: HTMLDivElement
  const profile = { id: 'sales-1', role: 'sales', is_active: true,
    customer_permissions: { can_view: true, can_create: true, can_edit: true } }

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    api.fetch.mockReset().mockResolvedValue(profile)
    client = new QueryClient()
    container = document.createElement('div')
    root = createRoot(container)
  })
  afterEach(() => {
    act(() => root.unmount())
    client.clear()
    vi.unstubAllGlobals()
  })
  async function login() {
    await act(async () => root.render(<QueryClientProvider client={client}><AuthProvider><Consumer /></AuthProvider></QueryClientProvider>))
    await act(async () => api.callback!('SIGNED_IN', { user: { id: profile.id } }))
  }

  it('carga permisos antes de mostrar la sesión y retira datos al revocarlos', async () => {
    await login()
    expect(container.textContent).toContain('"can_view":true')
    client.setQueryData(['customers'], ['private-customer'])
    api.fetch.mockResolvedValue({ ...profile, customer_permissions: { can_view: false, can_create: false, can_edit: false } })
    await act(async () => window.dispatchEvent(new Event('focus')))
    expect(container.textContent).toContain('"can_view":false')
    expect(client.getQueryData(['customers'])).toBeUndefined()
  })

  it('no conserva permisos anteriores cuando el perfil deja de estar disponible', async () => {
    await login()
    client.setQueryData(['customers'], ['private-customer'])
    api.fetch.mockResolvedValue(null)
    await act(async () => window.dispatchEvent(new Event('focus')))
    expect(container.textContent).toBe('no-profile')
    expect(client.getQueryData(['customers'])).toBeUndefined()
  })

  it('descarta consultas y resultados tardíos al cerrar sesión', async () => {
    await login()
    client.setQueryData(['customers'], ['private-customer'])
    let resolve!: (value: typeof profile) => void
    api.fetch.mockReturnValue(new Promise((done) => { resolve = done }))
    await act(async () => window.dispatchEvent(new Event('focus')))
    await act(async () => api.callback!('SIGNED_OUT', null))
    await act(async () => resolve(profile))
    expect(container.textContent).toBe('no-profile')
    expect(client.getQueryData(['customers'])).toBeUndefined()
  })
})
