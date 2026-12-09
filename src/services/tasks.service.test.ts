import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const calls: Array<[string, ...unknown[]]> = []
  const result: { data: unknown; error: Error | null } = { data: [], error: null }
  const query = new Proxy(
    {},
    {
      get: (_, name) =>
        name === 'then'
          ? (resolve: (value: unknown) => void) => Promise.resolve(result).then(resolve)
          : (...args: unknown[]) => {
              calls.push([String(name), ...args])
              return query
            },
    },
  )
  return { calls, query, result }
})
vi.mock('../lib/supabase', () => ({ supabase: { from: () => mocks.query } }))
vi.mock('@tanstack/react-query', () => ({
  useQuery: (options: unknown) => options,
  useMutation: (options: unknown) => options,
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

import { useDeleteTask, useTasks } from './tasks.service'

async function runQuery(result: unknown) {
  return (result as { queryFn: () => Promise<unknown> }).queryFn()
}

describe('consultas de la agenda', () => {
  beforeEach(() => {
    mocks.calls.length = 0
    mocks.result.data = []
    mocks.result.error = null
  })

  it('consulta el intervalo completo usando un límite final exclusivo', async () => {
    await runQuery(useTasks('profile-a', { from: '2026-12-28T00:00:00Z', to: '2027-01-04T00:00:00Z' }))
    expect(mocks.calls).toContainEqual(['gte', 'due_at', '2026-12-28T00:00:00Z'])
    expect(mocks.calls).toContainEqual(['lt', 'due_at', '2027-01-04T00:00:00Z'])
  })

  it('aísla las consultas por usuario y no carga entradas sin sesión', async () => {
    const filters = { pendingNotices: true }
    const options = (result: unknown) =>
      result as { queryKey: unknown[]; enabled: boolean }
    expect(options(useTasks('profile-a', filters)).queryKey).not.toEqual(options(useTasks('profile-b', filters)).queryKey)
    expect(options(useTasks(null, filters)).enabled).toBe(false)
    await expect(runQuery(useTasks(null, filters))).resolves.toEqual([])
    expect(mocks.calls).toEqual([])
  })


  it('consulta solo avisos y recordatorios pendientes sin limitar el mes', async () => {
    await runQuery(useTasks('profile-a', { pendingNotices: true }))
    expect(mocks.calls).toContainEqual(['or', 'entry_type.eq.agenda,assigned_to.eq.profile-a,and(assigned_to.is.null,created_by.eq.profile-a)'])
    expect(mocks.calls).toContainEqual(['in', 'entry_type', ['notice', 'reminder']])
    expect(mocks.calls).toContainEqual(['in', 'status', ['pending', 'in_progress']])
    expect(mocks.calls.some(([method]) => method === 'gte' || method === 'lt')).toBe(false)
  })

  it('mantiene entradas personales y de clientes activos, también en avisos', async () => {
    const personal = { id: 'personal', customer_id: null, customer: null }
    const active = { id: 'active', customer_id: 'a', customer: { status: 'active', deleted_at: null } }
    mocks.result.data = [
      personal,
      active,
      { id: 'inactive', customer_id: 'b', customer: { status: 'inactive', deleted_at: null } },
      { id: 'recovering', customer_id: 'c', customer: { status: 'pending_recovery', deleted_at: null } },
      { id: 'new', customer_id: 'd', customer: { status: 'new', deleted_at: null } },
      { id: 'removed', customer_id: 'e', customer: { status: 'active', deleted_at: '2026-01-01' } },
      { id: 'inaccessible', customer_id: 'f', customer: null },
    ]

    await expect(runQuery(useTasks('profile-a'))).resolves.toEqual([personal, active])
    await expect(runQuery(useTasks('profile-a', { pendingNotices: true }))).resolves.toEqual([
      personal, active,
    ])
  })

  it('no confirma la eliminación si no se ha eliminado ninguna entrada', async () => {
    mocks.result.data = null
    const mutation = useDeleteTask() as unknown as { mutationFn: (id: string) => Promise<void> }
    await expect(mutation.mutationFn('missing')).rejects.toThrow('No se pudo eliminar')
    expect(mocks.calls).toContainEqual(['select', 'id'])
    expect(mocks.calls).toContainEqual(['single'])
  })
})
