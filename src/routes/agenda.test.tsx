// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  create: vi.fn().mockResolvedValue({}),
  update: vi.fn().mockResolvedValue({}),
  calendarTasks: [] as Record<string, unknown>[],
}))
vi.mock('../features/auth/AuthContext', () => ({
  useAuth: () => ({ profile: { id: 'user', role: 'admin' } }),
}))
vi.mock('../components/forms/CustomerCombobox', () => ({ CustomerCombobox: () => null }))
vi.mock('../components/ui/dialog', () => ({
  Dialog: ({ children }: { children: ReactNode }) => <div role="dialog">{children}</div>,
}))
vi.mock('../services/contracts.service', () => ({ useContractsForCalendar: () => ({ data: [] }) }))
vi.mock('../services/tasks.service', () => ({
  useTasks: (params: { pendingNotices?: boolean }) => ({
    data: params.pendingNotices
      ? [
          {
            id: 'reminder',
            title: 'Llamar al cliente',
            due_at: new Date(2026, 11, 31, 23, 45).toISOString(),
            entry_type: 'reminder',
            priority: 'medium',
            status: 'pending',
            customer: null,
          },
        ]
      : mocks.calendarTasks,
  }),
  useCreateTask: () => ({ mutateAsync: mocks.create }),
  useUpdateTask: () => ({ mutateAsync: mocks.update }),
  useDeleteTask: () => ({ mutateAsync: vi.fn() }),
}))

import { AgendaRoute } from './agenda'

function button(container: ParentNode, text: string) {
  const found = [...container.querySelectorAll('button')].find((item) =>
    item.textContent?.includes(text),
  )
  if (!found) throw new Error(`Botón no encontrado: ${text}`)
  return found
}

function change(element: HTMLInputElement | HTMLSelectElement, value: string) {
  const descriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value')
  descriptor?.set?.call(element, value)
  element.dispatchEvent(new Event('change', { bubbles: true }))
  element.dispatchEvent(new Event('input', { bubbles: true }))
}

afterEach(() => {
  vi.clearAllMocks()
  mocks.calendarTasks = []
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('agenda', () => {
  it('conserva la vista de lista en móvil y permite abrir el día con más entradas', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 2, 12))
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    mocks.calendarTasks = Array.from({ length: 4 }, (_, index) => ({
      id: `task-${index}`,
      title: `Entrada ${index}`,
      due_at: new Date(2026, 11, 2, 9 + index).toISOString(),
      entry_type: 'notice',
      priority: 'medium',
      status: 'pending',
      customer: null,
    }))
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    act(() => root.render(<AgendaRoute />))
    expect(button(container, 'Lista').getAttribute('aria-pressed')).toBe('true')
    act(() => button(container, 'Mes').click())
    expect(container.querySelector('[aria-label="Calendario mensual"] table')).not.toBeNull()
    expect(container.querySelector('[aria-label="Aviso: Entrada 0"]')).not.toBeNull()
    act(() => button(container, '+1 más').click())
    expect(button(container, 'Día').getAttribute('aria-pressed')).toBe('true')
    expect(container.textContent).toContain('Entrada 3')
    act(() => root.unmount())
    container.remove()
  })

  it('permite cambiar de vista y abrir un recordatorio pendiente para editarlo', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    act(() => root.render(<AgendaRoute />))
    act(() => button(container, 'Semana').click())
    expect(button(container, 'Semana').getAttribute('aria-pressed')).toBe('true')
    expect(container.textContent).toContain('Avisos y recordatorios')
    act(() => button(container, 'Llamar al cliente').click())
    act(() => button(container, 'Editar').click())
    const dialog = container.querySelector('[role="dialog"]')!
    expect(dialog.querySelector('input[type="date"]')?.getAttribute('value')).toBe('2026-12-31')
    expect(dialog.querySelector('input[type="time"]')?.getAttribute('value')).toBe('23:45')
    act(() => change(dialog.querySelector('select')!, 'notice'))
    await act(async () => {
      dialog
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'reminder',
        entry_type: 'notice',
        due_at: new Date(2026, 11, 31, 23, 45).toISOString(),
      }),
    )
    act(() => root.unmount())
    container.remove()
  })

  it('guarda el tipo elegido al crear una entrada', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    act(() => root.render(<AgendaRoute />))
    act(() => button(container, 'Nueva entrada').click())
    const dialog = container.querySelector('[role="dialog"]')!
    act(() => {
      change(dialog.querySelector('select')!, 'reminder')
      change(dialog.querySelector('input:not([type])')!, 'Revisar contrato')
    })
    await act(async () => {
      dialog
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Revisar contrato',
        entry_type: 'reminder',
        status: 'pending',
      }),
    )
    act(() => root.unmount())
    container.remove()
  })
})
