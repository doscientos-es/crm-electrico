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
    await runQuery(useTasks({ from: '2026-12-28T00:00:00Z', to: '2027-01-04T00:00:00Z' }))
    expect(mocks.calls).toContainEqual(['gte', 'due_at', '2026-12-28T00:00:00Z'])
    expect(mocks.calls).toContainEqual(['lt', 'due_at', '2027-01-04T00:00:00Z'])
  })

  it('consulta solo avisos y recordatorios pendientes sin limitar el mes', async () => {
    await runQuery(useTasks({ pendingNotices: true }))
    expect(mocks.calls).toContainEqual(['in', 'entry_type', ['notice', 'reminder']])
    expect(mocks.calls).toContainEqual(['in', 'status', ['pending', 'in_progress']])
    expect(mocks.calls.some(([method]) => method === 'gte' || method === 'lt')).toBe(false)
  })

  it('no confirma la eliminación si no se ha eliminado ninguna entrada', async () => {
    mocks.result.data = null
    const mutation = useDeleteTask() as unknown as { mutationFn: (id: string) => Promise<void> }
    await expect(mutation.mutationFn('missing')).rejects.toThrow('No se pudo eliminar')
    expect(mocks.calls).toContainEqual(['select', 'id'])
    expect(mocks.calls).toContainEqual(['single'])
  })
})
