import { supabase } from '../lib/supabase'
import type { Tables } from '../types/database.types'
import type { ActivityLogWithActor } from './activity.service'
import { contractColumns, type ContractRow } from './contracts.service'
import type { TaskRow } from './tasks.service'

async function fetchAllRows<Row>(
  readPage: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>,
) {
  const rows: Row[] = []
  const pageSize = 100
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await readPage(from, from + pageSize - 1)
    if (error) throw error
    const page = (data ?? []) as Row[]
    rows.push(...page)
    if (page.length < pageSize) return rows
  }
}

export async function fetchCustomerSummary(
  customerId: string,
  userId: string,
  includeCompanyCommission: boolean,
  signal: AbortSignal,
) {
  const { data: customer, error } = await supabase.from('customers').select('*')
    .eq('id', customerId).is('deleted_at', null).abortSignal(signal).maybeSingle()
  if (error) throw error
  if (!customer) return null

  const [assignedProfile, contracts, documents, incidents, tasks, activity] = await Promise.all([
    customer.assigned_to
      ? supabase.from('profiles').select('full_name').eq('id', customer.assigned_to).abortSignal(signal).maybeSingle()
      : null,
    fetchAllRows<ContractRow>((from, to) => supabase.from('contracts')
      .select(contractColumns(includeCompanyCommission)).eq('customer_id', customer.id)
      .order('created_at', { ascending: false }).order('id').range(from, to).abortSignal(signal)),
    fetchAllRows<Pick<Tables<'documents'>, 'id' | 'file_name' | 'type' | 'created_at'>>((from, to) => supabase.from('documents')
      .select('id, file_name, type, created_at').eq('customer_id', customer.id)
      .order('created_at', { ascending: false }).order('id').range(from, to).abortSignal(signal)),
    fetchAllRows<Tables<'incidents'>>((from, to) => supabase.from('incidents')
      .select('*').eq('customer_id', customer.id)
      .order('created_at', { ascending: false }).order('id').range(from, to).abortSignal(signal)),
    fetchAllRows<TaskRow>((from, to) => supabase.from('tasks')
      .select('*').eq('customer_id', customer.id)
      .or(`entry_type.eq.agenda,assigned_to.eq.${userId},and(assigned_to.is.null,created_by.eq.${userId})`)
      .order('due_at', { ascending: false }).order('id').range(from, to).abortSignal(signal)),
    fetchAllRows<ActivityLogWithActor>((from, to) => supabase.from('activity_logs')
      .select('*, actor:profiles!activity_logs_actor_id_fkey(full_name)')
      .eq('entity_type', 'customer').eq('entity_id', customer.id)
      .order('created_at', { ascending: false }).order('id').range(from, to).abortSignal(signal)),
  ])
  if (assignedProfile?.error) throw assignedProfile.error

  return { customer, commercialName: assignedProfile?.data?.full_name, contracts, documents, incidents, tasks, activity }
}
