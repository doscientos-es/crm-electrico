import { describe, expect, it } from 'vitest'
import { canAccessCustomers, type CustomerAccessProfile } from './permissions'

describe('permisos individuales de clientes', () => {
  it('conserva los permisos de comerciales sin excepciones', () => {
    for (const action of ['read', 'create', 'update'] as const) {
      expect(canAccessCustomers({ role: 'sales', customer_permissions: null }, action)).toBe(true)
    }
  })

  it.each([
    [{ can_view: true, can_create: false, can_edit: true }, [true, false, true]],
    [{ can_view: true, can_create: true, can_edit: false }, [true, true, false]],
    [{ can_view: false, can_create: true, can_edit: true }, [false, false, false]],
  ] as const)('resuelve cada acción y exige lectura: %j', (permissions, expected) => {
    const profile: CustomerAccessProfile = { role: 'sales', customer_permissions: permissions }
    expect(['read', 'create', 'update'].map((action) =>
      canAccessCustomers(profile, action as 'read' | 'create' | 'update'),
    )).toEqual(expected)
  })

  it('mantiene acceso de administradores y deniega perfiles ausentes o suspendidos', () => {
    for (const role of ['owner', 'admin'] as const) {
      expect(canAccessCustomers({ role, customer_permissions: { can_view: false, can_create: false, can_edit: false } }, 'update')).toBe(true)
    }
    expect(canAccessCustomers(null)).toBe(false)
    expect(canAccessCustomers({ role: 'sales', is_active: false })).toBe(false)
    expect(canAccessCustomers({ role: 'viewer' }, 'create')).toBe(false)
    expect(canAccessCustomers({ role: 'technician' }, 'update')).toBe(false)
  })
})
