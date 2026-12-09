import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const calls: Array<[string, ...unknown[]]> = []
  const pages: Array<unknown[] | ((calls: readonly [string, ...unknown[]][]) => unknown[])> = []
  const query = new Proxy(
    {},
    {
      get: (_, name) =>
        name === 'then'
          ? (resolve: (value: unknown) => void) => {
              const page = pages.shift()
              const data = typeof page === 'function' ? page(calls) : (page ?? [])
              return Promise.resolve({ data, count: 0, error: null }).then(resolve)
            }
          : (...args: unknown[]) => {
              calls.push([String(name), ...args])
              return query
            },
    },
  )
  return { calls, pages, query }
})

vi.mock('../lib/supabase', () => ({ supabase: { from: () => mocks.query } }))
vi.mock('@tanstack/react-query', () => ({ useQuery: (options: unknown) => options }))

import { useRenewalContacts } from './activity.service'
import {
  fetchAllContractsForExport,
  fetchAllSettlementsForExport,
  useAllContracts,
  useContractStats,
  useContractsForCalendar,
  useContractsDueForRenewal,
} from './contracts.service'

async function runQuery(result: unknown) {
  return (result as { queryFn: () => Promise<unknown> }).queryFn()
}

describe('consultas de contratos', () => {
  beforeEach(() => {
    mocks.calls.length = 0
    mocks.pages.length = 0
  })
  afterEach(() => vi.useRealTimers())

  it('consulta caducidades en todo el intervalo del calendario', async () => {
    await runQuery(useContractsForCalendar('2026-12-28', '2027-01-04'))
    expect(mocks.calls).toContainEqual(['gte', 'ends_at', '2026-12-28'])
    expect(mocks.calls).toContainEqual(['lt', 'ends_at', '2027-01-04'])
    expect(mocks.calls).toContainEqual(['eq', 'status', 'active'])
    expect(mocks.calls).toContainEqual(['is', 'customer.deleted_at', null])
    expect(mocks.calls.find(([method]) => method === 'select')?.[1]).toContain(
      'customer:customers!inner',
    )
  })

  it('incluye el contrato activo y no el contrato de baja del mismo cliente', async () => {
    const customer = { id: 'mixed', status: 'active', deleted_at: null }
    const rows = [
      { id: 'active-contract', status: 'active', customer },
      { id: 'terminated-contract', status: 'terminated', customer },
      { id: 'cancelled-contract', status: 'cancelled', customer },
      { id: 'pending-contract', status: 'pending_signature', customer },
      {
        id: 'active-with-pending-recovery',
        status: 'active',
        customer: { id: 'other', status: 'pending_recovery', deleted_at: null },
      },
      {
        id: 'active-with-deleted-customer',
        status: 'active',
        customer: { id: 'deleted', status: 'active', deleted_at: '2026-12-01' },
      },
    ]
    // Simulate PostgREST evaluating the equality conditions sent by the hook.
    mocks.pages.push((calls) =>
      calls
        .filter(([method]) => method === 'eq' || method === 'is')
        .reduce(
          (visible, [, column, value]) =>
            visible.filter((row) => {
              if (column === 'status') return row.status === value
              if (column === 'customer.status') return row.customer.status === value
              if (column === 'customer.deleted_at') return row.customer.deleted_at === value
              throw new Error(`Unexpected calendar predicate: ${column}`)
            }),
          rows,
        ),
    )
    const result = (await runQuery(useContractsForCalendar('2026-12-01', '2027-01-01'))) as {
      id: string
    }[]
    expect(result.map(({ id }) => id)).toEqual(['active-contract', 'active-with-pending-recovery'])
  })

  it('incluye activos marcados vencidos aunque no tengan fecha o venzan después de 60 días', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2025, 5, 15, 12))
    await runQuery(useContractsDueForRenewal(60))
    expect(mocks.calls).toContainEqual(['eq', 'status', 'active'])
    expect(
      mocks.calls.some(
        ([method, column]) => method === 'eq' && column === 'renewal_followup_status',
      ),
    ).toBe(false)
    expect(mocks.calls).toContainEqual([
      'or',
      'ends_at.lte.2025-08-14,renewal_followup_status.eq.expired',
    ])
    expect(mocks.calls.some(([method, column]) => method === 'not' && column === 'ends_at')).toBe(
      false,
    )
  })

  it('recupera todas las páginas de renovaciones', async () => {
    mocks.pages.push(
      Array.from({ length: 1000 }, (_, id) => ({ id })),
      [{ id: 1000 }],
    )
    const contracts = (await runQuery(useContractsDueForRenewal(60))) as unknown[]
    expect(contracts).toHaveLength(1001)
    expect(mocks.calls).toContainEqual(['range', 0, 999])
    expect(mocks.calls).toContainEqual(['range', 1000, 1999])
  })

  it('filtra liquidaciones por comercial y estado antes de paginar', async () => {
    await runQuery(
      useAllContracts({
        assignedTo: 'sales-id',
        settlementStatus: 'paid',
        page: 1,
        pageSize: 25,
        includeCompanyCommission: false,
      }),
    )
    expect(mocks.calls).toContainEqual(['eq', 'customer.assigned_to', 'sales-id'])
    expect(mocks.calls).toContainEqual(['eq', 'settlement_status', 'paid'])
    expect(mocks.calls).toContainEqual(['range', 25, 49])
    const selection = mocks.calls.find(([method]) => method === 'select')?.[1] as string
    expect(selection).toContain('settlement_status')
    expect(selection).toContain('terminated_at')
    expect(selection).not.toContain('commission_company_eur')
  })

  it('consulta solo liquidaciones pendientes o pagadas cuando se solicitan las registradas', async () => {
    const query = useAllContracts({ settlementStatus: 'registered', page: 1, pageSize: 25 })
    expect((query as unknown as { queryKey: unknown[] }).queryKey).toContainEqual(
      expect.objectContaining({ settlementStatus: 'registered' }),
    )
    await runQuery(query)
    expect(mocks.calls).toContainEqual(['in', 'settlement_status', ['pending', 'paid']])
    expect(mocks.calls).toContainEqual(['range', 25, 49])
  })

  it.each(['pending', 'paid'] as const)(
    'aplica los mismos filtros al listar y exportar liquidaciones %s y exporta todas las páginas',
    async (settlementStatus) => {
      const filters = {
        settlementStatus,
        assignedTo: 'sales-id',
        provider: 'Luz',
        salesChannel: 'Directo',
        settlementFrom: '2026-01-01',
        settlementTo: '2026-12-31',
      }
      await runQuery(
        useAllContracts({ ...filters, page: 1, pageSize: 25, includeCompanyCommission: false }),
      )
      const expected = [
        ['eq', 'settlement_status', settlementStatus],
        ['eq', 'customer.assigned_to', 'sales-id'],
        ['eq', 'provider', 'Luz'],
        ['eq', 'sales_channel', 'Directo'],
        ['gte', 'settlement_date', '2026-01-01'],
        ['lte', 'settlement_date', '2026-12-31'],
      ]
      for (const call of expected) expect(mocks.calls).toContainEqual(call)
      mocks.calls.length = 0
      mocks.pages.push(
        Array.from({ length: 1000 }, (_, id) => ({ id })),
        [{ id: 1000 }],
      )
      expect(await fetchAllSettlementsForExport(filters)).toHaveLength(1001)
      for (const call of expected) expect(mocks.calls).toContainEqual(call)
      expect(mocks.calls).toContainEqual(['range', 0, 999])
      expect(mocks.calls).toContainEqual(['range', 1000, 1999])
      expect(mocks.calls.find(([method]) => method === 'select')?.[1]).not.toContain(
        'commission_company_eur',
      )
    },
  )

  it('consulta contratos con incidencia y recupera su motivo', async () => {
    await runQuery(
      useAllContracts({
        status: 'incident',
        page: 1,
        pageSize: 25,
        includeCompanyCommission: false,
      }),
    )
    expect(mocks.calls).toContainEqual(['eq', 'status', 'incident'])
    expect(mocks.calls).toContainEqual(['range', 25, 49])
    const selection = mocks.calls.find(([method]) => method === 'select')?.[1] as string
    expect(selection).toContain('incident_reason')
    expect(selection).toContain('customer:customers!inner(id, name, company, assigned_to)')
    expect(selection).toContain('created_at')
    expect(selection).not.toContain('commission_company_eur')
  })

  it('filtra activos con seguimiento vencido tanto en la lista como al exportar', async () => {
    const filter = { status: 'active' as const, renewalFollowupStatus: 'expired' as const }
    const query = useAllContracts({ ...filter, page: 1, pageSize: 25 })
    expect((query as unknown as { queryKey: unknown[] }).queryKey).toContainEqual(
      expect.objectContaining(filter),
    )
    await runQuery(query)
    expect(mocks.calls).toContainEqual(['eq', 'status', 'active'])
    expect(mocks.calls).toContainEqual(['eq', 'renewal_followup_status', 'expired'])
    expect(mocks.calls).toContainEqual(['range', 25, 49])
    expect(mocks.calls.find(([method]) => method === 'select')?.[1]).toContain(
      'renewal_followup_status',
    )

    mocks.calls.length = 0
    await fetchAllContractsForExport(filter)
    expect(mocks.calls).toContainEqual(['eq', 'status', 'active'])
    expect(mocks.calls).toContainEqual(['eq', 'renewal_followup_status', 'expired'])
  })

  it('cuenta los contratos activos con seguimiento vencido en el dashboard', async () => {
    const stats = (await runQuery(useContractStats())) as { activeRenewalExpired: number }
    expect(stats.activeRenewalExpired).toBe(0)
    const expiredIndex = mocks.calls.findIndex(
      (call) => call[0] === 'eq' && call[1] === 'renewal_followup_status',
    )
    expect(mocks.calls[expiredIndex - 1]).toEqual(['eq', 'status', 'active'])
    expect(mocks.calls[expiredIndex]).toEqual(['eq', 'renewal_followup_status', 'expired'])
  })

  it('recupera el historial completo de contactos, incluso con más de 1000 registros', async () => {
    mocks.pages.push(
      Array.from({ length: 1000 }, (_, id) => ({ id })),
      [{ id: 1000 }],
    )
    const contacts = (await runQuery(useRenewalContacts(['customer']))) as unknown[]
    expect(contacts).toHaveLength(1001)
    expect(mocks.calls).toContainEqual(['in', 'entity_id', ['customer']])
    expect(mocks.calls).toContainEqual(['range', 1000, 1999])
  })
})
