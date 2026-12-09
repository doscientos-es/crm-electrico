import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { AgendaEntryType } from '../features/agenda/calendar'
import { supabase } from '../lib/supabase'
import type { InsertDto, Tables, UpdateDto } from '../types/database.types'
import { queryKeys } from './query-keys'

export type TaskRow = Tables<'tasks'> & { entry_type: AgendaEntryType }

export type TaskWithCustomer = TaskRow & {
  customer: Pick<Tables<'customers'>, 'id' | 'name' | 'company' | 'status' | 'deleted_at'> | null
}

export function useTasks(userId: string | null, params?: { from?: string; to?: string; pendingNotices?: boolean }) {
  return useQuery<TaskWithCustomer[]>({
    queryKey: queryKeys.tasks(userId, params),
    enabled: userId !== null,
    queryFn: async () => {
      if (!userId) return []
      let query = supabase
        .from('tasks')
        .select('*, customer:customers(id, name, company, status, deleted_at)')
        .or(`entry_type.eq.agenda,assigned_to.eq.${userId},and(assigned_to.is.null,created_by.eq.${userId})`)
        .order('due_at', { ascending: true })

      if (params?.from) query = query.gte('due_at', params.from)
      if (params?.to) query = query.lt('due_at', params.to)
      if (params?.pendingNotices) {
        query = query
          .in('entry_type', ['notice', 'reminder'])
          .in('status', ['pending', 'in_progress'])
      }

      const { data, error } = await query
      if (error) throw error
      // Keep genuine personal entries, but do not treat an unavailable customer as personal.
      return ((data ?? []) as TaskWithCustomer[]).filter(
        ({ customer_id, customer }) =>
          customer_id === null || (customer?.status === 'active' && customer.deleted_at === null),
      )
    },
  })
}

export function useCreateTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (dto: InsertDto<'tasks'> & { entry_type?: AgendaEntryType }) => {
      const { data, error } = await supabase
        .from('tasks')
        .insert(dto as never)
        .select()
        .single()
      if (error) throw error
      return data as TaskRow
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks'] }),
  })
}

export function useUpdateTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      ...dto
    }: UpdateDto<'tasks'> & { id: string; entry_type?: AgendaEntryType }) => {
      const { data, error } = await supabase
        .from('tasks')
        .update(dto as never)
        .eq('id', id)
        .select()
        .single()
      if (error) throw error
      return data as TaskRow
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks'] }),
  })
}

export function useDeleteTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from('tasks')
        .delete()
        .eq('id', id)
        .select('id')
        .single()
      if (error) throw error
      if (!data) throw new Error('No se pudo eliminar la entrada')
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks'] }),
  })
}
