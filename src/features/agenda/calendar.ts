export type CalendarView = 'month' | 'week' | 'day'
export type AgendaEntryType = 'agenda' | 'notice' | 'reminder'

export const entryTypeLabels: Record<AgendaEntryType, string> = {
  agenda: 'Agenda', notice: 'Aviso', reminder: 'Recordatorio',
}

export function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function addDays(date: Date, count: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + count)
}

export function calendarRange(date: Date, view: CalendarView) {
  const start = view === 'month'
    ? new Date(date.getFullYear(), date.getMonth(), 1)
    : view === 'week' ? addDays(date, -((date.getDay() + 6) % 7)) : addDays(date, 0)
  const end = view === 'month'
    ? new Date(date.getFullYear(), date.getMonth() + 1, 1)
    : addDays(start, view === 'week' ? 7 : 1)
  return { start, end }
}

export function moveCursor(date: Date, view: CalendarView, direction: number) {
  if (view !== 'month') return addDays(date, direction * (view === 'week' ? 7 : 1))
  const target = new Date(date.getFullYear(), date.getMonth() + direction, 1)
  target.setDate(Math.min(date.getDate(), new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()))
  return target
}

export function localTime(date: Date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}