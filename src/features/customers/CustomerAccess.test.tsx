import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { canAccessCustomers, type CustomerAccessProfile } from '../../lib/permissions'
import { visibleNavItems } from '../../config/nav'
import { CustomerAccess } from './CustomerAccess'
import { CustomerFormDialog } from './CustomerFormDialog'
import type { CustomerRow } from '../../services/customers.service'

const auth = vi.hoisted(() => ({ profile: null as CustomerAccessProfile | null }))
vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../../services/profiles.service', () => ({ useProfiles: () => ({ data: [] }) }))
vi.mock('../../services/customers.service', () => ({
  useCreateCustomer: () => ({}), useUpdateCustomer: () => ({}),
}))

describe('acceso a pantallas y formularios de clientes', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each([
    [true, false, false], [true, true, false], [true, false, true], [false, false, false],
  ])('aplica lectura=%s, alta=%s y edición=%s', (can_view, can_create, can_edit) => {
    auth.profile = { role: 'sales', customer_permissions: { can_view, can_create, can_edit } }
    const customerPages = ['/customers', '/contracts', '/renewals', '/documents', '/dashboard', '/incidents']
    const nav = visibleNavItems('sales', auth.profile).map(({ href }) => href)
    customerPages.forEach((href) => expect(nav.includes(href)).toBe(can_view))
    expect(nav).toContain('/agenda')
    expect(nav).toContain('/announcements')

    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    const container = document.createElement('div')
    const root = createRoot(container)
    const content = vi.fn(() => <p>Cartera privada</p>)
    const Content = content
    const customer = { id: 'customer-1', name: 'Cliente de prueba', type: 'business', products_services: [] } as unknown as CustomerRow
    act(() => root.render(<MemoryRouter><CustomerAccess><Content /><CustomerFormDialog /><CustomerFormDialog customer={customer} /></CustomerAccess></MemoryRouter>))
    expect(container.textContent?.includes('Cartera privada')).toBe(can_view)
    expect(content).toHaveBeenCalledTimes(can_view ? 1 : 0)
    expect(container.textContent?.includes('Nuevo cliente')).toBe(can_view && can_create)
    expect(container.textContent?.includes('Editar')).toBe(can_view && can_edit)
    expect(canAccessCustomers(auth.profile, 'update')).toBe(can_view && can_edit)
    act(() => root.unmount())
  })
})
