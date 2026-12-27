import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CommercialPermissionsDialog } from './CommercialPermissionsDialog'
import type { ProfileRow } from '../../services/profiles.service'

const api = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn() }))
vi.mock('../../lib/supabase', () => ({ supabase: {
  from: () => ({
    select: () => ({ eq: () => ({ maybeSingle: api.read }) }),
    upsert: (payload: unknown) => ({ select: () => ({ single: () => api.write(payload) }) }),
  }),
} }))

describe('ficha de permisos desde Equipo', () => {
  let root: Root
  let container: HTMLDivElement
  let client: QueryClient
  const member = { id: 'sales-1', full_name: 'Comercial de prueba', email: 'comercial@test.invalid', role: 'sales' } as ProfileRow

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    api.read.mockReset().mockResolvedValue({ data: null, error: null })
    api.write.mockReset().mockImplementation((payload) => Promise.resolve({ data: payload, error: null }))
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })
  afterEach(() => {
    act(() => root.unmount())
    client.clear()
    container.remove()
    vi.unstubAllGlobals()
  })

  async function settle() { await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)) }) }
  async function open() {
    await act(async () => root.render(<QueryClientProvider client={client}><CommercialPermissionsDialog profile={member} /></QueryClientProvider>))
    await act(async () => container.querySelector('button')!.click())
    await settle()
  }
  function toggle(label: string) { return document.querySelector<HTMLInputElement>(`[role=switch][aria-label="${label}"]`)! }
  function submit() { document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) }

  it('carga valores, permite elegir cada permiso y solo persiste al guardar', async () => {
    await open()
    expect(toggle('Ver clientes').checked).toBe(true)
    expect(toggle('Crear clientes').checked).toBe(true)
    await act(async () => toggle('Crear clientes').click())
    expect(api.write).not.toHaveBeenCalled()
    await act(async () => submit())
    await settle()
    expect(api.write).toHaveBeenCalledWith({ profile_id: member.id, can_view: true, can_create: false, can_edit: true })
    expect(document.querySelector('[role=dialog]')).toBeNull()
  })

  it('apaga y bloquea crear/editar al quitar lectura y permite volver a activarlos', async () => {
    await open()
    await act(async () => toggle('Ver clientes').click())
    for (const label of ['Crear clientes', 'Editar clientes']) {
      expect(toggle(label).checked).toBe(false)
      expect(toggle(label).disabled).toBe(true)
    }
    await act(async () => toggle('Ver clientes').click())
    expect(toggle('Crear clientes').disabled).toBe(false)
    expect(toggle('Crear clientes').checked).toBe(false)
  })

  it('cancelar descarta los cambios', async () => {
    await open()
    await act(async () => toggle('Editar clientes').click())
    await act(async () => Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find((button) => button.textContent === 'Cancelar')!.click())
    expect(api.write).not.toHaveBeenCalled()
    await act(async () => container.querySelector('button')!.click())
    await settle()
    expect(toggle('Editar clientes').checked).toBe(true)
  })

  it('conserva la selección si falla el guardado y permite reintentar', async () => {
    api.write.mockResolvedValueOnce({ data: null, error: new Error('denied') })
    await open()
    await act(async () => toggle('Editar clientes').click())
    await act(async () => submit())
    await settle()
    expect(document.querySelector('[role=alert]')?.textContent).toContain('No se pudieron guardar')
    expect(toggle('Editar clientes').checked).toBe(false)
    await act(async () => submit())
    await settle()
    expect(api.write).toHaveBeenCalledTimes(2)
    expect(document.querySelector('[role=dialog]')).toBeNull()
  })

  it('un error de lectura no presenta permisos por defecto ni permite guardar', async () => {
    api.read.mockResolvedValue({ data: null, error: new Error('offline') })
    await open()
    expect(document.querySelector('[role=alert]')?.textContent).toContain('No se pudieron cargar')
    expect(document.querySelector('[role=switch]')).toBeNull()
    expect(api.write).not.toHaveBeenCalled()
  })

  it('guarda excepciones por módulo y permite volver a heredar', async () => {
    api.read.mockResolvedValue({
      data: { can_view: true, can_create: true, can_edit: true, module_overrides: { 'incidents.read': false } },
      error: null,
    })
    await open()
    const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('[role=dialog] button'))
    await act(async () => buttons.find((button) => button.textContent === 'Módulos')!.click())
    const select = Array.from(document.querySelectorAll<HTMLSelectElement>('[role=dialog] select'))
      .find((element) => element.closest('label')?.querySelector('span')?.textContent === 'Consultar incidencias')!
    expect(select.value).toBe('deny')
    await act(async () => {
      select.value = 'inherit'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(api.write).not.toHaveBeenCalled()
    await act(async () => submit())
    await settle()
    expect(api.write).toHaveBeenCalledWith({
      profile_id: member.id, can_view: true, can_create: true, can_edit: true, module_overrides: {},
    })
  })
})
