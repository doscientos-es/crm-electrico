import type { ContractForCalendar } from '../../services/contracts.service'
import type { TaskWithCustomer } from '../../services/tasks.service'

export type AgendaEvent =
  | { kind: 'task'; data: TaskWithCustomer }
  | { kind: 'contract'; data: ContractForCalendar }

export type AgendaFilter = 'all' | AgendaEvent['kind']

export function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function calendarWeeks(year: number, month: number): (Date | null)[][] {
  const offset = (new Date(year, month, 1).getDay() + 6) % 7
  const days = new Date(year, month + 1, 0).getDate()
  const cells: (Date | null)[] = Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, index) => {
    const day = index - offset + 1
    return day > 0 && day <= days ? new Date(year, month, day) : null
  })
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, (week + 1) * 7))
}

export function agendaGroups(tasks: readonly TaskWithCustomer[], contracts: readonly ContractForCalendar[], filter: AgendaFilter) {
  const byDay = new Map<string, AgendaEvent[]>()
  function add(day: string, entry: AgendaEvent) {
    const entries = byDay.get(day)
    if (entries) entries.push(entry)
    else byDay.set(day, [entry])
  }
  if (filter !== 'contract') {
    // Match the existing server range and the date/time shown by the edit dialog.
    const sorted = [...tasks].sort((a, b) => a.due_at.localeCompare(b.due_at))
    for (const data of sorted) add(data.due_at.slice(0, 10), { kind: 'task', data })
  }
  if (filter !== 'task') {
    for (const data of contracts) if (data.ends_at) add(data.ends_at.slice(0, 10), { kind: 'contract', data })
  }
  return new Map([...byDay].sort(([a], [b]) => a.localeCompare(b)))
}

export function displayDay(day: string) {
  const [year, month, date] = day.split('-').map(Number)
  return new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
    .format(new Date(year, month - 1, date))
}
