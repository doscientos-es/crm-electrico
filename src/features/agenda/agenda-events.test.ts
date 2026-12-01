import { describe, expect, it } from 'vitest'
import type { ContractForCalendar } from '../../services/contracts.service'
import type { TaskWithCustomer } from '../../services/tasks.service'
import { agendaGroups, calendarWeeks, dateKey, displayDay } from './agenda-events'

const task = (id: string, due_at: string) => ({ id, due_at }) as TaskWithCustomer
const contract = (id: string, ends_at: string) => ({ id, ends_at }) as ContractForCalendar

describe('agenda calendar', () => {
  it('starts on Monday and keeps the selected month through a leap February', () => {
    const weeks = calendarWeeks(2028, 1)
    expect(weeks.every((week) => week.length === 7)).toBe(true)
    expect(weeks[0]?.[0]).toBeNull()
    const days = weeks.flat().filter((day): day is Date => day !== null)
    expect(days).toHaveLength(29)
    expect(dateKey(days[0])).toBe('2028-02-01')
    expect(dateKey(days[28])).toBe('2028-02-29')
    expect(displayDay('2028-02-29')).toContain('29 de febrero')
  })

  it('sorts days and tasks and keeps task and contract identities separate', () => {
    const tasks = [task('late', '2026-12-05T16:30:00+00:00'), task('same', '2026-12-05T10:00:00+00:00')]
    const contracts = [contract('same', '2026-12-05'), contract('prior', '2026-12-02')]
    const groups = agendaGroups(tasks, contracts, 'all')
    expect([...groups.keys()]).toEqual(['2026-12-02', '2026-12-05'])
    expect(groups.get('2026-12-05')?.map(({ data, kind }) => [kind, data.id])).toEqual([
      ['task', 'same'], ['task', 'late'], ['contract', 'same'],
    ])
    expect(agendaGroups(tasks, contracts, 'task').has('2026-12-02')).toBe(false)
    expect(agendaGroups(tasks, contracts, 'contract').get('2026-12-05')?.map(({ kind }) => kind)).toEqual(['contract'])
  })
})
