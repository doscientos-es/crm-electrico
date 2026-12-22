import { describe, expect, it } from 'vitest'
import type { AppRole } from '../types/database.types'
import { visibleNavItems } from './nav'

describe('visibleNavItems', () => {
  it.each<AppRole>(['owner', 'admin', 'sales', 'technician', 'viewer'])(
    'puts the calendar and announcements first for %s',
    (role) => {
      expect(visibleNavItems(role).slice(0, 2)).toEqual([
        expect.objectContaining({ href: '/agenda', label: 'Agenda' }),
        expect.objectContaining({ href: '/announcements', label: 'Anuncios' }),
      ])
    },
  )
})
