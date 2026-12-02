import { describe, expect, it } from 'vitest'
import { calendarRange, dateKey, localTime, moveCursor } from './calendar'

describe('rangos de la agenda', () => {
  it('incluye la semana completa entre meses y años', () => {
    const { start, end } = calendarRange(new Date(2026, 11, 31), 'week')
    expect(dateKey(start)).toBe('2026-12-28')
    expect(dateKey(end)).toBe('2027-01-04')
  })

  it('usa límites exclusivos para el día y el mes', () => {
    const date = new Date(2028, 1, 29)
    expect(dateKey(calendarRange(date, 'day').end)).toBe('2028-03-01')
    expect(dateKey(calendarRange(date, 'month').start)).toBe('2028-02-01')
    expect(dateKey(calendarRange(date, 'month').end)).toBe('2028-03-01')
  })

  it('navega sin saltarse meses y mantiene la fecha al cambiar de vista', () => {
    expect(dateKey(moveCursor(new Date(2027, 0, 31), 'month', 1))).toBe('2027-02-28')
    expect(dateKey(moveCursor(new Date(2026, 11, 31), 'week', 1))).toBe('2027-01-07')
    expect(dateKey(moveCursor(new Date(2026, 11, 31), 'day', 1))).toBe('2027-01-01')
  })

  it('obtiene la fecha y hora local de una entrada guardada', () => {
    const date = new Date(2026, 11, 31, 23, 45)
    const stored = new Date(date.toISOString())
    expect(dateKey(stored)).toBe('2026-12-31')
    expect(localTime(stored)).toBe('23:45')
  })
})