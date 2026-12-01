import { describe, expect, it } from 'vitest'
import type { AppRole } from '../types/database.types'
import { visibleNavItems } from './nav'

describe('visibleNavItems', () => {
  it.each<AppRole>(['owner', 'admin', 'sales', 'technician', 'viewer'])(
    'makes the existing agenda discoverable for %s',
    (role) => {
      expect(visibleNavItems(role)).toContainEqual(
        expect.objectContaining({ href: '/agenda', label: 'Agenda' }),
      )
    },
  )
})
